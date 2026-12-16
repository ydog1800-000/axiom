import "server-only";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { issueAccessCode } from "@/lib/auth/credentials";
import { revokeSessionsForCode, revokeSessionsForUser } from "@/lib/auth/session";
import { createBalance, getBalance } from "@/lib/credits/ledger";
import { getSettings } from "@/lib/settings";
import { HttpError } from "@/lib/security/request";

const name = z.string().trim().min(1, "Required").max(80).regex(/^[\p{L}\p{M}' .-]+$/u, "Letters, spaces, apostrophes and hyphens only");
const dateInput = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v, ctx) => {
    if (!v) return null;
    const d = new Date(v.length === 10 ? `${v}T23:59:59.999Z` : v);
    if (Number.isNaN(d.getTime())) {
      ctx.addIssue({ code: "custom", message: "Invalid date" });
      return z.NEVER;
    }
    return d;
  });

export const createUserInput = z.object({
  firstName: name,
  lastName: name,
  username: z
    .string()
    .trim()
    .max(40)
    .regex(/^[a-zA-Z0-9_.-]*$/, "Letters, numbers, dot, dash and underscore only")
    .optional()
    .nullable()
    .transform((v) => (v ? v.toLowerCase() : null)),
  weeklyCredits: z.coerce.number().int().min(0).max(1_000_000),
  initialCredits: z.coerce.number().int().min(0).max(1_000_000).default(0),
  expiresAt: dateInput,
  notes: z.string().trim().max(2000).optional().nullable().transform((v) => v || null),
});

export async function createMember(raw: unknown, adminId: string) {
  const input = createUserInput.parse(raw);
  if (input.expiresAt && input.expiresAt.getTime() <= Date.now()) throw new HttpError(400, "invalid_input", "The expiration date must be in the future");
  const settings = await getSettings();
  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          kind: "MEMBER",
          firstName: input.firstName,
          lastName: input.lastName,
          username: input.username,
          notes: input.notes,
          accessExpiresAt: input.expiresAt,
          createdByAdminId: adminId,
        },
      });
      const code = await issueAccessCode(tx, user.id, input.expiresAt);
      await createBalance(tx, user.id, input.weeklyCredits, input.initialCredits, settings.weeklyReset, adminId);
      await tx.auditLog.create({
        data: { adminId, targetUserId: user.id, action: "user_created", details: { weeklyCredits: input.weeklyCredits, initialCredits: input.initialCredits, expiresAt: input.expiresAt?.toISOString() ?? null } },
      });
      return { user: { id: user.id, firstName: user.firstName, lastName: user.lastName, username: user.username }, accessCode: code.formatted };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new HttpError(409, "username_taken", "That username is already taken");
    throw err;
  }
}

