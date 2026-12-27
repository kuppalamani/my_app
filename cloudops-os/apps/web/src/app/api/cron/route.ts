import { type NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getBackend } from "@/lib/backend";
import { ownerDataId } from "@/lib/auth-config";
import { nextShift } from "@cloudops/core";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Scheduled jobs. Vercel Cron calls ?jobs=daily once a day (the Hobby plan allows daily only).
 * ?jobs=notify sends due WhatsApp messages; call it more often from GitHub Actions when
 * notifications are set up. Requests must carry "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (secret.length < 16 || got.length !== want.length || !timingSafeEqual(got, want))
    return NextResponse.json({ error: { code: "unauthorized", message: "Not allowed." } }, { status: 401 });
  const jobs = new Set((req.nextUrl.searchParams.get("jobs") ?? "daily").split(","));
  const daily = jobs.has("daily");
  const backend = await getBackend();
  const out = await backend.scheduled(ownerDataId(), { notify: daily || jobs.has("notify"), finops: daily || jobs.has("finops"), purge: daily });
  const push = daily || jobs.has("push") ? await dailyPush(backend).catch((e) => ({ error: (e as Error).message })) : undefined;
  return NextResponse.json({ ok: true, ...out, push });
}

/** Morning phone notification: the next shift, if there is one in the next 24 hours. */
async function dailyPush(backend: Awaited<ReturnType<typeof getBackend>>) {
  const { pushConfigured, sendPushToAll } = await import("@/lib/push");
  if (!pushConfigured()) return { skipped: "not_configured" };
  const res = await backend.owner({ ownerId: ownerDataId(), method: "GET", path: "/v1/roster", query: { limit: "200" }, headers: {} });
  const items = (JSON.parse(String(res.body)) as { items?: Array<{ date: string; status?: string; shift?: string; startTime?: string; endTime?: string }> }).items ?? [];
  const now = new Date();
  const up = nextShift(items, now);
  if (!up || up.start.getTime() - now.getTime() > 24 * 3600 * 1000) return sendPushToAll({ title: "Good morning", body: "No shift in the next 24 hours. Your plans are on the dashboard.", url: "/app", tag: "daily" });
  const t = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
  const name = String(up.shift.shift ?? "shift").replace(/_/g, " ");
  return sendPushToAll({ title: `Today: ${name} shift ${t(up.start)}–${t(up.end)}`, body: "Open your workspace for tonight's plans.", url: "/app/roster", tag: "daily" });
}
