import "server-only";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { formatAccessCode, generateAccessCode, getDummyHash, hashSecret, hmacLookup, normalizeCode, verifySecret } from "@/lib/security/hash";
import type { Tx } from "@/lib/db";

export function codeLookupHash(normalized: string) {
  return hmacLookup(`access-code:${normalized}`, env.authSecret);
}

/** Create a fresh access code for a user inside a transaction. Returns the plain code ONCE. */
export async function issueAccessCode(tx: Tx, userId: string, expiresAt: Date | null) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateAccessCode();
    const lookupHash = codeLookupHash(code);
    const exists = await tx.accessCode.findUnique({ where: { lookupHash }, select: { id: true } });
    if (exists) continue;
    const row = await tx.accessCode.create({
      data: { userId, lookupHash, secretHash: await hashSecret(code), last4: code.slice(-4), expiresAt },
    });
    return { code, formatted: formatAccessCode(code), accessCode: row };
  }
  throw new Error("Could not generate a unique access code");
}

export type AuthResult =
  | { ok: true; kind: "ADMIN"; userId: string; adminId: string }
  | { ok: true; kind: "USER"; userId: string; accessCodeId: string }
  | { ok: false; reason: "invalid" | "disabled" | "revoked" | "expired" | "suspended" | "locked" };

/**
 * Validate a PIN / access code entered on the keypad. Admin PINs and member
 * codes share the same input; both are verified against hashes only.
 */
export async function authenticateCredential(input: string): Promise<AuthResult> {
  const pin = normalizeCode(input);
  if (!/^\d{6,16}$/.test(pin)) {
    await verifySecret(pin, await getDummyHash());
    return { ok: false, reason: "invalid" };
  }

  // 1) Member access code: indexed HMAC lookup, then scrypt verification.
  const code = await prisma.accessCode.findUnique({ where: { lookupHash: codeLookupHash(pin) }, include: { user: true } });
  if (code && (await verifySecret(pin, code.secretHash))) {
    const now = Date.now();
    if (code.status === "REVOKED") return { ok: false, reason: "revoked" };
    if (code.status === "DISABLED") return { ok: false, reason: "disabled" };
    if (code.user.status !== "ACTIVE") return { ok: false, reason: "suspended" };
    if ((code.expiresAt && code.expiresAt.getTime() <= now) || (code.user.accessExpiresAt && code.user.accessExpiresAt.getTime() <= now)) {
      return { ok: false, reason: "expired" };
    }
    await prisma.accessCode.update({ where: { id: code.id }, data: { lastUsedAt: new Date() } });
    return { ok: true, kind: "USER", userId: code.userId, accessCodeId: code.id };
  }
  if (!code) await verifySecret(pin, await getDummyHash());

  // 2) Administrator PIN (there are only a handful of admin accounts).
  const admins = await prisma.adminAccount.findMany({ include: { user: true } });
  for (const admin of admins) {
    if (await verifySecret(pin, admin.pinHash)) {
      if (admin.lockedUntil && admin.lockedUntil.getTime() > Date.now()) return { ok: false, reason: "locked" };
      if (admin.user.status !== "ACTIVE") return { ok: false, reason: "suspended" };
      await prisma.adminAccount.update({ where: { id: admin.id }, data: { lastLoginAt: new Date(), failedAttempts: 0 } });
      return { ok: true, kind: "ADMIN", userId: admin.userId, adminId: admin.id };
    }
  }
  return { ok: false, reason: "invalid" };
}

/** Create or update the admin account. Used by the seed / set-pin scripts. */
export async function upsertAdmin(pin: string, label = "Administrator") {
  if (!/^\d{8,16}$/.test(pin)) throw new Error("Admin PIN must be 8–16 digits");
  const pinHash = await hashSecret(pin);
  const existing = await prisma.adminAccount.findFirst({ orderBy: { createdAt: "asc" } });
  if (existing) {
    await prisma.adminAccount.update({ where: { id: existing.id }, data: { pinHash, label, failedAttempts: 0, lockedUntil: null } });
    await prisma.session.updateMany({ where: { adminId: existing.id, revokedAt: null }, data: { revokedAt: new Date() } });
    return existing.id;
  }
  const user = await prisma.user.create({
    data: { kind: "ADMIN", firstName: label, lastName: "", admin: { create: { label, pinHash } } },
    include: { admin: true },
  });
  return user.admin!.id;
}
