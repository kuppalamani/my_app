import Link from "next/link";
import { getPublicBooks } from "@/lib/ebooks/load";
import { coverDataUrl } from "@/lib/ebooks/cover";
import { getStore } from "@/lib/store";
import { Price } from "./Price";

export const revalidate = 300;
export const metadata = { title: { absolute: "eBooks · AWS certification study guides" } };

export default async function Store() {
  const [books, store] = await Promise.all([getPublicBooks(), getStore()]);
  const onSale = new Set((await Promise.all(books.map(async (b) => ((await store?.forSale(String(b.slug)).catch(() => null)) ? b.slug : null)))).filter(Boolean));
  return (
    <section className="bp-wrap py-10">
      <h1 className="ac-h1">AWS certification study guides</h1>
      <p className="mt-3 max-w-[62ch] text-lg text-ink-muted">Organised by the official exam domains, written from real operations work, with original practice questions, architecture scenarios and a full mock exam.</p>
      {!books.length && <p className="bp-empty mt-10">The first books are being written. Meanwhile, practise free in the <Link className="underline" href="/academy">Academy</Link>.</p>}
      <ul className="mt-10 grid gap-6 [grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr))]">
        {books.map((b) => (
          <li key={b.id}>
            <Link href={`/store/${b.slug}`} className="group block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={coverDataUrl(b)} alt={`Cover of ${b.title}`} className="aspect-[2/3] w-full rounded-[8px] border border-line shadow-sm transition group-hover:-translate-y-1" />
              <span className="mt-3 block font-semibold leading-snug">{b.title}</span>
              <span className="mt-1 block text-sm text-ink-muted">{b.examCode}{b.stats?.questions ? ` · ${b.stats.questions} practice questions` : ""}</span>
              <span className="mt-1 block text-sm"><Price b={b} compact onSale={onSale.has(b.slug)} /></span>
              {b.sampleCount > 0 && <span className="mt-1 block text-xs" style={{ color: "var(--bp-accent)" }}>Free sample available</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
