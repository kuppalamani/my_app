import Link from "next/link";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your eBook", robots: { index: false }, referrer: "no-referrer" as const };

export default async function OrderPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = "" } = await searchParams;
  const res = await (async () => {
    try { const store = await getStore(); return store && t ? { order: await store.orderFor(t) } : { error: "This page needs the link from your receipt email." }; }
    catch (e) { return { error: (e as { code?: string }).code ? (e as Error).message : "We couldn't open your order. Try again in a few minutes." }; }
  })();
  if (!("order" in res) || !res.order) return (
    <section className="bp-wrap max-w-xl py-16"><h1 className="text-3xl font-bold">We can&apos;t open this order</h1><p className="mt-3 text-lg text-ink-muted">{res.error}</p><Link href="/store" className="lw-btn lw-btn-quiet mt-6">Back to eBooks</Link></section>
  );
  const o = res.order, link = (f: string) => `/api/store/download?format=${f}&t=${encodeURIComponent(t)}`;
  return (
    <section className="bp-wrap max-w-xl py-16">
      <h1 className="text-3xl font-bold">Your book is ready</h1>
      <p className="mt-3 text-lg text-ink-muted">Thank you for buying {o.title}.</p>
      <div className="mt-6 flex flex-wrap gap-3"><a href={link("pdf")} className="lw-btn lw-btn-primary lw-btn-lg">Download PDF</a><a href={link("epub")} className="lw-btn lw-btn-quiet lw-btn-lg">Download EPUB</a></div>
      <p className="mt-6 text-ink-muted">{o.emailedAt ? "The same link was also sent to your email. It works for 30 days." : "Save this page's address: the link works for 30 days."}</p>
      <dl className="mt-8 grid gap-1 border-t border-line pt-4 text-sm text-ink-muted"><div className="flex justify-between gap-4"><dt>Paid</dt><dd className="tabular-nums">₹{(o.amountPaise / 100).toLocaleString("en-IN")}</dd></div><div className="flex justify-between gap-4"><dt>Order</dt><dd className="break-all">{o.providerOrderId}</dd></div></dl>
    </section>
  );
}
