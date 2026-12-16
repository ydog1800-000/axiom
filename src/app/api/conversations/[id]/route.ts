import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth/session";
import { assertSameOrigin, handler, HttpError, parseJson } from "@/lib/security/request";

type Ctx = { params: Promise<{ id: string }> };

async function owned(userId: string, id: string) {
  const c = await prisma.conversation.findFirst({ where: { id, userId } });
  if (!c) throw new HttpError(404, "not_found", "Conversation not found");
  return c;
}

export const GET = handler(async (req: NextRequest, { params }: Ctx) => {
  const p = await requireSession(req);
  const { id } = await params;
  const c = await owned(p.userId, id);
  const messages = await prisma.message.findMany({
    where: { conversationId: c.id },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, role: true, content: true, provider: true, model: true, creditCost: true, createdAt: true,
      attachments: { select: { id: true, originalName: true, width: true, height: true } },
    },
  });
  return NextResponse.json({ conversation: { id: c.id, title: c.title, provider: c.provider }, messages });
});

export const PATCH = handler(async (req: NextRequest, { params }: Ctx) => {
  assertSameOrigin(req);
  const p = await requireSession(req);
  const { id } = await params;
  await owned(p.userId, id);
  const { title } = await parseJson(req, z.object({ title: z.string().trim().min(1).max(120) }));
  const c = await prisma.conversation.update({ where: { id }, data: { title } });
  return NextResponse.json({ conversation: { id: c.id, title: c.title } });
});

export const DELETE = handler(async (req: NextRequest, { params }: Ctx) => {
  assertSameOrigin(req);
  const p = await requireSession(req);
  const { id } = await params;
  await owned(p.userId, id);
  await prisma.conversation.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
