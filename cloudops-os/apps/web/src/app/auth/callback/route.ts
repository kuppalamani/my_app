import { NextResponse, type NextRequest } from "next/server";
import { authProvider, cognito, github, PKCE_COOKIE, REFRESH_COOKIE, SESSION_COOKIE } from "@/lib/auth-config";
import { issueSession, verifySession } from "@/lib/session";

/** Exchanges the authorization code server-side. Tokens live only in httpOnly cookies. */
export async function GET(req: NextRequest) {
  const c = cognito();
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  let pkce: { verifier: string; state: string; next: string } | null = null;
  try { pkce = JSON.parse(req.cookies.get(PKCE_COOKIE)?.value ?? "null"); } catch { /* treated as missing */ }
  if (!code || !pkce || pkce.state !== state) return NextResponse.redirect(new URL("/?login=expired", req.url));
  if (authProvider() === "github") {
    const { githubLoginEnabled } = await import("@/lib/session");
    if (!githubLoginEnabled()) return NextResponse.redirect(new URL("/login?github=off", req.url));
    return githubCallback(req, code, pkce.next);
  }

  const tokenRes = await fetch(`${c.domain}/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: c.clientId, code, redirect_uri: `${c.origin}/auth/callback`, code_verifier: pkce.verifier }),
  });
  if (!tokenRes.ok) return NextResponse.redirect(new URL("/?login=failed", req.url));
  const tokens = (await tokenRes.json()) as { id_token: string; refresh_token?: string; expires_in: number };

  const session = await verifySession(tokens.id_token);
  if (!session) return NextResponse.redirect(new URL("/?login=failed", req.url));
  if (!session.isOwner) return NextResponse.redirect(new URL("/?denied=1", req.url));

  const res = NextResponse.redirect(new URL(pkce.next, req.url));
  const base = { httpOnly: true, secure: true, sameSite: "strict" as const, path: "/" };
  res.cookies.set(SESSION_COOKIE, tokens.id_token, { ...base, maxAge: tokens.expires_in });
  if (tokens.refresh_token) res.cookies.set(REFRESH_COOKIE, tokens.refresh_token, { ...base, path: "/auth", maxAge: 60 * 60 * 24 * 7 });
  res.cookies.delete(PKCE_COOKIE);
  return res;
}

/**
 * GitHub: exchange the code server-side, read the numeric user id, and admit only OWNER_GITHUB_ID.
 * The GitHub access token is used once here and discarded; the browser gets only our session cookie.
 */
async function githubCallback(req: NextRequest, code: string, next: string) {
  const g = github();
  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST", headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ client_id: g.clientId, client_secret: g.clientSecret, code, redirect_uri: `${g.origin}/auth/callback` }),
  });
  const tok = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
  if (!tok.access_token) return NextResponse.redirect(new URL("/?login=failed", req.url));
  const userRes = await fetch("https://api.github.com/user", { headers: { authorization: `Bearer ${tok.access_token}`, accept: "application/vnd.github+json", "user-agent": "cloudops-os" } });
  const user = (await userRes.json().catch(() => ({}))) as { id?: number; login?: string };
  if (!user.id || String(user.id) !== g.ownerGithubId) return NextResponse.redirect(new URL("/?denied=1", req.url));
  const { token, maxAge } = await issueSession(user.login ?? "owner");
  try {
    const { audit } = await import("@/lib/auth");
    await audit("sign_in_github", { ip: req.headers.get("x-forwarded-for"), userAgent: req.headers.get("user-agent"), detail: { login: user.login } });
  } catch { /* the activity log is best-effort */ }
  const res = NextResponse.redirect(new URL(next, req.url));
  res.cookies.set(SESSION_COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge });
  res.cookies.delete({ name: PKCE_COOKIE, path: "/auth" });
  return res;
}
