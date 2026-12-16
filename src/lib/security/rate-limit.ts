import "server-only";
import { prisma } from "@/lib/db";

export type RateLimitResult = { ok: boolean; remaining: number; retryAfterSec: number };

/**
 * Fixed-window counter stored in PostgreSQL. A single atomic UPSERT makes it
 * safe under concurrency (multiple tabs, processes or server instances).
 */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<RateLimitResult> {
  const rows = await prisma.$queryRaw<{ count: number; expiresAt: Date }[]>`
    INSERT INTO "rate_limit_buckets" ("key", "count", "windowStart", "expiresAt")
    VALUES (${key}, 1, now(), now() + make_interval(secs => ${windowSec}))
    ON CONFLICT ("key") DO UPDATE SET
      "count"       = CASE WHEN "rate_limit_buckets"."expiresAt" <= now() THEN 1 ELSE "rate_limit_buckets"."count" + 1 END,
      "windowStart" = CASE WHEN "rate_limit_buckets"."expiresAt" <= now() THEN now() ELSE "rate_limit_buckets"."windowStart" END,
      "expiresAt"   = CASE WHEN "rate_limit_buckets"."expiresAt" <= now() THEN now() + make_interval(secs => ${windowSec}) ELSE "rate_limit_buckets"."expiresAt" END
    RETURNING "count", "expiresAt"`;
  const { count, expiresAt } = rows[0];
  const retryAfterSec = Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 1000));
  return { ok: count <= limit, remaining: Math.max(0, limit - count), retryAfterSec };
}

export async function resetRateLimit(key: string) {
  await prisma.rateLimitBucket.deleteMany({ where: { key } });
}

/** Opportunistic cleanup of expired buckets (called occasionally). */
export async function pruneRateLimits() {
  await prisma.rateLimitBucket.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 3600_000) } } });
}
