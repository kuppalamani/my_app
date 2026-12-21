import { NextResponse, type NextRequest } from "next/server";
import { authProvider, cognito, devBypass, REFRESH_COOKIE, SESSION_COOKIE } from "@/lib/auth-config";

export async function POST(req: NextRequest) {
  const c = cognito();
  const target = devBypass() || authProvider() === "github" || !c.domain
    ? new URL("/", req.url)
    : new URL(`${c.domain}/logout?client_id=${encodeURIComponent(c.clientId)}&logout_uri=${encodeURIComponent(c.origin + "/")}`);
  const res = NextResponse.redirect(target, { status: 303 });
  res.cookies.delete(SESSION_COOKIE);
  res.cookies.delete({ name: REFRESH_COOKIE, path: "/auth" });
  return res;
}
