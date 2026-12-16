import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { createMember, listMembers } from "@/lib/admin/service";
import { assertSameOrigin, handler, parseJson } from "@/lib/security/request";
import { z } from "zod";

export const GET = handler(async (req: NextRequest) => {
  await requireAdmin(req);
  return NextResponse.json(await listMembers(Object.fromEntries(req.nextUrl.searchParams)));
});

export const POST = handler(async (req: NextRequest) => {
  assertSameOrigin(req);
  const admin = await requireAdmin(req);
  const body = await parseJson(req, z.record(z.string(), z.unknown()));
  const result = await createMember(body, admin.adminId!);
  return NextResponse.json(result, { status: 201 });
});
