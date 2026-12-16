import { NextResponse, type NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { assertSameOrigin, handler } from "@/lib/security/request";
import { deleteImage, loadImage } from "@/lib/uploads/service";

type Ctx = { params: Promise<{ id: string }> };

/** Serve an image to its owner only. */
export const GET = handler(async (req: NextRequest, { params }: Ctx) => {
  const p = await requireSession(req);
  const { id } = await params;
  const { row, data } = await loadImage(p.userId, id);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": row.mimeType,
      "Content-Length": String(data.length),
      "Content-Disposition": `inline; filename="${row.id}"`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
});

/** Remove an image that has not been sent yet. */
export const DELETE = handler(async (req: NextRequest, { params }: Ctx) => {
  assertSameOrigin(req);
  const p = await requireSession(req);
  const { id } = await params;
  await deleteImage(p.userId, id);
  return NextResponse.json({ ok: true });
});
