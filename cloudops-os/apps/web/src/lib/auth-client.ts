"use client";

import { createAuthClient } from "better-auth/react";
import { twoFactorClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";

/** Browser side of sign-in. Talks only to this site's /api/auth; tokens stay in httpOnly cookies. */
export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [twoFactorClient(), passkeyClient()],
});

/** Better Auth error codes, in words a person can act on. */
export function authMessage(err: { code?: string; message?: string; status?: number } | null | undefined): string {
  if (!err) return "Something went wrong. Try again.";
  if (err.status === 429) return "Too many attempts. Wait a minute and try again.";
  switch (err.code) {
    case "INVALID_EMAIL_OR_PASSWORD": return "That email and password don't match.";
    case "EMAIL_NOT_VERIFIED": return "Confirm your email first. We've sent a new link.";
    case "INVALID_TWO_FACTOR_CODE":
    case "INVALID_CODE": return "That code didn't work. Check the time on your phone and try the newest code.";
    case "INVALID_BACKUP_CODE": return "That backup code didn't work.";
    case "PASSWORD_TOO_SHORT": return "Use at least 12 characters.";
    case "INVALID_TOKEN": return "That link has expired. Ask for a new one.";
    default: return err.message || "Something went wrong. Try again.";
  }
}
