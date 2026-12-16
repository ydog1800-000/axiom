import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { hmacLookup } from "@/lib/security/hash";

export class HttpError extends Error {
  constructor(public status: number, public code: string, message?: string, public extra?: Record<string, unknown>) {
    super(message ?? code);
  }
}

export function jsonError(status: number, code: string, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: { code, message, ...extra } }, { status });
}

/** Wrap a route handler: converts HttpError / ZodError into JSON responses and hides internals. */
export function handler<C>(fn: (req: NextRequest, ctx: C) => Promise<Response>) {
  return async (req: NextRequest, ctx: C): Promise<Response> => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof HttpError) {
        const res = jsonError(err.status, err.code, err.message, err.extra);
        if (err.status === 429 && err.extra?.retryAfterSec) res.headers.set("Retry-After", String(err.extra.retryAfterSec));
        return res;
      }
      if (err instanceof z.ZodError) {
        return jsonError(400, "invalid_input", "Invalid input", {
          issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        });
      }
      console.error("[api] unhandled error", err);
      return jsonError(500, "internal_error", "Something went wrong");
    }
  };
}

/**
 * CSRF defence for state-changing requests: session cookies are SameSite=Strict,
 * and in addition the Origin (or Referer) header must match the app origin.
 */
export function assertSameOrigin(req: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin") ?? refererOrigin(req.headers.get("referer"));
  const allowed = new Set([env.appOrigin, req.nextUrl.origin]);
  if (!origin || !allowed.has(origin)) throw new HttpError(403, "bad_origin", "Cross-origin request rejected");
}

function refererOrigin(ref: string | null) {
  if (!ref) return null;
  try { return new URL(ref).origin; } catch { return null; }
}

export async function parseJson<T extends z.ZodTypeAny>(req: NextRequest, schema: T, maxBytes = 64 * 1024): Promise<z.infer<T>> {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > maxBytes) throw new HttpError(413, "payload_too_large", "Request body too large");
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "payload_too_large", "Request body too large");
  let data: unknown;
  try { data = text ? JSON.parse(text) : {}; } catch { throw new HttpError(400, "invalid_json", "Malformed JSON"); }
  return schema.parse(data);
}

export function clientIp(req: NextRequest): string {
  // Behind a trusted proxy (Vercel, nginx) the first X-Forwarded-For entry is the client.
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

/** IPs are stored only as keyed hashes. */
export function ipHash(req: NextRequest): string {
  return hmacLookup(`ip:${clientIp(req)}`, env.authSecret).slice(0, 32);
}
