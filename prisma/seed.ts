/**
 * Seeds the administrator account from ADMIN_PIN and stores default settings.
 * Run: npm run db:seed
 */
import { prisma } from "@/lib/db";
import { upsertAdmin } from "@/lib/auth/credentials";
import { DEFAULT_SETTINGS } from "@/lib/settings";

async function main() {
  const pin = process.env.ADMIN_PIN?.replace(/\D/g, "");
  const existing = await prisma.adminAccount.count();
  if (!pin) {
    if (!existing) throw new Error("Set ADMIN_PIN (8–16 digits) in the environment to create the administrator account.");
    console.log("ADMIN_PIN not set — keeping the existing administrator PIN.");
  } else if (existing && process.env.FORCE_ADMIN_PIN !== "true") {
    console.log("Administrator already exists — PIN unchanged. Use `npm run admin:set-pin` to change it.");
  } else {
    await upsertAdmin(pin, process.env.ADMIN_LABEL || "Administrator");
    console.log("Administrator account ready (PIN stored as a scrypt hash).");
  }
  await prisma.appSetting.upsert({ where: { key: "app" }, create: { key: "app", value: DEFAULT_SETTINGS }, update: {} });
  console.log("Default settings ready.");
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
