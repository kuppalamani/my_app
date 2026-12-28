import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { ENTITIES, MAX_DOWNLOADS } from "@cloudops/core";
import { createRepo } from "../src/lib/repo.js";
import { memoryDoc } from "../src/lib/memory-doc.js";
import { createStore } from "../src/lib/store.js";

const OWNER = "owner-1", ctx = (r: string) => ({ ownerId: OWNER, actor: OWNER, requestId: r });
const sign = (k: string, d: string) => createHmac("sha256", k).update(d).digest("hex");
let repo: ReturnType<typeof createRepo>, store: ReturnType<typeof createStore>, mails: Array<{ to: string; text: string }>, sent: any[], payment: Record<string, unknown>, clock: Date, mailFails: boolean;

async function setup(over: { open?: boolean; status?: string } = {}) {
  repo = createRepo(memoryDoc() as never, "t"); mails = []; sent = []; clock = new Date("2026-12-28T10:00:00Z"); mailFails = false;
  payment = { id: "pay_1", order_id: "order_1", amount: 39900, currency: "INR", status: "captured" };
  store = createStore(repo, OWNER, {
    open: over.open ?? true, keyId: "rzp_test_x", keySecret: "key-secret", webhookSecret: "hook-secret", linkSecret: "l".repeat(40), origin: "https://learn.example.com", now: () => clock,
    email: async (m) => { if (mailFails) throw new Error("down"); mails.push(m); },
    fetch: (async (url: string, init?: RequestInit) => { if (init?.method === "POST") sent.push(JSON.parse(String(init.body))); return new Response(JSON.stringify(String(url).includes("/payments/") ? payment : { id: "order_1" })); }) as never,
  });
  const b = await repo.create(ENTITIES.Ebook, ctx("b"), { slug: "saa-guide", title: "SAA Guide", status: over.status ?? "published", priceInr: 499, discountPercent: 20, examGuideUrl: "https://aws.amazon.com/", examCheckedAt: "2026-12-20" });
  await repo.create(ENTITIES.EbookChapter, ctx("c"), { ebookId: b.id, title: "One", status: "final", body: "Hello" });
  await repo.setVisibility(ENTITIES.Ebook, ctx("v"), b.id as string, { visibility: "public", confirm: true });
}
const good = { orderId: "order_1", paymentId: "pay_1", signature: sign("key-secret", "order_1|pay_1") };
const hook = (event: string, entity: Record<string, unknown> = payment) => { const raw = JSON.stringify({ event, payload: { payment: { entity } } }); return store.webhook(raw, sign("hook-secret", raw), `h-${event}`); };
const order = () => repo.get(ENTITIES.BookOrder, OWNER, "rzp-order_1") as Promise<any>;

describe("eBook store", () => {
  beforeEach(() => setup());
  it("stays shut until it is opened and the book is finished", async () => {
    await setup({ open: false });
    await expect(store.createOrder("saa-guide", "a@example.com", "r")).rejects.toMatchObject({ status: 409 });
    await setup({ status: "ready" });
    await expect(store.createOrder("saa-guide", "a@example.com", "r")).rejects.toMatchObject({ status: 409 });
    expect(sent).toEqual([]);
  });
  it("charges the owner's price and gives the book after payment", async () => {
    const o = await store.createOrder("saa-guide", "a@example.com", "r1");
    expect(sent[0]).toMatchObject({ amount: 39900, currency: "INR" });
    expect(JSON.stringify(o)).not.toContain("secret");
    const r = await store.confirm(good, "r2");
    expect(r.status).toBe("paid");
    expect(mails).toHaveLength(1);
    const got = await store.download((r as { token: string }).token, "r3");
    expect(got.chapters.map((c) => c.title)).toEqual(["One"]);
    expect((await order()).downloads).toBe(1);
  });
  it("refuses forged, mismatched and uncaptured payments", async () => {
    await store.createOrder("saa-guide", "a@example.com", "r1");
    await expect(store.confirm({ ...good, signature: "0".repeat(64) }, "x")).rejects.toMatchObject({ code: "bad_signature" });
    payment.amount = 100;
    await expect(store.confirm(good, "x")).rejects.toMatchObject({ code: "payment_mismatch" });
    payment.amount = 39900; payment.status = "authorized";
    expect(await store.confirm(good, "x")).toEqual({ status: "pending" });
    expect((await order()).status).toBe("created");
    await expect(store.webhook("{}", "bad", "x")).rejects.toMatchObject({ status: 401 });
  });
  it("finishes a payment already in progress after the store is closed", async () => {
    await store.createOrder("saa-guide", "a@example.com", "r1");
    const shut = createStore(repo, OWNER, { open: false, keyId: "k", keySecret: "key-secret", webhookSecret: "h", linkSecret: "l".repeat(40), origin: "https://x.example", email: async () => {}, fetch: (async () => new Response(JSON.stringify(payment))) as never });
    expect((await shut.confirm(good, "r2")).status).toBe("paid");
  });
  it("sends one email when checkout and webhook arrive together", async () => {
    await store.createOrder("saa-guide", "a@example.com", "r1");
    await Promise.all([store.confirm(good, "r2"), hook("payment.captured"), hook("order.paid")]);
    expect(mails).toHaveLength(1);
    expect((await order()).status).toBe("paid");
  });
  it("keeps a payment when email is down, and can send again", async () => {
    await store.createOrder("saa-guide", "a@example.com", "r1");
    mailFails = true;
    await hook("payment.captured");
    expect(await order()).toMatchObject({ status: "paid" });
    expect((await order()).emailedAt).toBeUndefined();
    mailFails = false;
    await store.resend("rzp-order_1", "r4");
    expect(mails[0]!.text).toContain("https://learn.example.com/store/order?t=");
  });
  it("closes downloads after a full refund, but not a part refund", async () => {
    await store.createOrder("saa-guide", "a@example.com", "r1");
    const { token } = (await store.confirm(good, "r2")) as { token: string };
    await hook("refund.processed", { ...payment, amount_refunded: 100 });
    await store.orderFor(token);
    await hook("refund.processed", { ...payment, amount_refunded: 39900 });
    await expect(store.orderFor(token)).rejects.toMatchObject({ code: "not_paid" });
    await hook("payment.captured", payment); // a late repeat
    expect((await order()).status).toBe("refunded");
  });
  it("checks links: changed, expired and over the limit", async () => {
    await store.createOrder("saa-guide", "a@example.com", "r1");
    const { token } = (await store.confirm(good, "r2")) as { token: string };
    await expect(store.orderFor(`x${token}`)).rejects.toMatchObject({ code: "link_invalid" });
    await expect(store.orderFor("junk")).rejects.toMatchObject({ code: "link_invalid" });
    for (let i = 0; i < MAX_DOWNLOADS; i++) await store.download(token, `d${i}`);
    await expect(store.download(token, "over")).rejects.toMatchObject({ code: "download_limit" });
    clock = new Date("2027-03-01T00:00:00Z");
    await expect(store.orderFor(token)).rejects.toMatchObject({ code: "link_invalid" });
  });
  it("ignores payments for other things and is never public", async () => {
    expect(await hook("payment.captured", { ...payment, order_id: "order_other" })).toEqual({ handled: false });
    await store.createOrder("saa-guide", "a@example.com", "r1");
    expect(JSON.stringify(await repo.listPublic())).not.toContain("a@example.com");
  });
});
