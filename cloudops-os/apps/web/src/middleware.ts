import { NextResponse, type NextRequest } from "next/server";
import { verifySession } from "@/lib/session";
import { SESSION_COOKIE } from "@/lib/auth-config";

/**
 * First line of defence for /app and the BFF. The API independently re-verifies the JWT
 * and the owner group, so bypassing this middleware still yields 401/403 from the API.
 */
export async function middleware(req: NextRequest) {
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  const isApi = req.nextUrl.pathname.startsWith("/api/");
  if (session?.isOwner) {
    const res = NextResponse.next();
    res.headers.set("cache-control", "private, no-store");
    return res;
  }
  if (isApi) {
    return NextResponse.json({ error: { code: session ? "forbidden" : "unauthenticated", message: "Sign in as the owner to continue." } }, { status: session ? 403 : 401 });
  }
  if (session && !session.isOwner) return NextResponse.redirect(new URL("/?denied=1", req.url));
  const login = new URL("/auth/login", req.url);
  login.searchParams.set("next", req.nextUrl.pathname);
  return NextResponse.redirect(login);
}

export const config = { matcher: ["/app/:path*", "/api/v1/:path*", "/api/files/:path*"] };