export const listQuery = z.object({
  q: z.string().trim().max(100).optional().default(""),
  status: z.enum(["all", "active", "disabled", "revoked", "expired", "suspended", "no_credits"]).default("all"),
  sort: z.enum(["created", "name", "credits", "used"]).default("created"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export type UserRow = {
  id: string;
  firstName: string;
  lastName: string;
  username: string | null;
  accountStatus: "ACTIVE" | "SUSPENDED";
  codeStatus: "ACTIVE" | "DISABLED" | "REVOKED" | "EXPIRED" | "NONE";
  codeLast4: string | null;
  available: number;
  weekly: number;
  bonus: number;
  weeklyAllowance: number;
  totalUsed: number;
  expiresAt: string | null;
  createdAt: string;
  lastUsedAt: string | null;
};

function currentCodeStatus(codes: { status: string; expiresAt: Date | null; last4: string; lastUsedAt: Date | null }[], userExpires: Date | null): { status: UserRow["codeStatus"]; last4: string | null; lastUsedAt: Date | null } {
  const code = codes.find((c) => c.status !== "REVOKED") ?? codes[0];
  if (!code) return { status: "NONE", last4: null, lastUsedAt: null };
  const now = Date.now();
  const expired = (code.expiresAt && code.expiresAt.getTime() <= now) || (userExpires && userExpires.getTime() <= now);
  const status = code.status === "ACTIVE" && expired ? "EXPIRED" : (code.status as "ACTIVE" | "DISABLED" | "REVOKED");
  return { status, last4: code.last4, lastUsedAt: code.lastUsedAt };
}

export async function listMembers(raw: unknown) {
  const { q, status, sort, page } = listQuery.parse(raw);
  const now = new Date();
  const where: Prisma.UserWhereInput = { kind: "MEMBER" };
  if (q) {
    where.OR = [
      { firstName: { contains: q, mode: "insensitive" } },
      { lastName: { contains: q, mode: "insensitive" } },
      { username: { contains: q, mode: "insensitive" } },
      ...(/^\d{4}$/.test(q) ? [{ accessCodes: { some: { last4: q } } }] : []),
    ];
  }
  const notRevoked = { status: { not: "REVOKED" as const } };
  switch (status) {
    case "active":
      where.status = "ACTIVE";
      where.accessCodes = { some: { status: "ACTIVE", OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } };
      where.AND = [{ OR: [{ accessExpiresAt: null }, { accessExpiresAt: { gt: now } }] }];
      break;
    case "disabled":
      where.accessCodes = { some: { status: "DISABLED" } };
      break;
    case "revoked":
      where.accessCodes = { none: notRevoked };
      break;
    case "expired":
      where.accessExpiresAt = { lte: now };
      break;
    case "suspended":
      where.status = "SUSPENDED";
      break;
    case "no_credits":
      where.balance = { weeklyBalance: 0, bonusBalance: 0 };
      break;
  }
  const orderBy: Prisma.UserOrderByWithRelationInput[] =
    sort === "name" ? [{ lastName: "asc" }, { firstName: "asc" }] : sort === "used" ? [{ balance: { totalUsed: "desc" } }] : sort === "credits" ? [{ balance: { bonusBalance: "desc" } }] : [{ createdAt: "desc" }];
  const pageSize = 25;
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { balance: true, accessCodes: { orderBy: { createdAt: "desc" }, take: 3 } },
    }),
  ]);
  const rows: UserRow[] = users.map((u) => {
    const code = currentCodeStatus(u.accessCodes, u.accessExpiresAt);
    return {
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      username: u.username,
      accountStatus: u.status,
      codeStatus: code.status,
      codeLast4: code.last4,
      available: (u.balance?.weeklyBalance ?? 0) + (u.balance?.bonusBalance ?? 0),
      weekly: u.balance?.weeklyBalance ?? 0,
      bonus: u.balance?.bonusBalance ?? 0,
      weeklyAllowance: u.balance?.weeklyAllowance ?? 0,
      totalUsed: u.balance?.totalUsed ?? 0,
      expiresAt: u.accessExpiresAt?.toISOString() ?? null,
      createdAt: u.createdAt.toISOString(),
      lastUsedAt: code.lastUsedAt?.toISOString() ?? null,
    };
  });
  return { rows, total, page, pageSize };
}

export async function getMemberDetail(id: string) {
  const user = await prisma.user.findFirst({
    where: { id, kind: "MEMBER" },
    include: { accessCodes: { orderBy: { createdAt: "desc" } } },
  });
  if (!user) throw new HttpError(404, "not_found", "User not found");
  const [balance, transactions, usage, memoriesCount, conversationsCount] = await Promise.all([
    getBalance(id),
    prisma.creditTransaction.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.usageLog.groupBy({ by: ["provider"], where: { userId: id }, _count: true, _sum: { creditCost: true, inputTokens: true, outputTokens: true } }),
    prisma.memory.count({ where: { userId: id } }),
    prisma.conversation.count({ where: { userId: id } }),
  ]);
  const code = currentCodeStatus(user.accessCodes, user.accessExpiresAt);
  return {
    user: {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      username: user.username,
      notes: user.notes,
      status: user.status,
      accessExpiresAt: user.accessExpiresAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
    },
    code,
    codes: user.accessCodes.map((c) => ({ id: c.id, last4: c.last4, status: c.status, createdAt: c.createdAt.toISOString(), lastUsedAt: c.lastUsedAt?.toISOString() ?? null, revokedAt: c.revokedAt?.toISOString() ?? null })),
    balance,
    transactions: transactions.map((t) => ({ id: t.id, type: t.type, amount: t.amount, weeklyAfter: t.weeklyAfter, bonusAfter: t.bonusAfter, reason: t.reason, createdAt: t.createdAt.toISOString() })),
    usage: usage.map((u) => ({ provider: u.provider, requests: u._count, credits: u._sum.creditCost ?? 0, inputTokens: u._sum.inputTokens ?? 0, outputTokens: u._sum.outputTokens ?? 0 })),
    memoriesCount,
    conversationsCount,
  };
}

export const updateUserInput = z.object({
  firstName: name.optional(),
  lastName: name.optional(),
  username: z.string().trim().max(40).regex(/^[a-zA-Z0-9_.-]*$/).optional().nullable().transform((v) => (v === undefined ? undefined : v ? v.toLowerCase() : null)),
  notes: z.string().trim().max(2000).optional().nullable(),
  expiresAt: dateInput,
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
});

