import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { authenticateCredential } from "@/lib/auth/credentials";
import { createSession, setSessionCookie } from "@/lib/auth/session";
import { rateLimit, pruneRateLimits } from "@/lib/security/rate-limit";
import { assertSameOrigin, handler, HttpError, ipHash, parseJson } from "@/lib/security/request";

const body = z.object({ pin: z.string().min(1).max(32) });

const MESSAGES: Record<string, string> = {
  invalid: "Incorrect PIN",
  disabled: "This access code has been disabled",
  revoked: "This access code has been revoked",
  expired: "This access code has expired",
  suspended: "This account is suspended",
  locked: "Too many attempts. Try again later",
};

export const POST = handler(async (req: NextRequest) => {
  assertSameOrigin(req);
  const ip = ipHash(req);

  // Brute-force protection: per-IP short and long windows (stored in PostgreSQL).
  const short = await rateLimit(`login:15m:${ip}`, 10, 15 * 60);
  const long = await rateLimit(`login:24h:${ip}`, 40, 24 * 60 * 60);
  if (!short.ok || !long.ok) {
    throw new HttpError(429, "rate_limited", "Too many attempts. Please wait before trying again.", {
      retryAfterSec: Math.max(short.ok ? 0 : short.retryAfterSec, long.ok ? 0 : long.retryAfterSec),
    });
  }

  const { pin } = await parseJson(req, body, 1024);
  const result = await authenticateCredential(pin);

  if (!result.ok) {
    await prisma.auditLog.create({ data: { action: "login_failed", details: { reason: result.reason, ip } } });
    if (Math.random() < 0.05) pruneRateLimits().catch(() => {});
    throw new HttpError(401, "login_failed", MESSAGES[result.reason] ?? MESSAGES.invalid);
  }

  const { token, expiresAt } = await createSession({
    kind: result.kind,
    userId: result.userId,
    adminId: result.kind === "ADMIN" ? result.adminId : undefined,
    accessCodeId: result.kind === "USER" ? result.accessCodeId : undefined,
    ipHash: ip,
    userAgent: req.headers.get("user-agent"),
  });
  await prisma.auditLog.create({
    data: {
      action: result.kind === "ADMIN" ? "admin_login" : "user_login",
      adminId: result.kind === "ADMIN" ? result.adminId : null,
      targetUserId: result.userId,
      details: { ip },
    },
  });

  const res = NextResponse.json({ ok: true, redirect: result.kind === "ADMIN" ? "/workspace/admin" : "/workspace/chat" });
  setSessionCookie(res, token, expiresAt);
  return res;
});
