export const SESSION_COOKIE = "cos_id";
export const REFRESH_COOKIE = "cos_rt";
export const PKCE_COOKIE = "cos_pkce";

export function devBypass(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.DEV_AUTH_BYPASS === "true";
}

/**
 * "github" (Vercel + Neon deployment): sign in with GitHub, only the account whose numeric id is
 * OWNER_GITHUB_ID gets in, and the API runs in-process. "cognito" (AWS deployment): Cognito
 * managed login and the API behind API Gateway at API_BASE_URL.
 */
export type AuthProvider = "github" | "cognito";
export function authProvider(): AuthProvider {
  const p = process.env.AUTH_PROVIDER;
  if (p === "github" || p === "cognito") return p;
  return process.env.COGNITO_CLIENT_ID ? "cognito" : "github";
}
/** True when the API runs inside this Next.js app (Vercel + Neon); false when it's API Gateway. */
export function inProcessApi(): boolean {
  return !process.env.API_BASE_URL;
}
export function appOrigin(): string {
  if (process.env.APP_ORIGIN) return process.env.APP_ORIGIN.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}
export function github() {
  return {
    clientId: process.env.GITHUB_CLIENT_ID ?? "",
    clientSecret: process.env.GITHUB_CLIENT_SECRET ?? "",
    ownerGithubId: (process.env.OWNER_GITHUB_ID ?? "").trim(),
    secret: process.env.AUTH_SECRET ?? "",
    origin: appOrigin(),
  };
}
/** The id all owner records are stored under. Stable even if the GitHub username changes. */
export function ownerDataId(): string {
  const gh = (process.env.OWNER_GITHUB_ID ?? "").trim();
  return process.env.OWNER_ID || (gh ? `github-${gh}` : "local-owner");
}

export function cognito() {
  const region = process.env.COGNITO_REGION ?? "ap-south-1";
  const poolId = process.env.COGNITO_USER_POOL_ID ?? "";
  return {
    region,
    poolId,
    clientId: process.env.COGNITO_CLIENT_ID ?? "",
    domain: (process.env.COGNITO_DOMAIN ?? "").replace(/\/$/, ""),
    issuer: `https://cognito-idp.${region}.amazonaws.com/${poolId}`,
    origin: process.env.APP_ORIGIN ?? "http://localhost:3000",
  };
}

/** Only allow same-site relative paths to prevent open redirects. */
export function sanitizeNext(n: string | null): string {
  return n && n.startsWith("/") && !n.startsWith("//") && !n.includes("\\") ? n : "/app";
}