export async function updateMember(id: string, raw: unknown, adminId: string) {
  const input = updateUserInput.parse(raw);
  const user = await prisma.user.findFirst({ where: { id, kind: "MEMBER" } });
  if (!user) throw new HttpError(404, "not_found", "User not found");
  const hasExpires = raw && typeof raw === "object" && "expiresAt" in raw;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          firstName: input.firstName,
          lastName: input.lastName,
          username: input.username,
          notes: input.notes,
          status: input.status,
          ...(hasExpires ? { accessExpiresAt: input.expiresAt } : {}),
        },
      });
      if (hasExpires) await tx.accessCode.updateMany({ where: { userId: id, status: { not: "REVOKED" } }, data: { expiresAt: input.expiresAt } });
      await tx.auditLog.create({ data: { adminId, targetUserId: id, action: input.status === "SUSPENDED" ? "user_suspended" : input.status === "ACTIVE" && user.status !== "ACTIVE" ? "user_reactivated" : "user_updated", details: JSON.parse(JSON.stringify(input)) } });
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new HttpError(409, "username_taken", "That username is already taken");
    throw err;
  }
  if (input.status === "SUSPENDED") await revokeSessionsForUser(id);
}

export async function deleteMember(id: string, adminId: string) {
  const user = await prisma.user.findFirst({ where: { id, kind: "MEMBER" } });
  if (!user) throw new HttpError(404, "not_found", "User not found");
  await prisma.user.delete({ where: { id } });
  await prisma.auditLog.create({ data: { adminId, action: "user_deleted", details: { name: `${user.firstName} ${user.lastName}` } } });
}

export type CodeAction = "disable" | "reactivate" | "revoke" | "regenerate";

export async function accessCodeAction(userId: string, action: CodeAction, adminId: string): Promise<{ accessCode?: string }> {
  const user = await prisma.user.findFirst({ where: { id: userId, kind: "MEMBER" }, include: { accessCodes: { where: { status: { not: "REVOKED" } }, orderBy: { createdAt: "desc" } } } });
  if (!user) throw new HttpError(404, "not_found", "User not found");
  const current = user.accessCodes[0];

  if (action === "regenerate") {
    const result = await prisma.$transaction(async (tx) => {
      await tx.accessCode.updateMany({ where: { userId, status: { not: "REVOKED" } }, data: { status: "REVOKED", revokedAt: new Date() } });
      const code = await issueAccessCode(tx, userId, user.accessExpiresAt);
      await tx.auditLog.create({ data: { adminId, targetUserId: userId, action: "code_regenerated" } });
      return code;
    });
    for (const c of user.accessCodes) await revokeSessionsForCode(c.id);
    return { accessCode: result.formatted };
  }

  if (!current) throw new HttpError(400, "no_code", "This user has no active access code. Generate a new one.");
  if (action === "disable") {
    if (current.status === "DISABLED") throw new HttpError(400, "already_disabled", "The code is already disabled");
    await prisma.accessCode.update({ where: { id: current.id }, data: { status: "DISABLED", disabledAt: new Date() } });
    await revokeSessionsForCode(current.id);
  } else if (action === "reactivate") {
    if (current.status === "ACTIVE") throw new HttpError(400, "already_active", "The code is already active");
    await prisma.accessCode.update({ where: { id: current.id }, data: { status: "ACTIVE", disabledAt: null } });
  } else if (action === "revoke") {
    await prisma.accessCode.update({ where: { id: current.id }, data: { status: "REVOKED", revokedAt: new Date() } });
    await revokeSessionsForCode(current.id);
  }
  await prisma.auditLog.create({ data: { adminId, targetUserId: userId, action: `code_${action === "disable" ? "disabled" : action === "reactivate" ? "reactivated" : "revoked"}` } });
  return {};
}

// ── Statistics ─────────────────────────────────────────────────────────────

