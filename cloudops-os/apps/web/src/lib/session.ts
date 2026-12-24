import "server-only";
import { devBypass, ownerDataId, SESSION_COOKIE } from "./auth-config";
import { cookieValue, githubLoginEnabled, verifySession, type Session } from "./session-edge";

export { githubLoginEnabled, issueSession, verifySession, type Session } from "./session-edge";

/**
 * The one session check for pages, API routes and middleware (Node.js runtime). Order: local
 * dev bypass, then an email/passkey session (Better Auth, checked against the database, so a
 * revoked device is out at once), then the GitHub session cookie while that fallback is on.
 */
export async function currentSession(h: Headers): Promise<Session | null> {
  if (devBypass()) return { sub: ownerDataId(), email: "owner@localhost", isOwner: true, dev: true, via: "dev" };
  const { getAuth, hasSecondFactor } = await import("./auth");
  try {
    const auth = await getAuth();
    const s = await auth.api.getSession({ headers: h });
    if (s) {
      const u = s.user as typeof s.user & { role?: string; twoFactorEnabled?: boolean | null };
      if (u.role === "owner" && u.emailVerified) {
        return {
          sub: ownerDataId(), email: u.email, name: u.name, isOwner: true, via: "email", userId: u.id,
          needsSecondFactor: !(await hasSecondFactor(u.id, u.twoFactorEnabled)),
        };
      }
      return { sub: u.id, email: u.email, name: u.name, isOwner: false, via: "email", userId: u.id };
    }
  } catch (e) {
    console.error("email session check failed", e);
  }
  if (!githubLoginEnabled()) return null;
  const legacy = await verifySession(cookieValue(h, SESSION_COOKIE));
  return legacy ? { ...legacy, via: "github" } : null;
}

