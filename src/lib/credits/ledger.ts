import "server-only";
import type { CreditTxType } from "@prisma/client";
import { prisma, type Tx } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { HttpError } from "@/lib/security/request";
import { currentPeriodStart, nextResetAfter, type ResetSchedule } from "@/lib/credits/schedule";

/**
 * All balance mutations run inside a database transaction that first takes a
 * row lock (SELECT … FOR UPDATE) on the user's balance. Concurrent requests
 * from several tabs or scripts are therefore serialised, and a CHECK
 * constraint in the database guarantees balances never go negative.
 */

type BalanceRow = {
  userId: string;
  weeklyBalance: number;
  bonusBalance: number;
  weeklyAllowance: number;
  totalUsed: number;
  periodStart: Date;
  nextResetAt: Date;
};

export type BalanceView = {
  weekly: number;
  bonus: number;
  available: number;
  weeklyAllowance: number;
  totalUsed: number;
  periodStart: string;
  nextResetAt: string;
};

export function toView(b: BalanceRow): BalanceView {
  return {
    weekly: b.weeklyBalance,
    bonus: b.bonusBalance,
    available: b.weeklyBalance + b.bonusBalance,
    weeklyAllowance: b.weeklyAllowance,
    totalUsed: b.totalUsed,
    periodStart: b.periodStart.toISOString(),
    nextResetAt: b.nextResetAt.toISOString(),
  };
}

async function lockBalance(tx: Tx, userId: string): Promise<BalanceRow> {
  const rows = await tx.$queryRaw<BalanceRow[]>`
    SELECT "userId", "weeklyBalance", "bonusBalance", "weeklyAllowance", "totalUsed", "periodStart", "nextResetAt"
    FROM "credit_balances" WHERE "userId" = ${userId} FOR UPDATE`;
  if (!rows[0]) throw new HttpError(403, "no_balance", "No credit account exists for this user");
  return rows[0];
}

async function writeBalance(tx: Tx, b: BalanceRow) {
  await tx.creditBalance.update({
    where: { userId: b.userId },
    data: {
      weeklyBalance: b.weeklyBalance,
      bonusBalance: b.bonusBalance,
      weeklyAllowance: b.weeklyAllowance,
      totalUsed: b.totalUsed,
      periodStart: b.periodStart,
      nextResetAt: b.nextResetAt,
    },
  });
}

async function record(tx: Tx, b: BalanceRow, type: CreditTxType, amount: number, extra: { reason?: string; adminId?: string | null; usageLogId?: string } = {}) {
  await tx.creditTransaction.create({
    data: {
      userId: b.userId,
      type,
      amount,
      weeklyAfter: b.weeklyBalance,
      bonusAfter: b.bonusBalance,
      reason: extra.reason?.slice(0, 300),
      adminId: extra.adminId ?? null,
      usageLogId: extra.usageLogId,
    },
  });
}

/** If the weekly reset time has passed, refill the weekly bucket (unused weekly credits expire). */
async function applyDueReset(tx: Tx, b: BalanceRow, schedule: ResetSchedule, now = new Date()): Promise<BalanceRow> {
  if (now.getTime() < b.nextResetAt.getTime()) return b;
  const expired = b.weeklyBalance;
  const periodStart = currentPeriodStart(now, schedule);
  const next: BalanceRow = {
    ...b,
    weeklyBalance: b.weeklyAllowance,
    periodStart,
    nextResetAt: nextResetAfter(now, schedule),
  };
  await writeBalance(tx, next);
  await tx.weeklyAllocation.createMany({
    data: [{ userId: b.userId, periodStart, periodEnd: next.nextResetAt, allowance: b.weeklyAllowance, expired }],
    skipDuplicates: true,
  });
  await record(tx, next, "WEEKLY_ALLOCATION", b.weeklyAllowance - expired, {
    reason: `Weekly reset: ${b.weeklyAllowance} allocated, ${expired} unused expired`,
  });
  return next;
}

