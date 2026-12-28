import { createHmac, timingSafeEqual } from "node:crypto";
import { ENTITIES, MAX_DOWNLOADS, nextOrderStatus, orderAmountPaise, saleIssues } from "@cloudops/core";
import { HttpError } from "./http.js";
import type { createRepo } from "./repo.js";

type Rec = { id: string; [k: string]: any };
export interface StoreConfig {
  open: boolean; keyId: string; keySecret: string; webhookSecret: string;
  /** Signs download links. */
  linkSecret: string;
  origin: string;
  email: (m: { to: string; subject: string; text: string }) => Promise<void>;
  fetch?: typeof fetch; now?: () => Date;
}

const ORDER = ENTITIES.BookOrder, LINK_DAYS = 30, API = "https://api.razorpay.com/v1";
const hmac = (key: string, data: string) => createHmac("sha256", key).update(data);
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/**
 * Selling eBooks through Razorpay. Prices come from the owner's private record, never from the
 * browser. An order only becomes "paid" after Razorpay itself says the payment was captured.
 */
export function createStore(repo: ReturnType<typeof createRepo>, ownerId: string, cfg: StoreConfig) {
  const now = cfg.now ?? (() => new Date());
  const ctx = (requestId: string) => ({ ownerId, actor: "store", requestId });
  const oid = (providerOrderId: string) => `rzp-${providerOrderId}`;
  const ready = () => cfg.open && !!cfg.keyId && !!cfg.keySecret && !!cfg.webhookSecret && cfg.linkSecret.length >= 32;

  async function razorpay(path: string, init: RequestInit = {}): Promise<Rec> {
    const res = await (cfg.fetch ?? fetch)(`${API}${path}`, { ...init, signal: AbortSignal.timeout(12_000), headers: { authorization: `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64")}`, "content-type": "application/json" } });
    if (!res.ok) throw new HttpError(502, "payment_provider", "The payment service didn't respond as expected. You have not been charged. Try again in a few minutes.");
    return (await res.json()) as Rec;
  }

  /** The private book and chapters behind a store page, or null when it isn't for sale. */
  async function forSale(slug: string) {
    if (!ready()) return null;
    const pub = (await repo.listPublic()).find((i) => i.entity === "Ebook" && (i as Rec).slug === slug);
    if (!pub) return null;
    const book = (await repo.get(ENTITIES.Ebook, ownerId, String(pub.id)).catch(() => null)) as Rec | null;
    if (!book) return null;
    const chapters = (await repo.listAll(ENTITIES.EbookChapter, ownerId, { parentId: book.id })) as Rec[];
    return saleIssues(book, chapters, now()).length ? null : { book, amountPaise: orderAmountPaise(book, now()) };
  }

  const token = (orderId: string) => {
    const body = Buffer.from(JSON.stringify({ o: orderId, e: Math.floor(now().getTime() / 1000) + LINK_DAYS * 86_400 })).toString("base64url");
    return `${body}.${hmac(cfg.linkSecret, `ebook-link:${body}`).digest("base64url")}`;
  };
  /** The paid order behind a link. Checked against the database each time, so a refund closes it. */
  async function orderFor(link: string): Promise<Rec> {
    const bad = () => new HttpError(404, "link_invalid", "This download link isn't valid or has expired. Reply to your receipt email to get a new one.");
    const [body, sig] = link.split(".");
    if (!body || !sig || cfg.linkSecret.length < 32 || !same(sig, hmac(cfg.linkSecret, `ebook-link:${body}`).digest("base64url"))) throw bad();
    const { o, e } = JSON.parse(Buffer.from(body, "base64url").toString()) as { o: string; e: number };
    if (e * 1000 < now().getTime()) throw bad();
    const order = (await repo.get(ORDER, ownerId, o).catch(() => null)) as Rec | null;
    if (!order) throw bad();
    if (order.status !== "paid") throw new HttpError(403, "not_paid", order.status === "refunded" ? "This order was refunded, so the download is closed." : "This order hasn't been paid.");
    return order;
  }

  async function sendLink(order: Rec, requestId: string) {
    await cfg.email({
      to: order.email, subject: `Your eBook: ${order.title}`,
      text: `Thank you for buying ${order.title}.\n\nDownload it as PDF or EPUB:\n${cfg.origin}/store/order?t=${token(order.id)}\n\nThe link works for ${LINK_DAYS} days. Please keep it private.\n\nPaid: ₹${(order.amountPaise / 100).toLocaleString("en-IN")}\nOrder: ${order.providerOrderId}\n\nIf anything is wrong with the book or your order, reply to this email.\n\nMani`,
    });
    return repo.saveServerFields(ORDER, ctx(requestId), (await repo.get(ORDER, ownerId, order.id)) as never, { emailedAt: now().toISOString() }, "order_emailed");
  }

  /** Moves an order on, once. Checkout and webhook often arrive together, so a lost race is re-read. */
  async function move(id: string, event: "paid" | "failed" | "refunded", fields: Record<string, unknown>, requestId: string): Promise<{ order: Rec; changed: boolean }> {
    for (let i = 0; ; i++) {
      const cur = (await repo.get(ORDER, ownerId, id)) as Rec;
      const status = nextOrderStatus(cur.status, event);
      if (status === cur.status) return { order: cur, changed: false };
      try { return { order: (await repo.saveServerFields(ORDER, ctx(`${requestId}-${i}`), cur as never, { status, ...fields }, `order_${status}`)) as Rec, changed: true }; }
      catch (e) { if ((e as HttpError).status !== 409 || i >= 4) throw e; }
    }
  }
  async function markPaid(id: string, paymentId: string, requestId: string) {
    const r = await move(id, "paid", { providerPaymentId: paymentId, paidAt: now().toISOString() }, requestId);
    // A mail problem must not undo a payment: the buyer still has the page, and the owner can resend.
    if (r.changed) await sendLink(r.order, `${requestId}-mail`).catch((e) => console.error(`[store] email for ${id} failed: ${(e as Error).message}`));
    return r.order;
  }

  return {
    ready, forSale, orderFor, token,

    async createOrder(slug: string, email: string, requestId: string) {
      const sale = await forSale(slug);
      if (!sale) throw new HttpError(409, "not_for_sale", "This book can't be bought right now.");
      const { book, amountPaise } = sale;
      const po = await razorpay("/orders", { method: "POST", body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt: requestId.slice(0, 40), notes: { book: book.slug } }) });
      await repo.create(ORDER, ctx(requestId), { ebookId: book.id, slug: book.slug, title: book.title, ...(book.currentVersion ? { bookVersion: book.currentVersion } : {}), email, amountPaise, currency: "INR", providerOrderId: po.id }, { id: oid(po.id) });
      return { orderId: po.id, amountPaise, currency: "INR", keyId: cfg.keyId, title: book.title as string };
    },

    /** After the payment window closes. The signature proves it came from Razorpay; the lookup proves money was taken. */
    async confirm(p: { orderId: string; paymentId: string; signature: string }, requestId: string): Promise<{ status: "paid"; token: string } | { status: "pending" }> {
      // Not tied to "open": a payment already in progress must still finish if the store is closed.
      if (!cfg.keySecret || !same(p.signature, hmac(cfg.keySecret, `${p.orderId}|${p.paymentId}`).digest("hex"))) throw new HttpError(400, "bad_signature", "We couldn't confirm this payment. If money was taken, your receipt will arrive by email shortly.");
      const order = (await repo.get(ORDER, ownerId, oid(p.orderId))) as Rec;
      const pay = await razorpay(`/payments/${encodeURIComponent(p.paymentId)}`);
      if (pay.order_id !== p.orderId || pay.amount !== order.amountPaise || pay.currency !== "INR") throw new HttpError(400, "payment_mismatch", "This payment doesn't match the order.");
      if (pay.status !== "captured") return { status: "pending" };
      const done = await markPaid(order.id, p.paymentId, requestId);
      if (done.status !== "paid") throw new HttpError(409, "refunded", "This order was refunded.");
      return { status: "paid", token: token(order.id) };
    },

    /** Razorpay's own messages: the safety net when the buyer closes the page early. */
    async webhook(raw: string, signature: string, requestId: string): Promise<{ handled: boolean }> {
      if (!cfg.webhookSecret || !same(signature, hmac(cfg.webhookSecret, raw).digest("hex"))) throw new HttpError(401, "bad_signature", "Invalid signature.");
      const msg = JSON.parse(raw) as { event?: string; payload?: { payment?: { entity?: Rec } } };
      const pay = msg.payload?.payment?.entity;
      if (!pay?.order_id) return { handled: false };
      const order = (await repo.get(ORDER, ownerId, oid(pay.order_id)).catch((e) => { if ((e as HttpError).status === 404) return null; throw e; })) as Rec | null;
      if (!order) return { handled: false }; // a payment for something else on the same account
      if (msg.event === "payment.captured" || msg.event === "order.paid") {
        if (pay.amount !== order.amountPaise || pay.currency !== "INR") return { handled: false };
        await markPaid(order.id, pay.id, requestId);
      } else if (msg.event === "payment.failed") await move(order.id, "failed", {}, requestId);
      else if (msg.event === "refund.processed" && Number(pay.amount_refunded) >= order.amountPaise) await move(order.id, "refunded", { refundedAt: now().toISOString() }, requestId);
      else return { handled: false };
      return { handled: true };
    },

    /** The full book for a paid order. Counts the download first, so many tabs can't pass the limit. */
    async download(link: string, requestId: string): Promise<{ order: Rec; book: Rec; chapters: Rec[] }> {
      const order = await orderFor(link);
      if (order.downloads >= MAX_DOWNLOADS) throw new HttpError(429, "download_limit", "This link has reached its download limit. Reply to your receipt email and we'll help.");
      const book = (await repo.get(ENTITIES.Ebook, ownerId, order.ebookId)) as Rec;
      const chapters = ((await repo.listAll(ENTITIES.EbookChapter, ownerId, { parentId: order.ebookId })) as Rec[]).filter((c) => c.status === "final").sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      for (let i = 0; ; i++) {
        const cur = i ? await orderFor(link) : order; // PDF and EPUB are often clicked together
        try { await repo.saveServerFields(ORDER, ctx(`${requestId}-${i}`), cur as never, { downloads: cur.downloads + 1, lastDownloadAt: now().toISOString() }, "order_downloaded"); break; }
        catch (e) { if ((e as HttpError).status !== 409 || i >= 4) throw e; }
      }
      return { order, book, chapters };
    },

    async resend(orderId: string, requestId: string) {
      const order = (await repo.get(ORDER, ownerId, orderId)) as Rec;
      if (order.status !== "paid") throw new HttpError(409, "not_paid", "Only paid orders have a download link.");
      return sendLink(order, requestId);
    },
  };
}
export type Store = ReturnType<typeof createStore>;
