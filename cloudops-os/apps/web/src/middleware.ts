import { NextResponse, type NextRequest } from "next/server";
import { devBypass, SESSION_COOKIE } from "@/lib/auth-config";
import { githubLoginEnabled, verifySession } from "@/lib/session-edge";

/** Better Auth's session cookie, with and without the secure-cookie prefix. */
const EMAIL_COOKIES = ["__Secure-better-auth.session_token", "better-auth.session_token"];

/**
 * First line of defence for /app and the private API, on the Edge runtime (no database).
 * It lets a request through when it carries a GitHub session that verifies, or an email
 * session cookie; every page and API route then checks the session fully against the database
 * (revoked devices, owner role, second factor). Bypassing this still yields 401/403 below.
 */
export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const isApi = path.startsWith("/api/");
  const forward = () => {
    const headers = new Headers(req.headers);
    headers.set("x-pathname", path);
    const res = NextResponse.next({ request: { headers } });
    res.headers.set("cache-control", "private, no-store");
    return res;
  };
  if (devBypass()) return forward();
  if (EMAIL_COOKIES.some((c) => req.cookies.get(c)?.value)) return forward();
  if (githubLoginEnabled()) {
    const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
    if (session?.isOwner) return forward();
  }
  if (isApi) return NextResponse.json({ error: { code: "unauthenticated", message: "Sign in as the owner to continue." } }, { status: 401 });
  const login = new URL("/login", req.url);
  login.searchParams.set("next", path);
  return NextResponse.redirect(login);
}

export const config = { matcher: ["/app/:path*", "/api/v1/:path*", "/api/files/:path*"] };
