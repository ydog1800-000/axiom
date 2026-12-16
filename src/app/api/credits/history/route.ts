import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth/session";
import { getBalance } from "@/lib/credits/ledger";
import { handler } from "@/lib/security/request";

export const GET = handler(async (req: NextRequest) => {
  const p = await requireSession(req);
  if (p.isAdmin) return NextResponse.json({ unlimited: true, balance: null, transactions: [] });
  const [balance, transactions] = await Promise.all([
    getBalance(p.userId),
    prisma.creditTransaction.findMany({
      where: { userId: p.userId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, type: true, amount: true, reason: true, createdAt: true },
    }),
  ]);
  return NextResponse.json({ unlimited: false, balance, transactions });
});