function withTx<T>(fn: (tx: Tx) => Promise<T>) {
  return prisma.$transaction(fn, { isolationLevel: "ReadCommitted", timeout: 15_000 });
}

/** Create the balance row for a new member (inside the user-creation transaction). */
export async function createBalance(tx: Tx, userId: string, weeklyAllowance: number, initialCredits: number, schedule: ResetSchedule, adminId?: string) {
  const now = new Date();
  const periodStart = currentPeriodStart(now, schedule);
  const nextResetAt = nextResetAfter(now, schedule);
  const b: BalanceRow = { userId, weeklyBalance: weeklyAllowance, bonusBalance: initialCredits, weeklyAllowance, totalUsed: 0, periodStart, nextResetAt };
  await tx.creditBalance.create({ data: b });
  await tx.weeklyAllocation.create({ data: { userId, periodStart, periodEnd: nextResetAt, allowance: weeklyAllowance } });
  if (initialCredits > 0) {
    await record(tx, { ...b, weeklyBalance: 0 }, "INITIAL", initialCredits, { reason: "Initial credit balance", adminId });
  }
  await record(tx, b, "WEEKLY_ALLOCATION", weeklyAllowance, { reason: "First weekly allocation", adminId });
}

export async function getBalance(userId: string): Promise<BalanceView> {
  const settings = await getSettings();
  return withTx(async (tx) => toView(await applyDueReset(tx, await lockBalance(tx, userId), settings.weeklyReset)));
}

export type Hold = { userId: string; reserve: number; fromWeekly: number; fromBonus: number };

/**
 * Atomically reserve credits for an AI request. `plan` receives the available
 * balance and returns the amount to reserve, or null if the user cannot afford it.
 */
export async function reserveCredits<P extends { reserve: number }>(userId: string, plan: (available: number) => P | null): Promise<{ hold: Hold; plan: P; balance: BalanceView }> {
  const settings = await getSettings();
  return withTx(async (tx) => {
    const b = await applyDueReset(tx, await lockBalance(tx, userId), settings.weeklyReset);
    const available = b.weeklyBalance + b.bonusBalance;
    const p = available > 0 ? plan(available) : null;
    if (!p) {
      throw new HttpError(402, "insufficient_credits", available > 0
        ? "You don't have enough credits for this request. Try a shorter message or wait for your weekly reset."
        : "You've run out of credits. Your balance refills at the next weekly reset.", { balance: toView(b) });
    }
    const fromWeekly = Math.min(b.weeklyBalance, p.reserve);
    const fromBonus = p.reserve - fromWeekly;
    if (fromBonus > b.bonusBalance) throw new HttpError(402, "insufficient_credits", "Insufficient credits");
    const next = { ...b, weeklyBalance: b.weeklyBalance - fromWeekly, bonusBalance: b.bonusBalance - fromBonus };
    await writeBalance(tx, next);
    return { hold: { userId, reserve: p.reserve, fromWeekly, fromBonus }, plan: p, balance: toView(next) };
  });
}

/**
 * Settle a hold with the real cost: refund the unused part of the
 * reservation (or charge a small overrun, capped at what is available) and
 * write a USAGE ledger entry.
 */
export async function settleCredits(hold: Hold, actualCost: number, usageLogId: string, reason: string): Promise<{ charged: number; balance: BalanceView }> {
  return withTx(async (tx) => {
    const b = await lockBalance(tx, hold.userId);
    let { weeklyBalance, bonusBalance } = b;
    let charged: number;
    if (actualCost <= hold.reserve) {
      const chargeWeekly = Math.min(actualCost, hold.fromWeekly);
      const chargeBonus = actualCost - chargeWeekly;
      weeklyBalance += hold.fromWeekly - chargeWeekly;
      bonusBalance += hold.fromBonus - chargeBonus;
      charged = actualCost;
    } else {
      let extra = actualCost - hold.reserve;
      const w = Math.min(extra, weeklyBalance);
      weeklyBalance -= w;
      extra -= w;
      const bo = Math.min(extra, bonusBalance);
      bonusBalance -= bo;
      charged = hold.reserve + w + bo;
    }
    const next = { ...b, weeklyBalance, bonusBalance, totalUsed: b.totalUsed + charged };
    await writeBalance(tx, next);
    if (charged > 0) await record(tx, next, "USAGE", -charged, { reason, usageLogId });
    return { charged, balance: toView(next) };
  });
}

