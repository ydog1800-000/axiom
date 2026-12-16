import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/session";
import { adminAdjustCredits } from "@/lib/credits/ledger";
import { getMemberDetail } from "@/lib/admin/service";
import { assertSameOrigin, handler, HttpError, parseJson } from "@/lib/security/request";

const amount = z.coerce.number().int().min(1).max(1_000_000);
const reason = z.string().trim().max(300).optional();
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), amount, reason }),
  z.object({ action: z.literal("remove"), amount, reason }),
  z.object({ action: z.literal("set_weekly"), amount: z.coerce.number().int().min(0).max(1_000_000), reason }),
  z.object({ action: z.literal("reset_weekly"), reason }),
]);

export const POST = handler(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const admin = await requireAdmin(req);
  const { id } = await params;
  const user = await prisma.user.findFirst({ where: { id, kind: "MEMBER" }, select: { id: true } });
  if (!user) throw new HttpError(404, "not_found", "User not found");
  const op = await parseJson(req, body);
  await adminAdjustCredits(id, op, admin.adminId!);
  await prisma.auditLog.create({ data: { adminId: admin.adminId, targetUserId: id, action: `credits_${op.action}`, details: { amount: "amount" in op ? op.amount : null, reason: op.reason ?? null } } });
  return NextResponse.json(await getMemberDetail(id));
});
