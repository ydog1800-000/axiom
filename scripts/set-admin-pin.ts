/**
 * Change the administrator PIN and sign out all admin sessions.
 * Usage: ADMIN_PIN=12345678 npm run admin:set-pin
 *    or: npm run admin:set-pin            (prompts, input hidden)
 */
import { createInterface } from "node:readline";
import { prisma } from "@/lib/db";
import { upsertAdmin } from "@/lib/auth/credentials";

function ask(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    out._writeToOutput = (s: string) => { if (s.includes(question)) process.stdout.write(s); };
    rl.question(question, (a) => { rl.close(); process.stdout.write("\n"); resolve(a); });
  });
}

async function main() {
  let pin = process.env.ADMIN_PIN?.replace(/\D/g, "") ?? "";
  if (!pin) {
    pin = (await ask("New admin PIN (8–16 digits): ")).replace(/\D/g, "");
    const again = (await ask("Repeat PIN: ")).replace(/\D/g, "");
    if (pin !== again) throw new Error("PINs do not match");
  }
  await upsertAdmin(pin, process.env.ADMIN_LABEL || "Administrator");
  console.log("Administrator PIN updated. Existing admin sessions were signed out.");
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
