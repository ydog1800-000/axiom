import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { deleteMember, getMemberDetail, updateMember } from "@/lib/admin/service";
import { assertSameOrigin, handler, parseJson } from "@/lib/security/request";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (req: NextRequest, { params }: Ctx) => {
  await requireAdmin(req);
  return NextResponse.json(await getMemberDetail((await params).id));
});

export const PATCH = handler(async (req: NextRequest, { params }: Ctx) => {
  assertSameOrigin(req);
  const admin = await requireAdmin(req);
  const { id } = await params;
  await updateMember(id, await parseJson(req, z.record(z.string(), z.unknown())), admin.adminId!);
  return NextResponse.json(await getMemberDetail(id));
});

export const DELETE = handler(async (req: NextRequest, { params }: Ctx) => {
  assertSameOrigin(req);
  const admin = await requireAdmin(req);
  await deleteMember((await params).id, admin.adminId!);
  return NextResponse.json({ ok: true });
});
