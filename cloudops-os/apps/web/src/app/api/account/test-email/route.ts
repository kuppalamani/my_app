import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentSession } from "@/lib/session";
import { emailStatus, sendEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

/** Sends one test email and reports exactly what the email provider said. Owner only. */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.nextUrl.host) return NextResponse.json({ error: { code: "csrf", message: "Cross-origin request blocked." } }, { status: 403 });
  const s = await currentSession(req.headers);
  if (!s?.isOwner) return NextResponse.json({ error: { code: "unauthenticated", message: "Sign in as the owner to continue." } }, { status: 401 });
  const parsed = z.object({ to: z.string().trim().toLowerCase().email() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { code: "validation_failed", message: "Enter a valid email address." } }, { status: 422 });
  const status = emailStatus();
  try {
    await sendEmail({ to: parsed.data.to, subject: "CloudOps OS test email", text: "This is a test from your CloudOps OS account page. If you can read this, confirmation and password-reset emails will reach you too." });
    return NextResponse.json({ ok: true, ...status });
  } catch (e) {
    return NextResponse.json({ ok: false, ...status, message: (e as Error).message }, { status: 200 });
  }
}
