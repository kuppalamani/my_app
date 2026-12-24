import { NextResponse, type NextRequest } from "next/server";
import { authProvider, cognito, devBypass, github, PKCE_COOKIE, sanitizeNext } from "@/lib/auth-config";

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  Buffer.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf)).toString("base64url");

/** Starts sign-in: GitHub OAuth (Vercel deployment) or Cognito managed login with PKCE (AWS deployment). */
export async function GET(req: NextRequest) {
  const next = sanitizeNext(req.nextUrl.searchParams.get("next"));
  if (devBypass()) return NextResponse.redirect(new URL(next, req.url));
  if (authProvider() === "github") {
    const { githubLoginEnabled } = await import("@/lib/session");
    if (!githubLoginEnabled()) return NextResponse.redirect(new URL("/login?github=off", req.url));
    const g = github();
    if (!g.clientId || !g.ownerGithubId || g.secret.length < 32)
      return NextResponse.json({ error: "GitHub sign-in is not configured. Set GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, OWNER_GITHUB_ID and AUTH_SECRET." }, { status: 500 });
    const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
    const url = new URL("https://github.com/login/oauth/authorize");
    url.search = new URLSearchParams({ client_id: g.clientId, redirect_uri: `${g.origin}/auth/callback`, state, scope: "read:user", allow_signup: "false" }).toString();
    const res = NextResponse.redirect(url);
    res.cookies.set(PKCE_COOKIE, JSON.stringify({ verifier: "", state, next }), { httpOnly: true, secure: true, sameSite: "lax", path: "/auth", maxAge: 600 });
    return res;
  }
  const c = cognito();
  if (!c.domain || !c.clientId)
    return NextResponse.json({ error: "Cognito is not configured. Set COGNITO_DOMAIN and COGNITO_CLIENT_ID." }, { status: 500 });

  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));

  const url = new URL(`${c.domain}/oauth2/authorize`);
  url.search = new URLSearchParams({
    response_type: "code", client_id: c.clientId, redirect_uri: `${c.origin}/auth/callback`,
    scope: "openid email profile", state, code_challenge: challenge, code_challenge_method: "S256",
  }).toString();

  const res = NextResponse.redirect(url);
  res.cookies.set(PKCE_COOKIE, JSON.stringify({ verifier, state, next }), {
    httpOnly: true, secure: true, sameSite: "lax", path: "/auth", maxAge: 600,
  });
  return res;
}

