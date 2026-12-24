/** Edge-safe session pieces: the GitHub session JWT and helpers. No database access here. */
import { createRemoteJWKSet, jwtVerify, SignJWT, type JWTPayload } from "jose";
import { authProvider, cognito, devBypass, github, ownerDataId } from "./auth-config";

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

export interface Session {
  /** The data id records are stored under (the owner's is stable: github-<id>). */
  sub: string;
  email?: string;
  name?: string;
  login?: string;
  isOwner: boolean;
  dev?: boolean;
  /** How this session was started. */
  via?: "github" | "email" | "dev";
  /** Better Auth user id, for email sessions. */
  userId?: string;
  /** Owner signed in with a password only and has no authenticator app or passkey yet. */
  needsSecondFactor?: boolean;
}

/** GitHub sign-in stays available as a fallback until GITHUB_LOGIN=off is set. */
export const githubLoginEnabled = () => (process.env.GITHUB_LOGIN ?? "on").toLowerCase() !== "off";

export const cookieValue = (h: Headers, name: string) => {
  for (const part of (h.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
};

const SESSION_HOURS = 12;
const key = () => {
  const s = github().secret;
  if (s.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters.");
  return new TextEncoder().encode(s);
};

/** Signs our own session after GitHub confirmed the owner. GitHub's token is never kept. */
export async function issueSession(login: string): Promise<{ token: string; maxAge: number }> {
  const token = await new SignJWT({ login, owner: true })
    .setProtectedHeader({ alg: "HS256" }).setSubject(ownerDataId()).setIssuedAt()
    .setIssuer("cloudops-os").setAudience("cloudops-os").setExpirationTime(`${SESSION_HOURS}h`).sign(key());
  return { token, maxAge: SESSION_HOURS * 3600 };
}

/** Verifies the session cookie (signature, issuer, audience, expiry, owner). Edge-safe. */
export async function verifySession(token: string | undefined): Promise<Session | null> {
  if (devBypass()) return { sub: ownerDataId(), email: "owner@localhost", isOwner: true, dev: true };
  if (!token) return null;
  if (authProvider() === "github") {
    try {
      const { payload } = await jwtVerify(token, key(), { issuer: "cloudops-os", audience: "cloudops-os", algorithms: ["HS256"] });
      const p = payload as JWTPayload & { login?: string; owner?: boolean };
      if (!p.sub || p.owner !== true || p.sub !== ownerDataId()) return null;
      return { sub: p.sub, login: p.login, isOwner: true };
    } catch {
      return null;
    }
  }
  const c = cognito();
  if (!c.poolId || !c.clientId) return null;
  jwks ??= createRemoteJWKSet(new URL(`${c.issuer}/.well-known/jwks.json`));
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: c.issuer, audience: c.clientId });
    const p = payload as JWTPayload & { token_use?: string; email?: string; "cognito:groups"?: string[] };
    if (p.token_use !== "id" || !p.sub) return null;
    return { sub: p.sub, email: p.email, isOwner: (p["cognito:groups"] ?? []).includes("owner") };
  } catch {
    return null;
  }
}
