import "server-only";
import type { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import type { SessionKind } from "@prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { randomToken, sha256 } from "@/lib/security/hash";
import { HttpError } from "@/lib/security/request";

export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-axs" : "axs";

const TTL_MS: Record<SessionKind, number> = {
  ADMIN: 8 * 60 * 60 * 1000, // 8 hours absolute
  USER: 30 * 24 * 60 * 60 * 1000, // 30 days absolute
};
const IDLE_MS: Record<SessionKind, number> = {
  ADMIN: 60 * 60 * 1000, // 1 hour idle
  USER: 7 * 24 * 60 * 60 * 1000, // 7 days idle
};
const TOUCH_EVERY_MS = 5 * 60 * 1000;

export type Principal = {
  sessionId: string;
  kind: SessionKind;
  isAdmin: boolean;
  userId: string;
  adminId: string | null;
  accessCodeId: string | null;
  firstName: string;
  lastName: string;
};

export async function createSession(opts: {
  kind: SessionKind;
  userId: string;
  adminId?: string;
  accessCodeId?: string;
  ipHash?: string;
  userAgent?: string | null;
}) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + TTL_MS[opts.kind]);
  await prisma.session.create({
    data: {
      tokenHash: sha256(token),
      kind: opts.kind,
      userId: opts.userId,
      adminId: opts.adminId,
      accessCodeId: opts.accessCodeId,
      ipHash: opts.ipHash,
      userAgent: opts.userAgent?.slice(0, 300),
      expiresAt,
    },
  });
  return { token, expiresAt };
}

export function setSessionCookie(res: NextResponse, token: string, expiresAt: Date) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: env.isProd, sameSite: "strict", path: "/", maxAge: 0 });
}

/**
 * Resolve a raw session token to a principal. Every call re-checks account,
 * access-code and expiry state in the database, so disabling a user or code
 * takes effect immediately for all their open tabs.
 */
export async function resolveSession(token: string | undefined | null): Promise<Principal | null> {
  if (!token || token.length > 100) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true, accessCode: true, admin: true },
  });
  if (!session || session.revokedAt) return null;
  const now = Date.now();
  if (session.expiresAt.getTime() <= now) return null;
  if (now - session.lastSeenAt.getTime() > IDLE_MS[session.kind]) return null;

  const { user } = session;
  if (user.status !== "ACTIVE") return null;

  if (session.kind === "ADMIN") {
    if (!session.admin || user.kind !== "ADMIN") return null;
  } else {
    const code = session.accessCode;
    if (user.kind !== "MEMBER" || !code || code.status !== "ACTIVE") return null;
    if (code.expiresAt && code.expiresAt.getTime() <= now) return null;
    if (user.accessExpiresAt && user.accessExpiresAt.getTime() <= now) return null;
  }

  if (now - session.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    await prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
  }

  return {
    sessionId: session.id,
    kind: session.kind,
    isAdmin: session.kind === "ADMIN",
    userId: user.id,
    adminId: session.adminId,
    accessCodeId: session.accessCodeId,
    firstName: user.firstName,
    lastName: user.lastName,
  };
}

/** For route handlers. */
export async function requireSession(req: NextRequest, kind?: SessionKind): Promise<Principal> {
  const p = await resolveSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!p) throw new HttpError(401, "unauthenticated", "Please sign in again");
  if (kind && p.kind !== kind) throw new HttpError(403, "forbidden", "Not allowed");
  return p;
}

export const requireAdmin = (req: NextRequest) => requireSession(req, "ADMIN");

/** For server components / layouts. */
export async function getPageSession(): Promise<Principal | null> {
  const store = await cookies();
  return resolveSession(store.get(SESSION_COOKIE)?.value);
}

export async function revokeSession(token: string | undefined) {
  if (!token) return;
  await prisma.session.updateMany({ where: { tokenHash: sha256(token), revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function revokeSessionsForCode(accessCodeId: string) {
  await prisma.session.updateMany({ where: { accessCodeId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function revokeSessionsForUser(userId: string) {
  await prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}
