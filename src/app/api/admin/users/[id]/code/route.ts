import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { accessCodeAction, getMemberDetail } from "@/lib/admin/service";
import { assertSameOrigin, handler, parseJson } from "@/lib/security/request";

export const POST = handler(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const admin = await requireAdmin(req);
  const { id } = await params;
  const { action } = await parseJson(req, z.object({ action: z.enum(["disable", "reactivate", "revoke", "regenerate"]) }));
  const result = await accessCodeAction(id, action, admin.adminId!);
  return NextResponse.json({ ...(await getMemberDetail(id)), newAccessCode: result.accessCode ?? null });
});
