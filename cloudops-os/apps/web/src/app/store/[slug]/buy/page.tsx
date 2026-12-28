import { notFound, redirect } from "next/navigation";
import { getStore } from "@/lib/store";
import { coverDataUrl } from "@/lib/ebooks/cover";
import { Checkout } from "./Checkout";

export const dynamic = "force-dynamic";
export const metadata = { title: "Checkout", robots: { index: false } };

export default async function BuyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) notFound();
  const sale = await (await getStore())?.forSale(slug);
  if (!sale) redirect(`/store/${slug}`);
  const { book: b, amountPaise } = sale;
  return (
    <section className="bp-wrap grid gap-8 py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="flex gap-5 md:justify-end">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={coverDataUrl(b as never)} alt="" className="h-fit w-28 rounded-[8px] border border-line shadow-sm sm:w-44" />
        <div className="md:hidden"><h2 className="font-semibold">{b.title}</h2></div>
      </div>
      <div className="max-w-md">
        <h1 className="text-3xl font-bold">Buy {b.title}</h1>
        <dl className="mt-5 border-y border-line py-3"><div className="flex justify-between"><dt>PDF and EPUB{b.currentVersion ? `, edition ${b.currentVersion}` : ""}</dt><dd className="font-semibold tabular-nums">₹{(amountPaise / 100).toLocaleString("en-IN")}</dd></div></dl>
        <Checkout slug={slug} title={b.title} rupees={amountPaise / 100} />
      </div>
    </section>
  );
}
