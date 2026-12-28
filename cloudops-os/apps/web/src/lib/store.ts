import "server-only";
import type { Store } from "@cloudops/api/vercel";
import { ownerDataId } from "./auth-config";
import { learnOrigin } from "./learn-origin";

/**
 * The eBook checkout. Closed unless STORE_OPEN=true and every payment setting is present, so
 * nothing can be sold by accident. Only available on the in-process (Vercel) deployment.
 */
const env = (k: string) => (process.env[k] ?? "").trim();
export const storeSettings = () => ({
  STORE_OPEN: env("STORE_OPEN") === "true", RAZORPAY_KEY_ID: !!env("RAZORPAY_KEY_ID"), RAZORPAY_KEY_SECRET: !!env("RAZORPAY_KEY_SECRET"), RAZORPAY_WEBHOOK_SECRET: !!env("RAZORPAY_WEBHOOK_SECRET"),
  STORE_LINK_SECRET: linkSecret().length >= 32, RESEND_API_KEY: !!env("RESEND_API_KEY"), testMode: env("RAZORPAY_KEY_ID").startsWith("rzp_test_"),
});
const linkSecret = () => env("STORE_LINK_SECRET") || env("AUTH_SECRET");

/** Buyers rely on the emailed link, so a live site never sells without working email. */
const isOpen = () => env("STORE_OPEN") === "true" && (process.env.NODE_ENV !== "production" || !!env("RESEND_API_KEY"));

let store: Promise<Store> | undefined;
export function getStore(): Promise<Store> | null {
  if (process.env.API_BASE_URL) return null;
  store ??= (async () => {
    const [{ getBackend }, { createStore }, { sendEmail }] = await Promise.all([import("./backend"), import("@cloudops/api/vercel"), import("./email")]);
    const backend = await getBackend();
    await backend.ready();
    return createStore(backend.repo, ownerDataId(), {
      open: isOpen(), keyId: env("RAZORPAY_KEY_ID"), keySecret: env("RAZORPAY_KEY_SECRET"), webhookSecret: env("RAZORPAY_WEBHOOK_SECRET"), linkSecret: linkSecret(), origin: learnOrigin(), email: sendEmail,
    });
  })();
  store.catch(() => { store = undefined; });
  return store;
}

/** Turns a thrown error into a reply. Unexpected errors are logged and never shown to buyers. */
export function storeError(e: unknown) {
  const x = e as { status?: number; code?: string; message?: string };
  if (x?.status && x.code) return Response.json({ error: { code: x.code, message: x.message } }, { status: x.status, headers: { "cache-control": "no-store" } });
  console.error("[store]", (e as Error)?.message);
  return Response.json({ error: { code: "error", message: "Something went wrong on our side. Try again in a few minutes." } }, { status: 500 });
}
export const callerIp = (h: Headers) => h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
/** Browser calls must come from our own pages. */
export const sameOrigin = (req: Request) => { try { return new URL(req.headers.get("origin") ?? "").host === req.headers.get("host"); } catch { return false; } };
