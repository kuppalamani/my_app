"use client";

import { useState } from "react";

type Paid = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open(): void; on(e: string, f: () => void): void } } }

function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => ok(); s.onerror = () => { s.remove(); no(new Error("The payment window couldn't load. Check your connection or ad blocker, then try again.")); };
    document.head.append(s);
  });
}
async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(`/api/store/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.error?.message ?? "Something went wrong. Try again.");
  return j as T;
}

export function Checkout({ slug, title, rupees }: { slug: string; title: string; rupees: number }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"form" | "opening" | "paying" | "confirming" | "pending">("form");
  const [err, setErr] = useState<string | null>(null);

  const confirm = async (p: Paid) => {
    setState("confirming");
    try {
      const r = await post<{ status: string; token?: string }>("confirm", { orderId: p.razorpay_order_id, paymentId: p.razorpay_payment_id, signature: p.razorpay_signature });
      if (r.token) window.location.assign(`/store/order?t=${encodeURIComponent(r.token)}`); else setState("pending");
    } catch { setState("pending"); } // Money may have been taken, so never invite a second payment here.
  };
  const pay = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setErr("Enter the email address where we should send your book.");
    setState("opening");
    try {
      const [o] = await Promise.all([post<{ orderId: string; amountPaise: number; currency: string; keyId: string }>("order", { slug, email: email.trim() }), loadScript()]);
      let paid = false;
      const w = new window.Razorpay!({
        key: o.keyId, order_id: o.orderId, amount: o.amountPaise, currency: o.currency, name: "Learn with Mani", description: title, prefill: { email: email.trim() }, theme: { color: "#0b1b33" },
        handler: (p: Paid) => { paid = true; void confirm(p); },
        modal: { ondismiss: () => { if (!paid) { setState("form"); setErr("Payment window closed. You have not been charged unless your bank says so."); } } },
      });
      setState("paying"); w.open();
    } catch (x) { setErr((x as Error).message); setState("form"); }
  };

  if (state === "confirming") return <p role="status" className="mt-6 text-lg">Confirming your payment. Please keep this page open.</p>;
  if (state === "pending") return (
    <div role="status" className="mt-6"><p className="text-lg font-semibold">Your payment is still being confirmed.</p>
      <p className="mt-2 text-ink-muted">Please don&apos;t pay again. The download link will arrive at {email} as soon as your bank confirms, usually within a few minutes.</p></div>
  );
  return (
    <form onSubmit={pay} noValidate className="mt-6 grid gap-4">
      <div>
        <label htmlFor="buy-email" className="mb-1.5 block font-medium">Email for your download link</label>
        <input id="buy-email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr(null); }} aria-invalid={!!err} aria-describedby={err ? "buy-err" : undefined} className="min-h-12 w-full rounded-[10px] border border-line-strong bg-midnight px-3 text-base" />
      </div>
      {err && <p id="buy-err" role="alert" className="lw-bad rounded-lg p-3 text-sm">{err}</p>}
      <button className="lw-btn lw-btn-primary lw-btn-lg justify-center" disabled={state !== "form"}>{state === "form" ? `Pay ₹${rupees.toLocaleString("en-IN")}` : "Opening payment…"}</button>
      <p className="text-sm text-ink-muted">Payment is handled by Razorpay; this site never sees your card or UPI details. This is a study guide with original practice questions. It is not from AWS and can&apos;t promise a pass.</p>
    </form>
  );
}
