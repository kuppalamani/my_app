import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getStore, sameOrigin, storeError } from "@/lib/store";

export const dynamic = "force-dynamic";
const id = z.string().regex(/^[A-Za-z0-9_]{4,60}$/);
const Body = z.object({ orderId: id, paymentId: id, signature: z.string().regex(/^[0-9a-f]{64}$/) }).strict();

export async function POST(req: Request) {
  try {
    const body = Body.safeParse(await req.json().catch(() => null));
    const store = await getStore();
    if (!body.success || !store || !sameOrigin(req)) return Response.json({ error: { message: "We couldn't read that payment. If money was taken, your receipt will arrive by email." } }, { status: 400 });
    return Response.json(await store.confirm(body.data, randomUUID()), { headers: { "cache-control": "no-store" } });
  } catch (e) { return storeError(e); }
}
