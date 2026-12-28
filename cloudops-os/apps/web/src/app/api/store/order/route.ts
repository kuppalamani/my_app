import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getBackend } from "@/lib/backend";
import { callerIp, getStore, sameOrigin, storeError } from "@/lib/store";

export const dynamic = "force-dynamic";
const Body = z.object({ slug: z.string().max(120), email: z.string().trim().toLowerCase().email().max(200) }).strict();

/** Starts a payment. The price is read on the server; the browser only says which book. */
export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) return Response.json({ error: { message: "Open the checkout from the store." } }, { status: 403 });
    const body = Body.safeParse(await req.json().catch(() => null));
    if (!body.success) return Response.json({ error: { message: "Enter a valid email address." } }, { status: 400 });
    const store = await getStore();
    if (!store?.ready()) return Response.json({ error: { message: "The store isn't open yet." } }, { status: 409 });
    await (await getBackend()).limit(`store:${callerIp(req.headers)}`, 12, "Too many tries from this network. Wait an hour and try again.");
    return Response.json(await store.createOrder(body.data.slug, body.data.email, randomUUID()), { headers: { "cache-control": "no-store" } });
  } catch (e) { return storeError(e); }
}
