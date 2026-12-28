import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CHAPTER_KIND_LABEL, type ChapterKind } from "@cloudops/core";
import { getPublicBook } from "@/lib/ebooks/load";
import { coverDataUrl } from "@/lib/ebooks/cover";
import { Prose } from "@/components/academy/Prose";
import { getStore } from "@/lib/store";
import { Price } from "../Price";

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const f = await getPublicBook((await params).slug);
  return f ? { title: f.book.title, description: f.book.description, openGraph: { title: f.book.title, description: f.book.description } } : { title: "Not found" };
}

export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const found = await getPublicBook(slug);
  if (!found) notFound();
  const { book: b, samples } = found;
  const sale = await (await getStore())?.forSale(slug).catch(() => null);
  const toc: Array<{ title: string; kind: string }> = b.toc ?? [];
  const sampleTitles = new Set(samples.map((s) => s.title));
  return (
    <article className="bp-wrap grid gap-10 py-10 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={coverDataUrl(b)} alt={`Cover of ${b.title}`} className="w-full rounded-[10px] border border-line shadow" />
        <div className="ac-panel mt-5 grid gap-3 p-4">
          <p className="text-sm"><Price b={b} onSale={!!sale} /></p>
          {sale
            // A full page load on purpose: only the checkout page may run the payment script.
            ? <><a className="ac-btn" href={`/store/${b.slug}/buy`}>Buy now</a><p className="text-xs text-ink-muted">PDF and EPUB, sent to your email. Pay by UPI, card or net banking.</p></>
            : <button className="ac-btn" disabled>Coming soon</button>}
          {samples.length > 0 && <>
            <p className="text-sm font-semibold">Free sample ({samples.length} chapter{samples.length > 1 ? "s" : ""})</p>
            <div className="flex gap-2"><a className="ac-btn-quiet flex-1" href={`/store/${b.slug}/sample?format=pdf`}>PDF</a><a className="ac-btn-quiet flex-1" href={`/store/${b.slug}/sample?format=epub`}>EPUB</a></div>
          </>}
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-sm text-ink-muted"><Link className="underline" href="/store">eBooks</Link> / {b.examCode}</p>
        <h1 className="ac-h1 mt-2">{b.title}</h1>
        {b.subtitle && <p className="mt-2 text-lg text-ink-muted">{b.subtitle}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {b.examCode && <span className="ac-pill">Exam {b.examCode}</span>}
          {b.currentVersion && <span className="ac-pill">Edition {b.currentVersion}</span>}
          {b.stats?.pagesEstimate ? <span className="ac-pill">About {b.stats.pagesEstimate} pages</span> : null}
          {b.stats?.questions ? <span className="ac-pill">{b.stats.questions} practice questions</span> : null}
          <span className="ac-pill">PDF and EPUB</span>
        </div>
        {b.description && <Prose text={b.description} className="mt-6" />}
        {toc.length > 0 && (
          <section className="mt-8"><h2 className="bp-h2">Contents</h2>
            <ol className="mt-3 grid gap-1">{toc.map((t, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line py-2 text-sm">
                <span><span className="mr-3 tabular-nums text-ink-faint">{i + 1}</span>{t.title}</span>
                <span className="text-xs text-ink-muted">{CHAPTER_KIND_LABEL[t.kind as ChapterKind] ?? ""}{sampleTitles.has(t.title) ? " · free sample" : ""}</span>
              </li>
            ))}</ol>
          </section>
        )}
        {(b.authorName || b.authorBio) && <section className="ac-panel mt-8 p-5"><h2 className="bp-h2">About the author</h2>{b.authorName && <p className="mt-2 font-semibold">{b.authorName}</p>}{b.authorBio && <p className="mt-1 text-ink-muted">{b.authorBio}</p>}</section>}
        <section className="mt-8 text-sm text-ink-muted">
          <p>Exam details follow the official exam guide{b.examGuideUrl ? <> (<a className="underline" href={b.examGuideUrl} target="_blank" rel="noopener noreferrer">check the current version</a>)</> : null}. All questions are original practice material, not real exam questions. This book is not affiliated with or endorsed by AWS and can&apos;t guarantee a result.</p>
        </section>
      </div>
    </article>
  );
}
