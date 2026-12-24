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

/** Sends to every subscribed device. Devices that have unsubscribed (404/410) are removed. */
export async function sendPushToAll(msg: { title: string; body: string; url?: string; tag?: string }): Promise<{ sent: number; removed: number; failed: number }> {
  if (!pushConfigured()) return { sent: 0, removed: 0, failed: 0 };
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:owner@example.com", process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  const d = await db();
  const subs = await d.query<{ endpoint: string; p256dh: string; auth: string }>("SELECT endpoint, p256dh, auth FROM push_subscriptions");
  let sent = 0, removed = 0, failed = 0;
  const payload = JSON.stringify({ title: msg.title, body: msg.body, url: msg.url ?? "/app", tag: msg.tag ?? "cloudops" });
  for (const s of subs.rows) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 6, urgency: "normal" });
      sent += 1;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) { await removeSubscription(s.endpoint); removed += 1; } else failed += 1;
    }
  }
  return { sent, removed, failed };
}
