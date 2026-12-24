import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import { CODE_HEADER, pagePolicy } from "@/lib/script-policy";

/**
 * Sends each page with its script policy: Next reads the one-time code from the
 * request's policy header and puts it on every script it writes.
 *
 * Also a quick gate for /app: no session cookie, straight to /sign-in. The pages
 * still check the session itself on the server; this only saves a render.
 */
export function proxy(request: NextRequest) {
  if (/^\/app(\/|$)/.test(request.nextUrl.pathname) && !getSessionCookie(request)) return NextResponse.redirect(new URL("/sign-in", request.url));
  const code = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = pagePolicy(code);
  const headers = new Headers(request.headers);
  headers.set(CODE_HEADER, code);
  headers.set("content-security-policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("content-security-policy", policy);
  return response;
}

export const config = { matcher: ["/((?!api/|_next/).*)"] };
