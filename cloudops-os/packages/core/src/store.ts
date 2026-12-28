import { claimIssues, effectivePrice } from "./ebooks.js";

/** Store rules shared by the shop pages, the checkout and the owner's orders page. */
export const ORDER_STATUSES = ["created", "paid", "refunded", "failed"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = { created: "Not paid", paid: "Paid", refunded: "Refunded", failed: "Payment failed" };
/** Downloads allowed for one order, so a shared link can't serve everyone. */
export const MAX_DOWNLOADS = 20;

interface SaleBook { status?: string; visibility?: string; visibilityApprovedAt?: string | null; priceInr?: number; discountPercent?: number; discountEnds?: string; title?: string; description?: string; archived?: boolean; [k: string]: unknown }
interface SaleChapter { status?: string; kind?: string; title?: string; body?: string; questions?: Array<{ prompt?: string; explanation?: string; options?: Array<{ correct?: boolean }> }>; [k: string]: unknown }

/** Everything that stops a book being sold. Empty means it can be bought. */
export function saleIssues(b: SaleBook, chapters: SaleChapter[], today = new Date()): string[] {
  const out: string[] = [];
  if (b.archived || b.visibility !== "public" || !b.visibilityApprovedAt) out.push("Show the book in the store.");
  if (b.status !== "published") out.push("Set the book's status to Published.");
  const price = effectivePrice(b.priceInr, b.discountPercent, b.discountEnds, today);
  if (!price || price < 1) out.push("Set a price in rupees.");
  if (!chapters.length) out.push("Add chapters.");
  const open = chapters.filter((c) => c.status !== "final").length;
  if (open) out.push(`Mark every chapter as final (${open} left).`);
  const qs = chapters.flatMap((c) => c.questions ?? []);
  const unanswered = qs.filter((q) => !q.options?.some((o) => o.correct) || !q.explanation?.trim()).length;
  if (unanswered) out.push(`${unanswered} question${unanswered === 1 ? " needs" : "s need"} an answer and an explanation.`);
  if (chapters.some((c) => c.kind === "mock" && !c.questions?.length)) out.push("The mock exam has no questions.");
  out.push(...claimIssues(chapters.map((c) => c.body ?? "").join("\n")));
  return [...new Set(out)];
}

/** Amount to charge, in paise. The browser never sends a price. */
export function orderAmountPaise(b: SaleBook, today = new Date()): number {
  const p = effectivePrice(b.priceInr, b.discountPercent, b.discountEnds, today);
  if (!p || p < 1) throw new Error("This book has no price.");
  return p * 100;
}

/** Allowed status changes. A refund is final, and late "failed" messages never undo a payment. */
export function nextOrderStatus(cur: OrderStatus, event: "paid" | "failed" | "refunded"): OrderStatus {
  if (cur === "refunded") return "refunded";
  if (event === "refunded") return "refunded";
  if (event === "paid") return "paid";
  return cur === "paid" ? "paid" : "failed";
}
