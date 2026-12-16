/**
 * End-to-end browser test. Requires a running server (default http://localhost:3100)
 * started with ENABLE_MOCK_PROVIDER=true against a disposable database whose admin PIN is E2E_ADMIN_PIN.
 *   E2E_BASE_URL=http://localhost:3100 E2E_ADMIN_PIN=90817263 npm run test:e2e
 */
import { chromium, type Page } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";
const PIN = process.env.E2E_ADMIN_PIN ?? "90817263";
const OUT = process.env.E2E_OUT ?? "test-results";
mkdirSync(OUT, { recursive: true });

let step = 0;
async function check(name: string, fn: () => Promise<void>) {
  step++;
  const t = Date.now();
  try {
    await fn();
    console.log(`  ✓ ${step}. ${name} (${Date.now() - t}ms)`);
  } catch (e) {
    console.error(`  ✗ ${step}. ${name}\n`, e);
    process.exitCode = 1;
    throw e;
  }
}

async function typePin(page: Page, pin: string) {
  for (const d of pin.replace(/\D/g, "")) await page.getByRole("button", { name: d, exact: true }).click();
  await page.getByRole("button", { name: "Enter", exact: true }).first().click();
}

async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  ctx.setDefaultTimeout(20000);
  const page = await ctx.newPage();
  const consoleErrors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => consoleErrors.push(String(e)));

  console.log(`E2E against ${BASE}`);

  await check("public maths site renders without AI branding", async () => {
    await page.goto(BASE);
    await page.getByRole("heading", { name: /Mathematics/ }).waitFor();
    const text = (await page.textContent("body")) ?? "";
    for (const word of ["ChatGPT", "Claude", "Gemini", "OpenAI", "Anthropic", " AI "]) assert(!text.includes(word), `public page mentions ${word}`);
    await page.waitForTimeout(3200); // let the worked example animate in
    await page.screenshot({ path: path.join(OUT, "01-home.png") });
  });

  await check("interactive exercise gives feedback", async () => {
    const eq = (await page.locator("#equations .font-serif.text-4xl").textContent())!;
    const m = eq.match(/(\d+)x\s*([+−])\s*(\d+)\s*=\s*(-?\d+)/)!;
    const [a, sign, b, c] = [Number(m[1]), m[2], Number(m[3]), Number(m[4])];
    const x = (c - (sign === "+" ? b : -b)) / a;
    await page.locator("#equations input").fill(String(x));
    await page.locator("#equations").getByRole("button", { name: "Check" }).click();
    await page.getByText("Correct — nicely done.").waitFor();
  });

  await check("clicking the hidden 7 opens the PIN screen", async () => {
    await page.locator("span", { hasText: /^7$/ }).first().click();
    await page.waitForURL(`${BASE}/workspace`);
    await page.getByRole("heading", { name: "Enter PIN" }).waitFor();
  });

  await check("wrong PIN shows an error", async () => {
    await typePin(page, "11112222");
    await page.getByRole("alert").filter({ hasText: "Incorrect PIN" }).waitFor();
    await page.screenshot({ path: path.join(OUT, "02-pin-error.png") });
  });

  await check("admin PIN opens the dashboard", async () => {
    await typePin(page, PIN);
    await page.waitForURL(`${BASE}/workspace/admin`);
    await page.getByText("Registered users").waitFor();
  });

  let code = "";
  await check("admin creates a user and receives an access code", async () => {
    await page.goto(`${BASE}/workspace/admin/users/new`);
    await page.getByLabel("First name *").fill("Alex");
    await page.getByLabel("Last name *").fill("Martin");
    await page.getByLabel("Username").fill(`alex${Date.now() % 100000}`);
    await page.getByLabel("Credits per week *").fill("30");
    await page.getByLabel("Initial credit balance").fill("5");
    await page.getByRole("button", { name: "CREATE USER" }).click();
    code = (await page.getByTestId("access-code").textContent())!.trim();
    assert.match(code, /^\d{4}-\d{4}-\d{4}$/);
    await page.screenshot({ path: path.join(OUT, "03-user-created.png") });
  });

  await check("user appears in the management table with its balance", async () => {
    await page.goto(`${BASE}/workspace/admin/users`);
    const row = page.locator("tr", { hasText: "Martin" }).first();
    await row.waitFor();
    assert((await row.textContent())!.includes("35"));
    await page.screenshot({ path: path.join(OUT, "04-users.png") });
  });

  await check("admin is unlimited in chat", async () => {
    await page.goto(`${BASE}/workspace/chat`);
    await page.getByText("Unlimited").first().waitFor();
  });

  await check("sign out, then sign in with the user code", async () => {
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(`${BASE}/`);
    await page.goto(`${BASE}/workspace`);
    await typePin(page, code);
    await page.waitForURL(`${BASE}/workspace/chat`);
    await page.getByText(/Good (morning|afternoon|evening), Alex/).waitFor();
  });

  await check("model selector shows real availability", async () => {
    await page.getByRole("button", { name: /Mock \(dev\)|ChatGPT|Gemini|Claude/ }).first().click();
    const opts = page.getByRole("option");
    assert.equal(await opts.count(), 4);
    for (const label of ["ChatGPT", "Gemini", "Claude"]) {
      const o = page.getByRole("option", { name: new RegExp(label) });
      assert(await o.isDisabled(), `${label} should be disabled without API key`);
      await o.getByText("Unavailable — API key not configured").waitFor();
    }
    await page.screenshot({ path: path.join(OUT, "05-model-selector.png") });
    await page.getByRole("option", { name: /Mock/ }).click();
  });

  await check("send a message, stream a markdown answer, credits are deducted", async () => {
    const before = Number((await page.getByRole("button", { name: /credits$/ }).textContent())!.match(/\d+/)![0]);
    await page.getByPlaceholder(/Message/).fill("My name is Alex and I am learning programming.");
    await page.keyboard.press("Enter");
    await page.getByText("Mock response").waitFor();
    await page.getByRole("button", { name: "Copy response" }).waitFor({ timeout: 15000 });
    assert(await page.locator("pre code").count() >= 1, "code block rendered");
    await page.waitForTimeout(400);
    const after = Number((await page.getByRole("button", { name: /credits$/ }).textContent())!.match(/\d+/)![0]);
    assert(after < before, `credits should decrease (${before} → ${after})`);
    await page.screenshot({ path: path.join(OUT, "06-chat.png") });
  });

  await check("memory is extracted and used in a new conversation", async () => {
    await page.waitForTimeout(800); // memory extraction runs after the response
    await page.getByRole("button", { name: "New conversation" }).click();
    await page.getByPlaceholder(/Message/).fill("What do you know about me?");
    await page.keyboard.press("Enter");
    await page.getByText("The user's name is Alex.").first().waitFor({ timeout: 15000 });
    await page.getByText("The user is learning programming.").first().waitFor();
  });

  await check("memory panel lists memories and can delete one", async () => {
    await page.getByRole("button", { name: "Memory" }).click();
    const dialog = page.getByRole("dialog", { name: "Memory" });
    await dialog.getByText("The user is learning programming.").waitFor();
    await page.screenshot({ path: path.join(OUT, "07-memory.png") });
    const before = await dialog.getByRole("button", { name: "Delete memory" }).count();
    await dialog.getByRole("button", { name: "Delete memory" }).first().click();
    await page.waitForTimeout(300);
    assert.equal(await dialog.getByRole("button", { name: "Delete memory" }).count(), before - 1);
    await page.keyboard.press("Escape");
  });

  await check("upload an image, preview it, ask about it", async () => {
    const img = await sharp({ create: { width: 320, height: 200, channels: 3, background: "#3b5bdb" } })
      .composite([{ input: Buffer.from(`<svg width="320" height="200"><text x="40" y="120" font-size="64" fill="white">2x+5=19</text></svg>`) }])
      .png().toBuffer();
    await page.locator('input[type="file"]').setInputFiles({ name: "problem.png", mimeType: "image/png", buffer: img });
    await page.getByRole("img", { name: "problem.png" }).waitFor();
    await page.getByPlaceholder(/Message/).fill("Solve the equation in this photo");
    // Send stays disabled until the upload has finished on the server.
    await page.waitForFunction(() => !(document.querySelector('button[aria-label="Send message"]') as HTMLButtonElement | null)?.disabled);
    await page.keyboard.press("Enter");
    await page.getByText(/I received \*?\*?1/).first().waitFor({ timeout: 15000 }).catch(async () => { await page.getByText("image(s)").first().waitFor(); });
    await page.getByRole("button", { name: "Regenerate response" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Copy response" }).count(), 2);
    await page.screenshot({ path: path.join(OUT, "08-image.png") });
  });

  await check("regenerate replaces the last answer", async () => {
    const n = await page.getByRole("button", { name: "Copy response" }).count();
    await page.getByRole("button", { name: "Regenerate response" }).click();
    await page.getByRole("button", { name: "Stop generating" }).waitFor();
    await page.getByRole("button", { name: "Regenerate response" }).waitFor({ timeout: 15000 });
    assert.equal(await page.getByRole("button", { name: "Copy response" }).count(), n);
  });

  await check("conversation history persists across reloads", async () => {
    await page.reload();
    await page.getByRole("button", { name: /What do you know about me/ }).waitFor();
    await page.getByRole("button", { name: /My name is Alex/ }).click();
    await page.getByText("My name is Alex and I am learning programming.").first().waitFor();
  });

  await check("server enforces authorisation, CSRF and credits", async () => {
    const r1 = await page.evaluate(() => fetch("/api/admin/stats").then((r) => r.status));
    assert.equal(r1, 403, "member must not reach admin API");
    const r2 = await page.request.post(`${BASE}/api/chat`, { headers: { Origin: "https://evil.example", "Content-Type": "application/json" }, data: { provider: "MOCK", message: "hi" } });
    assert.equal(r2.status(), 403, "cross-origin POST rejected");
    const anon = await (await browser.newContext()).request.get(`${BASE}/api/conversations`);
    assert.equal(anon.status(), 401, "anonymous API access rejected");
    // Burn remaining credits with parallel direct API calls → must stop at 402, never negative.
    const statuses: number[] = await page.evaluate(`(async () => {
      const go = () => fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider: "MOCK", message: "x".repeat(4000) }) }).then(async (r) => { if (r.body) await r.text(); return r.status; });
      const all = [];
      for (let round = 0; round < 6; round++) all.push(...(await Promise.all([go(), go(), go()])));
      return all;
    })()`);
    assert(statuses.includes(402), `expected 402 once credits ran out, got ${statuses.join(",")}`);
    const me = await page.evaluate(() => fetch("/api/me").then((r) => r.json()));
    assert(me.balance.available >= 0, "balance never negative");
    await page.reload();
    await page.getByPlaceholder(/Message/).fill("one more?");
    await page.keyboard.press("Enter");
    await page.getByText(/run out of credits|enough credits|sending messages too quickly/).waitFor(); // 402 or the per-minute rate limit, both enforced server-side
    await page.screenshot({ path: path.join(OUT, "09-out-of-credits.png") });
  });

  await check("mobile layout works (sidebar drawer)", async () => {
    const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: await ctx.storageState() });
    const mp = await m.newPage();
    await mp.goto(`${BASE}/workspace/chat`);
    await mp.getByRole("button", { name: "Open sidebar" }).click();
    await mp.getByRole("button", { name: "New conversation" }).waitFor();
    await mp.screenshot({ path: path.join(OUT, "10-mobile-chat.png") });
    const mh = await m.newPage();
    await mh.goto(BASE);
    await mh.waitForTimeout(3000);
    await mh.screenshot({ path: path.join(OUT, "11-mobile-home.png") });
    await m.close();
  });

  await check("admin can disable the code; user is signed out immediately", async () => {
    const admin = await browser.newContext({ viewport: { width: 1360, height: 900 } });
    const ap = await admin.newPage();
    await ap.goto(`${BASE}/workspace`);
    await typePin(ap, PIN);
    await ap.waitForURL(`${BASE}/workspace/admin`);
    await ap.screenshot({ path: path.join(OUT, "12-admin-overview.png") });
    await ap.goto(`${BASE}/workspace/admin/users`);
    await ap.locator("tr", { hasText: "Martin" }).first().click();
    await ap.getByRole("button", { name: /Add \d+/ }).click();
    await ap.getByText("Added 50 credits").waitFor();
    await ap.getByRole("button", { name: "Disable code" }).click();
    await ap.getByText("Code disabled").waitFor();
    await ap.screenshot({ path: path.join(OUT, "13-admin-user.png") });
    const status = await page.evaluate(() => fetch("/api/me").then((r) => r.status));
    assert.equal(status, 401, "disabled code's session is no longer valid");
    await ap.goto(`${BASE}/workspace/admin/settings`);
    await ap.getByText("Credit costs").waitFor();
    await ap.screenshot({ path: path.join(OUT, "14-admin-settings.png"), fullPage: true });
    await admin.close();
  });

  const relevant = consoleErrors.filter((e) => !/Failed to load resource: the server responded with a status of (401|402|403|429)/.test(e));
  await check("no unexpected browser console errors", async () => {
    assert.deepEqual(relevant, []);
  });

  await browser.close();
  console.log(process.exitCode ? "E2E FAILED" : "E2E PASSED");
}

main().catch(() => { process.exitCode = 1; });
