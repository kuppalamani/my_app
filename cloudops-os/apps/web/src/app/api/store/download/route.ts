import { randomUUID } from "node:crypto";
import { getBackend } from "@/lib/backend";
import { buildEpub } from "@/lib/ebooks/epub";
import { buildPdf } from "@/lib/ebooks/pdf";
import { callerIp, getStore, storeError } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The full book, for someone holding a valid link to a paid order. */
export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams, epub = q.get("format") === "epub";
    const store = await getStore();
    if (!store) return Response.json({ error: { message: "Not available." } }, { status: 404 });
    await (await getBackend()).limit(`dl:${callerIp(req.headers)}`, 60, "Too many downloads from this network. Wait an hour and try again.");
    const { book, chapters } = await store.download(q.get("t") ?? "", randomUUID());
    const bytes = epub ? buildEpub(book as never, chapters as never, { sample: false }) : await buildPdf(book as never, chapters as never, { sample: false });
    return new Response(Buffer.from(bytes), { headers: { "content-type": epub ? "application/epub+zip" : "application/pdf", "content-disposition": `attachment; filename="${book.slug}.${epub ? "epub" : "pdf"}"`, "cache-control": "private, no-store", "referrer-policy": "no-referrer" } });
  } catch (e) { return storeError(e); }
}
