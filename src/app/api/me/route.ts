import { NextResponse, type NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { getBalance } from "@/lib/credits/ledger";
import { handler } from "@/lib/security/request";

export const GET = handler(async (req: NextRequest) => {
  const p = await requireSession(req);
  const balance = p.isAdmin ? null : await getBalance(p.userId);
  return NextResponse.json({
    user: { firstName: p.firstName, lastName: p.lastName, isAdmin: p.isAdmin },
    balance,
    unlimited: p.isAdmin,
  });
});
