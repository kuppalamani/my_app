import { type NextRequest, NextResponse } from "next/server";
import { currentSession } from "@/lib/session";
import { sendPushToAll } from "@/lib/push";

export const dynamic = "force-dynamic";

/** Sends a test notification to every device that turned notifications on. */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.nextUrl.host) return NextResponse.json({ error: { code: "csrf", message: "Cross-origin request blocked." } }, { status: 403 });
  const s = await currentSession(req.headers);
  if (!s?.isOwner) return NextResponse.json({ error: { code: "unauthenticated", message: "Sign in as the owner to continue." } }, { status: 401 });
  try {
    const out = await sendPushToAll({ title: "CloudOps OS", body: "Test notification: this device will get your daily shift reminder.", url: "/app", tag: `test-${Date.now()}` });
    return NextResponse.json(out);
  } catch (e) {
    console.error("[push] test failed", e);
    return NextResponse.json({ error: { code: "push_failed", message: (e as Error).message } , message: (e as Error).message }, { status: 500 });
  }
}
