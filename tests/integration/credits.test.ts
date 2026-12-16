import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createMember, accessCodeAction } from "@/lib/admin/service";
import { authenticateCredential, upsertAdmin } from "@/lib/auth/credentials";
import { adminAdjustCredits, getBalance, reserveCredits, settleCredits } from "@/lib/credits/ledger";
import { saveMemories, retrieveMemories } from "@/lib/memory/service";
import { extractRuleMemories } from "@/lib/memory/rules";

let adminId: string;

beforeAll(async () => {
  await prisma.$executeRawUnsafe(`TRUNCATE "users", "app_settings", "rate_limit_buckets", "audit_logs" CASCADE`);
  adminId = await upsertAdmin("90817263", "Test Admin");
});

async function member(weekly: number, initial = 0, expiresAt: string | null = null) {
  return createMember({ firstName: "Test", lastName: "User", weeklyCredits: weekly, initialCredits: initial, expiresAt }, adminId);
}

describe("authentication", () => {
  it("accepts the admin PIN and member codes, rejects everything else", async () => {
    const { user, accessCode } = await member(10);
    const a = await authenticateCredential("90817263");
    expect(a).toMatchObject({ ok: true, kind: "ADMIN" });
    const u = await authenticateCredential(accessCode);
    expect(u).toMatchObject({ ok: true, kind: "USER", userId: user.id });
    expect(await authenticateCredential("000000000000")).toEqual({ ok: false, reason: "invalid" });
    expect(await authenticateCredential("abc")).toEqual({ ok: false, reason: "invalid" });
  });

  it("stores no plain-text credentials", async () => {
    const { user, accessCode } = await member(10);
    const code = await prisma.accessCode.findFirstOrThrow({ where: { userId: user.id } });
    const plain = accessCode.replace(/-/g, "");
    expect(JSON.stringify(code)).not.toContain(plain);
    const admin = await prisma.adminAccount.findFirstOrThrow();
    expect(admin.pinHash).not.toContain("90817263");
  });

  it("disabled, revoked and expired codes are refused", async () => {
    const { user, accessCode } = await member(10);
    await accessCodeAction(user.id, "disable", adminId);
    expect(await authenticateCredential(accessCode)).toEqual({ ok: false, reason: "disabled" });
    await accessCodeAction(user.id, "reactivate", adminId);
    expect(await authenticateCredential(accessCode)).toMatchObject({ ok: true });
    const { accessCode: fresh } = await accessCodeAction(user.id, "regenerate", adminId);
    expect(await authenticateCredential(accessCode)).toEqual({ ok: false, reason: "revoked" });
    expect(await authenticateCredential(fresh!)).toMatchObject({ ok: true });

    const m = await member(10);
    await prisma.user.update({ where: { id: m.user.id }, data: { accessExpiresAt: new Date(Date.now() - 1000) } });
    expect(await authenticateCredential(m.accessCode)).toEqual({ ok: false, reason: "expired" });
  });
});

describe("credit ledger", () => {
  it("creates weekly + initial balances with ledger entries", async () => {
    const { user } = await member(100, 25);
    const b = await getBalance(user.id);
    expect(b).toMatchObject({ weekly: 100, bonus: 25, available: 125, weeklyAllowance: 100 });
    const txs = await prisma.creditTransaction.findMany({ where: { userId: user.id } });
    expect(txs.map((t) => t.type).sort()).toEqual(["INITIAL", "WEEKLY_ALLOCATION"]);
  });

  it("prevents double spending under concurrency", async () => {
    const { user } = await member(10);
    // 25 parallel requests each trying to reserve 1 credit from a balance of 10.
    const results = await Promise.allSettled(Array.from({ length: 25 }, () => reserveCredits(user.id, (avail) => (avail >= 1 ? { reserve: 1 } : null))));
    const ok = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(ok.length).toBe(10);
    expect(rejected.length).toBe(15);
    expect((rejected[0] as PromiseRejectedResult).reason.code).toBe("insufficient_credits");
    expect((await getBalance(user.id)).available).toBe(0);
  });

  it("settles holds with the actual cost (refunding the difference)", async () => {
    const { user } = await member(20, 5);
    const { hold } = await reserveCredits(user.id, () => ({ reserve: 22 }));
    expect(hold).toMatchObject({ fromWeekly: 20, fromBonus: 2 });
    const log = await prisma.usageLog.create({ data: { userId: user.id, provider: "MOCK", model: "m", status: "SUCCESS" } });
    const { charged, balance } = await settleCredits(hold, 7, log.id, "test");
    expect(charged).toBe(7);
    expect(balance).toMatchObject({ weekly: 13, bonus: 5, totalUsed: 7 });
    const tx = await prisma.creditTransaction.findFirstOrThrow({ where: { userId: user.id, type: "USAGE" } });
    expect(tx.amount).toBe(-7);
  });

  it("refunds failed requests completely", async () => {
    const { user } = await member(10);
    const { hold } = await reserveCredits(user.id, () => ({ reserve: 6 }));
    await settleCredits(hold, 0, "", "failed");
    expect((await getBalance(user.id)).available).toBe(10);
  });

  it("applies the weekly reset lazily when due", async () => {
    const { user } = await member(50, 10);
    const { hold } = await reserveCredits(user.id, () => ({ reserve: 30 }));
    const log = await prisma.usageLog.create({ data: { userId: user.id, provider: "MOCK", model: "m", status: "SUCCESS" } });
    await settleCredits(hold, 30, log.id, "x");
    expect((await getBalance(user.id)).weekly).toBe(20);
    // Simulate one week passing: shift the current period (and its allocation) back by 7 days.
    const week = 7 * 86_400_000;
    const bal = await prisma.creditBalance.findUniqueOrThrow({ where: { userId: user.id } });
    await prisma.creditBalance.update({ where: { userId: user.id }, data: { periodStart: new Date(bal.periodStart.getTime() - week), nextResetAt: bal.periodStart } });
    await prisma.weeklyAllocation.updateMany({ where: { userId: user.id }, data: { periodStart: new Date(bal.periodStart.getTime() - week), periodEnd: bal.periodStart } });
    const b = await getBalance(user.id);
    expect(b).toMatchObject({ weekly: 50, bonus: 10 });
    expect(new Date(b.nextResetAt).getTime()).toBeGreaterThan(Date.now());
    const alloc = await prisma.weeklyAllocation.findMany({ where: { userId: user.id } });
    expect(alloc.length).toBe(2);
    expect(alloc.some((a) => a.expired === 20)).toBe(true);
  });

  it("admin operations: add, remove, allowance, reset", async () => {
    const { user } = await member(40);
    expect(await adminAdjustCredits(user.id, { action: "add", amount: 15 }, adminId)).toMatchObject({ bonus: 15, available: 55 });
    expect(await adminAdjustCredits(user.id, { action: "remove", amount: 20 }, adminId)).toMatchObject({ bonus: 0, weekly: 35 });
    expect(await adminAdjustCredits(user.id, { action: "set_weekly", amount: 60 }, adminId)).toMatchObject({ weeklyAllowance: 60, weekly: 55 });
    expect(await adminAdjustCredits(user.id, { action: "set_weekly", amount: 30 }, adminId)).toMatchObject({ weeklyAllowance: 30, weekly: 30 });
    expect(await adminAdjustCredits(user.id, { action: "remove", amount: 1000 }, adminId)).toMatchObject({ available: 0 });
    expect(await adminAdjustCredits(user.id, { action: "reset_weekly" }, adminId)).toMatchObject({ weekly: 30 });
  });

  it("the database refuses negative balances even if application code misbehaves", async () => {
    const { user } = await member(5);
    await expect(prisma.creditBalance.update({ where: { userId: user.id }, data: { weeklyBalance: -1 } })).rejects.toThrow();
  });
});

