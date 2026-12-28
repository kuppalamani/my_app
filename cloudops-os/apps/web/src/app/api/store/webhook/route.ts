import { randomUUID } from "node:crypto";
import { getStore, storeError } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Razorpay calls this. The signature covers the exact bytes, so the body is read as text. */
export async function POST(req: Request) {
  try {
    const raw = await req.text();
    const store = await getStore();
    if (!store || raw.length > 200_000) return Response.json({ error: { message: "Not available." } }, { status: 404 });
    return Response.json(await store.webhook(raw, req.headers.get("x-razorpay-signature") ?? "", randomUUID()));
  } catch (e) { return storeError(e); }
}
