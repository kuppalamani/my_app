import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";
import { currentSession } from "@/lib/session";
import { getStore, sameOrigin, storeError } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Owner only: email a fresh download link for a paid order. */
export async function POST(req: NextRequest) {
  try {
    const session = await currentSession(req.headers);
    if (!session?.isOwner || session.needsSecondFactor) return Response.json({ error: { message: "Sign in as the owner." } }, { status: 401 });
    const { id } = (await req.json().catch(() => ({}))) as { id?: unknown };
    const store = await getStore();
    if (!store || typeof id !== "string" || !sameOrigin(req)) return Response.json({ error: { message: "Choose an order." } }, { status: 400 });
    await store.resend(id, randomUUID());
    return Response.json({ ok: true });
  } catch (e) { return storeError(e); }
}
