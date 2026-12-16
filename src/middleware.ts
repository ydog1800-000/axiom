import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-axs" : "axs";

/**
 * 1. Adds a strict, nonce-based Content-Security-Policy to every page.
 * 2. Cheap pre-check for private areas: without a session cookie the visitor
 *    is sent to the PIN screen. Real authorisation (session lookup, role,
 *    code status) happens on the server in layouts and route handlers.
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = Boolean(req.cookies.get(SESSION_COOKIE)?.value);

  if ((pathname.startsWith("/workspace/chat") || pathname.startsWith("/workspace/admin")) && !hasSession) {
    return NextResponse.redirect(new URL("/workspace", req.url));
  }
  if (pathname.startsWith("/api/")) {
    if (pathname.startsWith("/api/admin/") && !hasSession) {
      return NextResponse.json({ error: { code: "unauthenticated", message: "Please sign in again" } }, { status: 401 });
    }
    return NextResponse.next();
  }

  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV !== "production";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = {
  matcher: [{ source: "/((?!_next/static|_next/image|favicon.ico|icon.svg).*)" }],
};
