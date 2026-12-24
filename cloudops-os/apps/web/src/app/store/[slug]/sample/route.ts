import { type NextRequest, NextResponse } from "next/server";
import { getPublicBook } from "@/lib/ebooks/load";
import { buildPdf } from "@/lib/ebooks/pdf";
import { buildEpub } from "@/lib/ebooks/epub";

export const revalidate = 300;

/** Free sample: only chapters the owner made public, from the public partition. No sign-in, no cookies. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const found = await getPublicBook(slug);
  if (!found || !found.samples.length) return NextResponse.json({ error: { message: "No free sample for this book yet." } }, { status: 404 });
  const format = req.nextUrl.searchParams.get("format") === "epub" ? "epub" : "pdf";
  const bytes = format === "pdf" ? await buildPdf(found.book, found.samples, { sample: true }) : buildEpub(found.book, found.samples, { sample: true });
  return new NextResponse(Buffer.from(bytes), {
    headers: { "content-type": format === "pdf" ? "application/pdf" : "application/epub+zip", "content-disposition": `attachment; filename="${slug}-free-sample.${format}"`, "cache-control": "public, max-age=300" },
  });
}
