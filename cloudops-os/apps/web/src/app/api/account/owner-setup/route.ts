import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { audit, getAuth, ownerUserId, setupHeaders } from "@/lib/auth";
import { currentSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const Body = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(12).max(128),
});
const fail = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });

/**
 * Creates the single owner account for email sign-in. Only someone already signed in as the
 * owner (through GitHub) can call it, and only once. Sends the confirmation email.
 */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.nextUrl.host) return fail(403, "csrf", "Cross-origin request blocked.");
  const session = await currentSession(req.headers);
  if (!session?.isOwner) return fail(401, "unauthenticated", "Sign in as the owner to continue.");
  if (await ownerUserId()) return fail(409, "exists", "Email sign-in is already set up.");
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(422, "validation_failed", "Enter your name, a valid email and a password of at least 12 characters.");

  const auth = await getAuth();
  try {
    const out = await auth.api.signUpEmail({ body: { ...parsed.data, callbackURL: "/login?verified=1" }, headers: setupHeaders(req.headers) });
    const ctx = await auth.$context;
    await ctx.internalAdapter.updateUser(out.user.id, { role: "owner" });
    await audit("owner_email_setup", { userId: out.user.id, ip: req.headers.get("x-forwarded-for"), userAgent: req.headers.get("user-agent"), detail: { email: parsed.data.email } });
    return NextResponse.json({ ok: true, email: parsed.data.email });
  } catch (e) {
    const err = e as { body?: { code?: string; message?: string }; message?: string };
    return fail(400, err.body?.code ?? "failed", err.body?.message ?? err.message ?? "Couldn't set up email sign-in.");
  }
}
