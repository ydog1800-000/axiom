import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth/session";
import { saveMemories } from "@/lib/memory/service";
import { assertSameOrigin, handler, parseJson } from "@/lib/security/request";

const select = { id: true, category: true, content: true, importance: true, source: true, createdAt: true, updatedAt: true } as const;

export const GET = handler(async (req: NextRequest) => {
  const p = await requireSession(req);
  const memories = await prisma.memory.findMany({ where: { userId: p.userId }, orderBy: [{ category: "asc" }, { updatedAt: "desc" }], select });
  return NextResponse.json({ memories });
});

/** Manually add a memory ("Remember this"). */
export const POST = handler(async (req: NextRequest) => {
  assertSameOrigin(req);
  const p = await requireSession(req);
  const body = await parseJson(
    req,
    z.object({
      content: z.string().trim().min(3).max(300),
      category: z.enum(["IDENTITY", "PREFERENCE", "PROJECT", "FACT", "GOAL"]).default("FACT"),
    }),
  );
  await saveMemories(p.userId, [{ category: body.category, content: body.content, importance: 4 }], "MANUAL");
  const memories = await prisma.memory.findMany({ where: { userId: p.userId }, orderBy: [{ category: "asc" }, { updatedAt: "desc" }], select });
  return NextResponse.json({ memories });
});

/** Forget everything. */
export const DELETE = handler(async (req: NextRequest) => {
  assertSameOrigin(req);
  const p = await requireSession(req);
  const { count } = await prisma.memory.deleteMany({ where: { userId: p.userId } });
  return NextResponse.json({ deleted: count });
});
