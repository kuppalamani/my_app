import { type NextRequest, NextResponse } from "next/server";
import { currentSession } from "@/lib/session";
import { buildPdf } from "@/lib/ebooks/pdf";
import { buildEpub } from "@/lib/ebooks/epub";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Owner only: the whole current draft as PDF or EPUB, straight from the private records. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await currentSession(req.headers);
  if (!session?.isOwner || session.needsSecondFactor) return NextResponse.json({ error: { message: "Sign in as the owner." } }, { status: 401 });
  const { id } = await params;
  const format = req.nextUrl.searchParams.get("format") === "epub" ? "epub" : "pdf";
  const { getBackend } = await import("@/lib/backend");
  const backend = await getBackend();
  const get = async (path: string, query: Record<string, string> = {}) => {
    const r = await backend.owner({ ownerId: session.sub, method: "GET", path, query, headers: {}, body: undefined });
    if ((r.statusCode ?? 500) >= 300) throw new Error(`load failed ${r.statusCode}`);
    return JSON.parse(r.body as string);
  };
  try {
    const book = await get(`/v1/ebooks/${encodeURIComponent(id)}`);
    const chapters: any[] = [];
    let cursor: string | undefined;
    do {
      const page = await get("/v1/ebook-chapters", { parentId: id, limit: "200", ...(cursor ? { cursor } : {}) });
      chapters.push(...page.items); cursor = page.nextCursor ?? undefined;
    } while (cursor);
    chapters.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const sampleOnly = req.nextUrl.searchParams.get("sample") === "1";
    const list = sampleOnly ? chapters.filter((c) => c.visibility === "public") : chapters;
    const bytes = format === "pdf" ? await buildPdf(book, list, { sample: sampleOnly }) : buildEpub(book, list, { sample: sampleOnly });
    const name = `${book.slug}${sampleOnly ? "-sample" : ""}-v${book.currentVersion ?? "draft"}.${format}`;
    return new NextResponse(Buffer.from(bytes), { headers: { "content-type": format === "pdf" ? "application/pdf" : "application/epub+zip", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: { message: `Could not build the ${format.toUpperCase()}: ${(e as Error).message}` } }, { status: 500 });
  }
}
