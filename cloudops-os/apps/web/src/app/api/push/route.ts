import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentSession } from "@/lib/session";
import { countSubscriptions, pushConfigured, pushPublicKey, removeSubscription, saveSubscription } from "@/lib/push";

export const dynamic = "force-dynamic";

const Sub = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }) });
const fail = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });

async function guard(req: NextRequest, write: boolean) {
  if (write) {
    const origin = req.headers.get("origin");
    if (!origin || new URL(origin).host !== req.nextUrl.host) return fail(403, "csrf", "Cross-origin request blocked.");
  }
  const s = await currentSession(req.headers);
  if (!s?.isOwner) return fail(401, "unauthenticated", "Sign in as the owner to continue.");
  return null;
}

/** Push settings for this device: the public key to subscribe with, and how many devices are on. */
export async function GET(req: NextRequest) {
  const bad = await guard(req, false); if (bad) return bad;
  return NextResponse.json({ configured: pushConfigured(), publicKey: pushPublicKey(), devices: pushConfigured() ? await countSubscriptions() : 0 }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const bad = await guard(req, true); if (bad) return bad;
  if (!pushConfigured()) return fail(503, "not_configured", "Push isn't set up yet. Add the VAPID keys in Vercel first.");
  const parsed = Sub.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(422, "validation_failed", "That subscription isn't valid.");
  await saveSubscription(parsed.data, req.headers.get("user-agent"));
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const bad = await guard(req, true); if (bad) return bad;
  const parsed = z.object({ endpoint: z.string().url() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(422, "validation_failed", "Missing endpoint.");
  await removeSubscription(parsed.data.endpoint);
  return NextResponse.json({ ok: true });
}
