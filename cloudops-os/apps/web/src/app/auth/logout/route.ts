import { NextResponse, type NextRequest } from "next/server";
import { authProvider, cognito, devBypass, REFRESH_COOKIE, SESSION_COOKIE } from "@/lib/auth-config";

export async function POST(req: NextRequest) {
  const c = cognito();
  const target = devBypass() || authProvider() === "github" || !c.domain
    ? new URL("/login?signedout=1", req.url)
    : new URL(`${c.domain}/logout?client_id=${encodeURIComponent(c.clientId)}&logout_uri=${encodeURIComponent(c.origin + "/")}`);
  const res = NextResponse.redirect(target, { status: 303 });
  // Ends the email/passkey session on the server too, so the cookie can't be reused.
  try {
    const { getAuth, audit } = await import("@/lib/auth");
    const auth = await getAuth();
    const s = await auth.api.getSession({ headers: req.headers });
    const out = await auth.api.signOut({ headers: req.headers, asResponse: true });
    for (const c of out.headers.getSetCookie()) res.headers.append("set-cookie", c);
    if (s) await audit("sign_out", { userId: s.user.id, ip: req.headers.get("x-forwarded-for"), userAgent: req.headers.get("user-agent") });
  } catch { /* no email session */ }
  res.cookies.delete(SESSION_COOKIE);
  res.cookies.delete({ name: REFRESH_COOKIE, path: "/auth" });
  return res;
}
