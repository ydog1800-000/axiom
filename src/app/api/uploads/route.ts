import { NextResponse, type NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { rateLimit } from "@/lib/security/rate-limit";
import { assertSameOrigin, handler, HttpError } from "@/lib/security/request";
import { storeImage } from "@/lib/uploads/service";

export const runtime = "nodejs";

export const POST = handler(async (req: NextRequest) => {
  assertSameOrigin(req);
  const p = await requireSession(req);
  const rl = await rateLimit(`upload:${p.userId}`, 60, 10 * 60);
  if (!rl.ok) throw new HttpError(429, "rate_limited", "Too many uploads. Please wait a moment.", { retryAfterSec: rl.retryAfterSec });

  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > env.maxUploadBytes + 64 * 1024) throw new HttpError(413, "file_too_large", `Images must be smaller than ${Math.round(env.maxUploadBytes / 1024 / 1024)} MB`);
  const type = req.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data")) throw new HttpError(400, "bad_request", "Expected multipart/form-data");

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "missing_file", "No file was uploaded");
  const stored = await storeImage(p.userId, file);
  return NextResponse.json({ file: { ...stored, url: `/api/uploads/${stored.id}` } }, { status: 201 });
});
