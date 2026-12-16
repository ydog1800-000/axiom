import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth/session";
import { assertSameOrigin, handler, HttpError } from "@/lib/security/request";

export const DELETE = handler(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const p = await requireSession(req);
  const { id } = await params;
  const { count } = await prisma.memory.deleteMany({ where: { id, userId: p.userId } });
  if (!count) throw new HttpError(404, "not_found", "Memory not found");
  return NextResponse.json({ ok: true });
});
