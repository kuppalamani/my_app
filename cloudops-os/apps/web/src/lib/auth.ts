import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { getMigrations } from "better-auth/db/migration";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { passkey } from "@better-auth/passkey";
import { appOrigin, github } from "./auth-config";
import { getDb } from "./backend";
import { sendEmail } from "./email";

/**
 * Email and password sign-in, two-factor codes, passkeys and device sessions (Better Auth),
 * with users stored in the same Postgres database as everything else.
 *
 * Public sign-up is closed in Phase 1: the only way to create an account is the owner setup on
 * /app/account, which needs an existing owner session and a server-side token. Learner and
 * customer accounts open in later phases.
 */
const SETUP_HEADER = "x-cos-owner-setup";
export const setupToken = () => createHmac("sha256", github().secret || "dev-secret").update("owner-setup:v1").digest("hex");
const sameToken = (a: string | null) => {
  const b = setupToken();
  return !!a && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
};

export const AUDIT_SQL = `CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  user_id text,
  action text NOT NULL,
  ip text,
  user_agent text,
  detail jsonb
)`;

export async function audit(action: string, entry: { userId?: string; ip?: string | null; userAgent?: string | null; detail?: unknown } = {}) {
  try {
    const db = await getDb();
    await db.query("INSERT INTO audit_log (user_id, action, ip, user_agent, detail) VALUES ($1, $2, $3, $4, $5)",
      [entry.userId ?? null, action, entry.ip ?? null, entry.userAgent?.slice(0, 300) ?? null, entry.detail ? JSON.stringify(entry.detail) : null]);
  } catch (e) {
    console.error("audit log write failed", e);
  }
}

/** Production uses the main address; a Vercel preview deployment signs in on its own address. */
const authOrigin = () => (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : appOrigin());

function options(database: BetterAuthOptions["database"]): BetterAuthOptions {
  const origin = authOrigin();
  const host = new URL(origin).hostname;
  return {
    appName: "CloudOps OS",
    baseURL: origin,
    basePath: "/api/auth",
    secret: github().secret || "dev-secret-only-used-locally-0000000",
    database,
    trustedOrigins: [origin],
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 30,
      sendResetPassword: async ({ user, url }) => {
        await sendEmail({
          to: user.email,
          subject: "Reset your CloudOps OS password",
          text: `Someone asked to reset the password for ${user.email}.\n\nOpen this link within 30 minutes to choose a new one:\n${url}\n\nIf this wasn't you, ignore this email; your password stays the same.`,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user, url }) => {
        await sendEmail({
          to: user.email,
          subject: "Confirm your email for CloudOps OS",
          text: `Confirm ${user.email} for CloudOps OS by opening this link within 24 hours:\n${url}\n\nIf you didn't ask for this, ignore this email.`,
        });
      },
    },
    user: {
      additionalFields: {
        role: { type: "string", required: false, input: false, defaultValue: "learner" },
        designation: { type: "string", required: false },
        bio: { type: "string", required: false },
        phone: { type: "string", required: false },
        socialLinks: { type: "string", required: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      freshAge: 60 * 15,
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/two-factor/verify-totp": { window: 60, max: 5 },
        "/two-factor/verify-backup-code": { window: 60, max: 5 },
        "/request-password-reset": { window: 300, max: 3 },
      },
    },
    advanced: {
      useSecureCookies: origin.startsWith("https://"),
      ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-up/email" && !sameToken(ctx.headers?.get(SETUP_HEADER) ?? null))
          throw new APIError("FORBIDDEN", { message: "Sign-up is closed. Accounts for learners and customers open in a later phase." });
      }),
    },
    databaseHooks: {
      session: {
        create: {
          after: async (s) => { await audit("sign_in", { userId: s.userId, ip: s.ipAddress, userAgent: s.userAgent }); },
        },
      },
    },
    plugins: [
      twoFactor({ issuer: "CloudOps OS", backupCodeOptions: { amount: 10 } }),
      passkey({ rpID: host, rpName: "CloudOps OS", origin }),
      nextCookies(),
    ],
  };
}

async function build() {
  const db = await getDb();
  const database = (db.pglite
    ? { dialect: new (await import("kysely-pglite-dialect")).PGliteDialect(db.pglite as never), type: "postgres" }
    : db.pool) as BetterAuthOptions["database"];
  const opts = options(database);
  // Creates or extends the sign-in tables. Only adds tables and columns, never drops them.
  const { runMigrations } = await getMigrations(opts);
  await runMigrations();
  await db.query(AUDIT_SQL);
  return betterAuth(opts);
}

type Auth = Awaited<ReturnType<typeof build>>;
let instance: Promise<Auth> | undefined;
export function getAuth(): Promise<Auth> {
  instance ??= build();
  instance.catch(() => { instance = undefined; });
  return instance;
}

/** Headers that let the owner-setup route create the single owner account. */
export function setupHeaders(from: Headers): Headers {
  const h = new Headers(from);
  h.set(SETUP_HEADER, setupToken());
  return h;
}

/** True when the user has a second factor: an authenticator app or at least one passkey. */
export async function hasSecondFactor(userId: string, twoFactorEnabled?: boolean | null): Promise<boolean> {
  if (twoFactorEnabled) return true;
  await getAuth();
  const db = await getDb();
  const r = await db.query<{ n: string }>(`SELECT count(*)::text AS n FROM passkey WHERE "userId" = $1`, [userId]);
  return Number(r.rows[0]?.n ?? 0) > 0;
}

/** The id of the single owner account, if one exists. */
export async function ownerUserId(): Promise<string | null> {
  await getAuth(); // makes sure the sign-in tables exist
  const db = await getDb();
  const r = await db.query<{ id: string }>(`SELECT id FROM "user" WHERE role = 'owner' LIMIT 1`);
  return r.rows[0]?.id ?? null;
}
