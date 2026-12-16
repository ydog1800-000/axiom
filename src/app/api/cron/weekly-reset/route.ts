import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { runDueWeeklyResets } from "@/lib/credits/ledger";
import { pruneOrphanUploads } from "@/lib/uploads/service";
import { pruneRateLimits } from "@/lib/security/rate-limit";
import { prisma } from "@/lib/db";
import { handler, HttpError } from "@/lib/security/request";

/** Called by a scheduler (Vercel Cron, systemd timer, …) with `Authorization: Bearer $CRON_SECRET`. */
async function run(req: NextRequest) {
  const secret = env.cronSecret;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    throw new HttpError(401, "unauthorized", "Unauthorized");
  }
  const resets = await runDueWeeklyResets();
  const pruned = await pruneOrphanUploads();
  await pruneRateLimits();
  await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 7 * 86_400_000) } } });
  return NextResponse.json({ ok: true, resets, prunedUploads: pruned });
}

export const POST = handler(run);
export const GET = handler(run);