export async function getOverview() {
  const now = new Date();
  const since = new Date(now.getTime() - 13 * 86_400_000);
  since.setUTCHours(0, 0, 0, 0);

  const [totalUsers, activeCodes, grants, weeklyGranted, positiveAdjust, used, usageByProvider, daily, recentAudit, recentUsage, totals] = await Promise.all([
    prisma.user.count({ where: { kind: "MEMBER" } }),
    prisma.accessCode.count({
      where: {
        status: "ACTIVE",
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        user: { kind: "MEMBER", status: "ACTIVE", OR: [{ accessExpiresAt: null }, { accessExpiresAt: { gt: now } }] },
      },
    }),
    prisma.creditTransaction.aggregate({ where: { type: { in: ["INITIAL", "ADMIN_ADD"] } }, _sum: { amount: true } }),
    prisma.weeklyAllocation.aggregate({ _sum: { allowance: true } }),
    prisma.creditTransaction.aggregate({ where: { type: { in: ["ALLOWANCE_CHANGE", "ADMIN_RESET_WEEKLY"] }, amount: { gt: 0 } }, _sum: { amount: true } }),
    prisma.creditTransaction.aggregate({ where: { type: "USAGE" }, _sum: { amount: true } }),
    prisma.usageLog.groupBy({ by: ["provider"], where: { createdAt: { gte: since } }, _count: true, _sum: { creditCost: true } }),
    prisma.$queryRaw<{ day: Date; requests: bigint; credits: bigint; errors: bigint }[]>`
      SELECT date_trunc('day', "createdAt") AS day, count(*) AS requests,
             coalesce(sum(CASE WHEN "isAdmin" THEN 0 ELSE "creditCost" END), 0) AS credits,
             count(*) FILTER (WHERE "status" = 'ERROR') AS errors
      FROM "usage_logs" WHERE "createdAt" >= ${since}
      GROUP BY 1 ORDER BY 1`,
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 12 }),
    prisma.usageLog.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { user: { select: { firstName: true, lastName: true, kind: true } } } }),
    prisma.usageLog.aggregate({ _count: true, _sum: { inputTokens: true, outputTokens: true } }),
  ]);

  const targetIds = [...new Set(recentAudit.map((a) => a.targetUserId).filter(Boolean) as string[])];
  const targets = await prisma.user.findMany({ where: { id: { in: targetIds } }, select: { id: true, firstName: true, lastName: true } });
  const nameOf = (id: string | null) => {
    const t = targets.find((x) => x.id === id);
    return t ? `${t.firstName} ${t.lastName}`.trim() : null;
  };

  const days: { day: string; requests: number; credits: number; errors: number }[] = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(since.getTime() + i * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    const row = daily.find((r) => r.day.toISOString().slice(0, 10) === key);
    days.push({ day: key, requests: Number(row?.requests ?? 0), credits: Number(row?.credits ?? 0), errors: Number(row?.errors ?? 0) });
  }

  return {
    totals: {
      users: totalUsers,
      activeCodes,
      creditsDistributed: (grants._sum.amount ?? 0) + (weeklyGranted._sum.allowance ?? 0) + (positiveAdjust._sum.amount ?? 0),
      creditsUsed: -(used._sum.amount ?? 0),
      requests: totals._count,
      inputTokens: totals._sum.inputTokens ?? 0,
      outputTokens: totals._sum.outputTokens ?? 0,
    },
    providers: usageByProvider.map((p) => ({ provider: p.provider, requests: p._count, credits: p._sum.creditCost ?? 0 })),
    daily: days,
    recentActivity: recentAudit.map((a) => ({ id: a.id, action: a.action, target: nameOf(a.targetUserId), createdAt: a.createdAt.toISOString() })),
    recentUsage: recentUsage.map((u) => ({
      id: u.id,
      user: u.user.kind === "ADMIN" ? "Administrator" : `${u.user.firstName} ${u.user.lastName}`,
      provider: u.provider,
      model: u.model,
      credits: u.isAdmin ? 0 : u.creditCost,
      status: u.status,
      createdAt: u.createdAt.toISOString(),
    })),
  };
}

export async function getActivity(raw: unknown) {
  const { page } = z.object({ page: z.coerce.number().int().min(1).max(10_000).default(1) }).parse(raw);
  const pageSize = 50;
  const [audit, usage] = await Promise.all([
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.usageLog.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { user: { select: { firstName: true, lastName: true, kind: true } } } }),
  ]);
  const ids = [...new Set(audit.map((a) => a.targetUserId).filter(Boolean) as string[])];
  const targets = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true } });
  return {
    page,
    audit: audit.map((a) => {
      const t = targets.find((x) => x.id === a.targetUserId);
      const details = (a.details ?? {}) as Record<string, unknown>;
      return { id: a.id, action: a.action, target: t ? `${t.firstName} ${t.lastName}`.trim() : null, reason: typeof details.reason === "string" ? details.reason : null, createdAt: a.createdAt.toISOString() };
    }),
    usage: usage.map((u) => ({
      id: u.id,
      user: u.user.kind === "ADMIN" ? "Administrator" : `${u.user.firstName} ${u.user.lastName}`,
      provider: u.provider,
      model: u.model,
      inputTokens: u.inputTokens,
      outputTokens: u.outputTokens,
      images: u.imageCount,
      credits: u.isAdmin ? 0 : u.creditCost,
      isAdmin: u.isAdmin,
      status: u.status,
      errorCode: u.errorCode,
      latencyMs: u.latencyMs,
      createdAt: u.createdAt.toISOString(),
    })),
  };
}
