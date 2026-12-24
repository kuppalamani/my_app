import "server-only";
import { getPublicItems } from "../public-items";
import type { ExportBook, ExportChapter } from "./pdf";

/** The published book and its free sample chapters, from the public partition only. */
export async function getPublicBook(slug: string) {
  const items = await getPublicItems();
  const book = items.find((i) => i.entity === "Ebook" && i.slug === slug) as (ExportBook & Record<string, any>) | undefined;
  if (!book) return null;
  const samples = items.filter((i) => i.entity === "EbookChapter" && i.ebookId === book.id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) as unknown as ExportChapter[];
  return { book, samples };
}

export async function getPublicBooks() {
  const items = await getPublicItems();
  const books = items.filter((i) => i.entity === "Ebook").sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  return books.map((b) => ({ ...b, sampleCount: items.filter((i) => i.entity === "EbookChapter" && i.ebookId === b.id).length })) as unknown as Array<ExportBook & Record<string, any> & { sampleCount: number }>;
}