// ── Administrator operations ──────────────────────────────────────────────

export type AdminCreditAction =
  | { action: "add"; amount: number; reason?: string }
  | { action: "remove"; amount: number; reason?: string }
  | { action: "set_weekly"; amount: number; reason?: string }
  | { action: "reset_weekly"; reason?: string };

export async function adminAdjustCredits(userId: string, op: AdminCreditAction, adminId: string): Promise<BalanceView> {
  const settings = await getSettings();
  return withTx(async (tx) => {
    let b = await applyDueReset(tx, await lockBalance(tx, userId), settings.weeklyReset);
    switch (op.action) {
      case "add": {
        b = { ...b, bonusBalance: b.bonusBalance + op.amount };
        await writeBalance(tx, b);
        await record(tx, b, "ADMIN_ADD", op.amount, { reason: op.reason || "Credits added by administrator", adminId });
        break;
      }
      case "remove": {
        const fromBonus = Math.min(op.amount, b.bonusBalance);
        const fromWeekly = Math.min(op.amount - fromBonus, b.weeklyBalance);
        const removed = fromBonus + fromWeekly;
        if (removed === 0) throw new HttpError(400, "nothing_to_remove", "The user has no credits to remove");
        b = { ...b, bonusBalance: b.bonusBalance - fromBonus, weeklyBalance: b.weeklyBalance - fromWeekly };
        await writeBalance(tx, b);
        await record(tx, b, "ADMIN_REMOVE", -removed, { reason: op.reason || "Credits removed by administrator", adminId });
        break;
      }
      case "set_weekly": {
        const delta = op.amount - b.weeklyAllowance;
        // Raising the allowance tops up the current week; lowering it caps the current week.
        const weekly = delta >= 0 ? b.weeklyBalance + delta : Math.min(b.weeklyBalance, op.amount);
        const change = weekly - b.weeklyBalance;
        b = { ...b, weeklyAllowance: op.amount, weeklyBalance: weekly };
        await writeBalance(tx, b);
        await record(tx, b, "ALLOWANCE_CHANGE", change, {
          reason: op.reason || `Weekly allowance changed to ${op.amount}`,
          adminId,
        });
        break;
      }
      case "reset_weekly": {
        const change = b.weeklyAllowance - b.weeklyBalance;
        b = { ...b, weeklyBalance: b.weeklyAllowance };
        await writeBalance(tx, b);
        await record(tx, b, "ADMIN_RESET_WEEKLY", change, { reason: op.reason || "Weekly credits reset by administrator", adminId });
        break;
      }
    }
    return toView(b);
  });
}

/** Apply all due weekly resets (used by the cron endpoint / script). */
export async function runDueWeeklyResets(): Promise<number> {
  const settings = await getSettings();
  const due = await prisma.creditBalance.findMany({ where: { nextResetAt: { lte: new Date() } }, select: { userId: true } });
  for (const { userId } of due) {
    await withTx(async (tx) => applyDueReset(tx, await lockBalance(tx, userId), settings.weeklyReset));
  }
  return due.length;
}

/** After the reset schedule changes, move every pending reset to the new boundary. */
export async function rescheduleAllResets(schedule: ResetSchedule) {
  const next = nextResetAfter(new Date(), schedule);
  await prisma.creditBalance.updateMany({ data: { nextResetAt: next } });
}
