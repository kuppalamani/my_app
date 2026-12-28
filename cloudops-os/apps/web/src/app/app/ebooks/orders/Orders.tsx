"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ORDER_STATUS_LABEL, saleIssues, type OrderStatus } from "@cloudops/core";
import { api } from "@/lib/api";
import { useToast } from "@/components/app/Toaster";

type Status = { settings: Record<string, boolean>; webhookUrl: string };
const inr = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;
const when = (s?: string) => (s ? new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "");
const NEEDED: Array<[string, string]> = [
  ["RAZORPAY_KEY_ID", "Razorpay key ID"], ["RAZORPAY_KEY_SECRET", "Razorpay key secret"], ["RAZORPAY_WEBHOOK_SECRET", "Webhook secret"], ["STORE_LINK_SECRET", "Download link secret (32 or more characters)"], ["RESEND_API_KEY", "Email sending"], ["STORE_OPEN", "Store switched on"],
];

export function Orders() {
  const qc = useQueryClient();
  const toast = useToast();
  const orders = useQuery({ queryKey: ["book-orders"], queryFn: () => api.listAll("book-orders") });
  const books = useQuery({ queryKey: ["ebooks"], queryFn: () => api.listAll("ebooks") });
  const chapters = useQuery({ queryKey: ["ebook-chapters-all"], queryFn: () => api.listAll("ebook-chapters") });
  const status = useQuery({ queryKey: ["store-status"], queryFn: async () => { const r = await fetch("/api/store/status"); if (!r.ok) throw new Error("Couldn't read the store settings."); return (await r.json()) as Status; } });
  const [unpaid, setUnpaid] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const all = [...(orders.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const paid = all.filter((o) => o.status === "paid"), list = all.filter((o) => unpaid || o.status === "paid" || o.status === "refunded");
  const month = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
  const inMonth = paid.filter((o) => new Date(o.paidAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).startsWith(month));
  const sum = (xs: typeof paid) => inr(xs.reduce((n, o) => n + o.amountPaise, 0));
  const s = status.data?.settings, open = s && NEEDED.every(([k]) => s[k]);

  const resend = async (id: string, email: string) => {
    setBusy(id);
    try {
      const r = await fetch("/api/store/resend", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error?.message ?? "The email couldn't be sent.");
      toast({ kind: "ok", text: `Download link sent to ${email}.` });
      await qc.invalidateQueries({ queryKey: ["book-orders"] });
    } catch (e) { toast({ kind: "error", text: (e as Error).message }); }
    setBusy(null);
  };

  return (
    <div className="grid grid-cols-1 gap-5">
      <header><p className="text-sm text-ink-muted"><Link href="/app/ebooks" className="hover:underline">eBooks</Link></p><h1 className="text-2xl font-semibold">Book orders</h1></header>

      {s && (
        <section className="glass-panel p-5" aria-labelledby="st-h">
          <h2 id="st-h" className="font-semibold">{open ? (s.testMode ? "The store is open in test mode" : "The store is open") : "The store is closed"}</h2>
          <p className="mt-1 text-sm text-ink-muted">{open ? (s.testMode ? "Payments use Razorpay test keys, so no real money moves." : "Visitors can buy the books marked below.") : "Visitors see “Coming soon”. Add these in Vercel, then redeploy."}</p>
          {(!open || s.testMode) && <ul className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">{NEEDED.map(([k, l]) => <li key={k} className="flex items-baseline gap-2"><span aria-hidden className={s[k] ? "text-ok" : "text-ink-faint"}>{s[k] ? "✓" : "○"}</span><span>{l} <code className="text-xs text-ink-muted">{k}</code><span className="sr-only">{s[k] ? " is set" : " is missing"}</span></span></li>)}</ul>}
          {!open && <p className="mt-3 text-sm text-ink-muted">Webhook address for Razorpay: <code className="break-all">{status.data!.webhookUrl}</code></p>}
          {books.data && chapters.data && <ul className="mt-4 divide-y divide-line border-t border-line text-sm">
            {books.data.filter((b) => !b.archived).map((b) => { const no = saleIssues(b, chapters.data.filter((c) => c.ebookId === b.id)); return <li key={b.id} className="grid gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4"><Link href={`/app/ebooks/${b.id}`} className="font-medium hover:text-signal hover:underline">{b.title}</Link><span className={no.length ? "text-ink-muted" : "text-ok"}>{no.length ? no.join(" ") : "Ready to sell"}</span></li>; })}
          </ul>}
        </section>
      )}
      {status.isError && <p role="alert" className="glass-card p-4 text-danger-ink">{(status.error as Error).message}</p>}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Sales this month", sum(inMonth)], ["Books sold this month", inMonth.length], ["All sales", sum(paid)], ["Email not sent", paid.filter((o) => !o.emailedAt).length]].map(([k, v]) => <div key={k} className="glass-card p-4"><dt className="text-sm text-ink-muted">{k}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{orders.data ? v : "…"}</dd></div>)}
      </dl>

      <section className="glass-panel p-5" aria-labelledby="or-h">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="or-h" className="font-semibold">Orders</h2>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={unpaid} onChange={() => setUnpaid(!unpaid)} className="accent-[var(--color-signal)]" />Show unfinished payments</label></div>
        {orders.isError && <p role="alert" className="mt-3 text-danger-ink">Could not load orders: {(orders.error as Error).message}</p>}
        {orders.isLoading && <div className="skeleton mt-3 h-32" />}
        {orders.data && !list.length && <p className="mt-3 text-ink-muted">No sales yet. They will appear here with the buyer&apos;s email and a button to send the book again.</p>}
        {list.length > 0 && <ul className="mt-3 divide-y divide-line">{list.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <span className="min-w-0 flex-1 basis-60"><span className="block truncate font-medium">{o.title}</span><span className="block truncate text-sm text-ink-muted">{o.email} · {when(o.paidAt ?? o.createdAt)} · {o.downloads} download{o.downloads === 1 ? "" : "s"}</span>
              {o.status === "paid" && !o.emailedAt && <span className="block text-sm text-danger-ink">The email wasn&apos;t sent. Send it again.</span>}</span>
            <span className="tabular-nums">{inr(o.amountPaise)}</span>
            <span className="rounded-lg bg-tint-strong px-2.5 py-1 text-xs">{ORDER_STATUS_LABEL[o.status as OrderStatus]}</span>
            {o.status === "paid" && <button className="btn btn-quiet" disabled={busy === o.id} onClick={() => resend(o.id, o.email)}>{busy === o.id ? "Sending…" : "Send link again"}</button>}
          </li>
        ))}</ul>}
        <p className="mt-4 text-sm text-ink-muted">Give refunds in Razorpay. A full refund closes the download here by itself.</p>
      </section>
    </div>
  );
}
