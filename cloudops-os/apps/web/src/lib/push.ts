import "server-only";
import * as webpush from "web-push";
import { getDb } from "./backend";

/**
 * Web push (phone and browser notifications). Needs VAPID keys in the environment; generate
 * them once with `npx web-push generate-vapid-keys`. Subscriptions live in Postgres, one per
 * device that said yes. Messages carry no private details beyond what the owner sees on screen.
 */
export const PUSH_SQL = `CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint text PRIMARY KEY,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
)`;

export const pushPublicKey = () => process.env.VAPID_PUBLIC_KEY ?? "";
export const pushConfigured = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

let ready: Promise<void> | undefined;
async function db() {
  const d = await getDb();
  ready ??= d.query(PUSH_SQL).then(() => undefined);
  await ready.catch(() => { ready = undefined; });
  return d;
}

export async function saveSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent: string | null) {
  const d = await db();
  await d.query(
    `INSERT INTO push_subscriptions (endpoint, p256dh, auth, user_agent) VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent`,
    [sub.endpoint, sub.keys.p256dh, sub.keys.auth, userAgent?.slice(0, 300) ?? null]);
}

export async function removeSubscription(endpoint: string) {
  const d = await db();
  await d.query("DELETE FROM push_subscriptions WHERE endpoint = $1", [endpoint]);
}

export async function countSubscriptions(): Promise<number> {
  const d = await db();
  const r = await d.query<{ n: string }>("SELECT count(*)::text AS n FROM push_subscriptions");
  return Number(r.rows[0]?.n ?? 0);
}

type DeviceResult = { device: string; service: string; ok: boolean; status?: number; reason?: string };
const serviceOf = (endpoint: string) => {
  const h = (() => { try { return new URL(endpoint).hostname; } catch { return ""; } })();
  return h.includes("apple") ? "Apple" : h.includes("google") || h.includes("fcm") ? "Google (Android/Chrome)" : h.includes("mozilla") ? "Mozilla" : h.includes("windows") || h.includes("microsoft") ? "Microsoft" : h || "unknown";
};
const deviceOf = (ua?: string | null) => {
  if (!ua) return "device";
  const os = /iPhone|iPad/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "device";
  return os;
};

/** Sends to every subscribed device and reports, per device, what the push service answered. */
export async function sendPushToAll(msg: { title: string; body: string; url?: string; tag?: string }): Promise<{ sent: number; removed: number; failed: number; devices: DeviceResult[]; error?: string }> {
  if (!pushConfigured()) return { sent: 0, removed: 0, failed: 0, devices: [], error: "VAPID keys are not set" };
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:owner@example.com", process.env.VAPID_PUBLIC_KEY!.trim(), process.env.VAPID_PRIVATE_KEY!.trim());
  } catch (e) {
    console.error("[push] VAPID settings rejected", e);
    return { sent: 0, removed: 0, failed: 0, devices: [], error: `The VAPID settings were rejected: ${(e as Error).message}` };
  }
  const d = await db();
  const subs = await d.query<{ endpoint: string; p256dh: string; auth: string; user_agent: string | null }>("SELECT endpoint, p256dh, auth, user_agent FROM push_subscriptions");
  let sent = 0, removed = 0, failed = 0;
  const devices: DeviceResult[] = [];
  const payload = JSON.stringify({ title: msg.title, body: msg.body, url: msg.url ?? "/app", tag: msg.tag ?? "cloudops" });
  for (const s of subs.rows) {
    const base = { device: deviceOf(s.user_agent), service: serviceOf(s.endpoint) };
    try {
      const r = await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 6, urgency: "high" });
      sent += 1;
      devices.push({ ...base, ok: true, status: r.statusCode });
    } catch (e) {
      const err = e as { statusCode?: number; body?: string; message?: string };
      const code = err.statusCode;
      console.error(`[push] ${base.service} refused (${code ?? "no status"}): ${err.body ?? err.message ?? ""}`);
      if (code === 404 || code === 410) { await removeSubscription(s.endpoint); removed += 1; } else failed += 1;
      const reason = code === 403 ? "keys don't match this device's sign-up (keys changed after turning notifications on)"
        : code === 404 || code === 410 ? "this device's sign-up expired; turn notifications on again"
        : code === 400 ? "the push service rejected the request" : (err.body || err.message || "unknown error").slice(0, 160);
      devices.push({ ...base, ok: false, status: code, reason });
    }
  }
  return { sent, removed, failed, devices };
}
