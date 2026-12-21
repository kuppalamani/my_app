import { type NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getBackend } from "@/lib/backend";
import { ownerDataId } from "@/lib/auth-config";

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
  return NextResponse.json({ ok: true, ...out });
}
