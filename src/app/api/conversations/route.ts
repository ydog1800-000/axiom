import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth/session";
import { handler } from "@/lib/security/request";

export const GET = handler(async (req: NextRequest) => {
  const p = await requireSession(req);
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 100);
  const conversations = await prisma.conversation.findMany({
    where: { userId: p.userId, ...(q ? { title: { contains: q, mode: "insensitive" } } : {}) },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: { id: true, title: true, provider: true, updatedAt: true },
  });
  return NextResponse.json({ conversations });
});
