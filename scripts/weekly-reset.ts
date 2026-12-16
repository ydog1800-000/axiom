/** Apply due weekly credit resets (for a system cron). Usage: npm run cron:weekly-reset */
import { prisma } from "@/lib/db";
import { runDueWeeklyResets } from "@/lib/credits/ledger";

runDueWeeklyResets()
  .then((n) => console.log(`Weekly resets applied: ${n}`))
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
