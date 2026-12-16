import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookie, revokeSession, SESSION_COOKIE } from "@/lib/auth/session";
import { assertSameOrigin, handler } from "@/lib/security/request";

export const POST = handler(async (req: NextRequest) => {
  assertSameOrigin(req);
  await revokeSession(req.cookies.get(SESSION_COOKIE)?.value);
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
});