describe("memory isolation & retrieval", () => {
  it("keeps memories separate per user and retrieves relevant ones", async () => {
    const a = await member(10);
    const b = await member(10);
    await saveMemories(a.user.id, extractRuleMemories("My name is Alex and I am learning programming."), "RULES");
    await saveMemories(a.user.id, [{ category: "PROJECT", content: "The user is building a chess engine in Rust.", importance: 4 }], "MODEL");
    await saveMemories(b.user.id, extractRuleMemories("My name is Sam."), "RULES");

    const ma = await retrieveMemories(a.user.id, "how do I optimise my chess engine?", 10);
    expect(ma.map((m) => m.content)).toContain("The user's name is Alex.");
    expect(ma[0].content).toMatch(/chess engine/);
    expect(ma.some((m) => m.content.includes("Sam"))).toBe(false);

    const mb = await retrieveMemories(b.user.id, "hello", 10);
    expect(mb.map((m) => m.content)).toEqual(["The user's name is Sam."]);
  });

  it("slot facts replace older values instead of duplicating", async () => {
    const { user } = await member(10);
    await saveMemories(user.id, extractRuleMemories("My name is Alex."), "RULES");
    await saveMemories(user.id, extractRuleMemories("Actually, call me Alexander."), "RULES");
    const all = await prisma.memory.findMany({ where: { userId: user.id } });
    expect(all.map((m) => m.content)).toEqual(["The user's name is Alexander."]);
  });
});

describe("image storage", () => {
  const png = async () => {
    const sharp = (await import("sharp")).default;
    const buf = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#3366ff" } }).png().toBuffer();
    return new File([new Uint8Array(buf)], "test.png", { type: "image/png" });
  };

  it("stores images in the database when UPLOAD_DIR is not set, owner-only", async () => {
    const { storeImage, loadImage, deleteImage } = await import("@/lib/uploads/service");
    const saved = process.env.UPLOAD_DIR;
    delete process.env.UPLOAD_DIR;
    try {
      const { user } = await member(5);
      const { user: other } = await member(5);
      const f = await storeImage(user.id, await png());
      expect(f).toMatchObject({ mimeType: "image/png", width: 40, height: 30 });
      expect(f).not.toHaveProperty("data");
      expect(await prisma.uploadedFileData.count({ where: { fileId: f.id } })).toBe(1);
      const { data } = await loadImage(user.id, f.id);
      expect(data.subarray(1, 4).toString("ascii")).toBe("PNG");
      await expect(loadImage(other.id, f.id)).rejects.toMatchObject({ status: 404 });
      await deleteImage(user.id, f.id);
      expect(await prisma.uploadedFileData.count({ where: { fileId: f.id } })).toBe(0);
    } finally {
      if (saved !== undefined) process.env.UPLOAD_DIR = saved;
    }
  });

  it("stores images on disk when UPLOAD_DIR is set", async () => {
    const { storeImage, loadImage } = await import("@/lib/uploads/service");
    expect(process.env.UPLOAD_DIR).toBeTruthy();
    const { user } = await member(5);
    const f = await storeImage(user.id, await png());
    expect(await prisma.uploadedFileData.count({ where: { fileId: f.id } })).toBe(0);
    expect((await loadImage(user.id, f.id)).data.length).toBeGreaterThan(0);
  });
});
