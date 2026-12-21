import { beforeEach, describe, expect, it } from "vitest";
import { ENTITIES } from "@cloudops/core";
import { createRepo } from "../src/lib/repo.js";
import { createNotifier } from "../src/lib/notifier.js";
import { makeOwnerHandler } from "../src/handlers/owner.js";
import { createLearning } from "../src/lib/learning.js";
import { memoryDoc } from "../src/lib/memory-doc.js";
import { createWhatsApp, parseWhatsAppSecret, WhatsAppError, type WhatsAppSender } from "../src/lib/whatsapp.js";

const OWNER = "owner-1";
const ctx = { ownerId: OWNER, actor: OWNER, requestId: "seed" };
const ist = (d: string, t: string) => new Date(`${d}T${t}:00+05:30`);
let repo: ReturnType<typeof createRepo>;
let now: Date;
let sent: Array<{ to: string; template: string; params: string[] }>;
let failWith: Error | null;
const sender: WhatsAppSender = {
  async sendTemplate(to, template, params) {
    if (failWith) throw failWith;
    sent.push({ to, template, params });
    return { messageId: `wamid.${sent.length}` };
  },
};
let connected: boolean;
const make = () => createNotifier(repo, { sender: async () => (connected ? sender : null), now: () => now });
const logs = async () => (await repo.listAll(ENTITIES.NotificationLog, OWNER)).sort((a, b) => String(a.idempotencyKey).localeCompare(String(b.idempotencyKey)));

beforeEach(async () => {
  repo = createRepo(memoryDoc() as never, "t");
  sent = []; failWith = null; connected = true;
  now = ist("2026-12-11", "21:02");
  await repo.create(ENTITIES.RosterShift, ctx, { date: "2026-12-12", status: "working", shift: "night", startTime: "22:00", endTime: "07:00" });
  await repo.create(ENTITIES.Task, ctx, { title: "Gym", dueDate: "2026-12-12", dueTime: "17:30" });
});
const prefs = (extra: Record<string, unknown> = {}) =>
  repo.create(ENTITIES.NotificationPreference, ctx, { whatsappNumber: "+919800000000", whatsappOptInAt: "2026-12-11T10:00:00.000Z", ...extra });

describe("notifier", () => {
  it("logs but doesn't send until a number and opt-in are saved", async () => {
    const r = await make().run(OWNER, "r1");
    expect(r).toMatchObject({ due: 1, suppressed: 1, sent: 0 });
    const [l] = await logs();
    expect(l).toMatchObject({ status: "suppressed", idempotencyKey: "briefing:2026-12-12" });
    expect(l!.message).toBe("Your schedule for Sat, 12 Dec. Shift: Night shift 22:00–07:00. Plans: 17:30 Gym. Have a good day.");
    expect(sent).toEqual([]);
  });

  it("logs 'not connected' when no WhatsApp credentials are stored", async () => {
    await prefs(); connected = false;
    await make().run(OWNER, "r1");
    expect((await logs())[0]).toMatchObject({ status: "suppressed", failureReason: expect.stringMatching(/isn't connected/) });
  });

  it("sends each message exactly once across overlapping runs", async () => {
    await prefs();
    const n = make();
    expect(await n.run(OWNER, "r1")).toMatchObject({ sent: 1 });
    now = ist("2026-12-11", "21:07");
    expect(await n.run(OWNER, "r2")).toMatchObject({ sent: 0, skipped: 1 });
    expect(sent).toEqual([{ to: "+919800000000", template: "daily_briefing", params: ["Sat, 12 Dec", "Night shift 22:00–07:00", "17:30 Gym"] }]);
    expect((await logs())[0]).toMatchObject({ status: "sent", providerMessageId: "wamid.1", attempts: 1 });
  });

  it("sends plan and shift reminders at their times", async () => {
    await prefs({ briefingEnabled: false });
    now = ist("2026-12-12", "17:01");
    await make().run(OWNER, "r1");
    now = ist("2026-12-12", "21:00");
    await make().run(OWNER, "r2");
    expect(sent.map((s) => s.params)).toEqual([["Gym", "17:30 today"], ["Your night shift (22:00–07:00)", "22:00 today"]]);
  });

  it("retries temporary failures but not permanent ones", async () => {
    await prefs();
    failWith = new WhatsAppError(503, undefined, "Service unavailable", true);
    await make().run(OWNER, "r1");
    expect((await logs())[0]).toMatchObject({ status: "failed", attempts: 1 });
    failWith = null; now = ist("2026-12-11", "21:07");
    await make().run(OWNER, "r2");
    expect((await logs())[0]).toMatchObject({ status: "sent", attempts: 2 });

    // A permanent error (for example an unapproved template) is not retried.
    await repo.create(ENTITIES.Task, ctx, { title: "Dentist", dueDate: "2026-12-12", dueTime: "11:00", remindBeforeMinutes: 60 });
    failWith = new WhatsAppError(400, 132001, "Template name does not exist", false);
    now = ist("2026-12-12", "10:00");
    await make().run(OWNER, "r3");
    failWith = null; now = ist("2026-12-12", "10:05");
    await make().run(OWNER, "r4");
    const dentist = (await logs()).find((l) => String(l.idempotencyKey).startsWith("plan:"))!;
    expect(dentist).toMatchObject({ status: "failed", attempts: 1, failureReason: "Template name does not exist" });
  });

  it("respects the daily limit", async () => {
    await prefs({ dailyLimit: 1, briefingEnabled: false });
    for (const t of ["17:00", "17:10"]) await repo.create(ENTITIES.Task, ctx, { title: `Plan ${t}`, dueDate: "2026-12-12", dueTime: t, remindBeforeMinutes: 1 });
    now = ist("2026-12-12", "17:15");
    const r = await make().run(OWNER, "r1");
    expect(r).toMatchObject({ due: 3, sent: 1, suppressed: 2 }); // the Gym reminder is due too
  });

  it("does nothing when paused", async () => {
    await prefs({ paused: true });
    expect(await make().run(OWNER, "r1")).toMatchObject({ due: 0 });
  });
});

describe("notification routes", () => {
  it("shows status, upcoming messages and sends a test", async () => {
    await prefs();
    const h = makeOwnerHandler(repo, createLearning(repo), make());
    const call = async (m: string, p: string) => {
      const r = await h({ rawPath: p, headers: {}, isBase64Encoded: false, requestContext: { requestId: "x", http: { method: m }, authorizer: { jwt: { claims: { sub: OWNER, "cognito:groups": "[owner]" }, scopes: [] } } } } as never);
      return { status: r.statusCode, body: JSON.parse(r.body as string) };
    };
    expect((await call("GET", "/v1/notifications/status")).body).toEqual({ connected: true, number: "+91••••••000", optedIn: true, paused: false, hasSettings: true });
    now = ist("2026-12-11", "12:00");
    const up = (await call("GET", "/v1/notifications/upcoming")).body.items;
    expect(up.map((i: { key: string }) => i.key.replace(/^plan:[^:]+:/, "plan:"))).toEqual([
      "briefing:2026-12-12", "plan:2026-12-12T17:30", "roster:2026-12-14", "briefing:2026-12-13", "shift:2026-12-12:22:00",
    ]);
    const t = (await call("POST", "/v1/notifications/test")).body;
    expect(t).toMatchObject({ result: "sent", status: "sent" });
    expect(sent).toHaveLength(1);
  });
});

describe("WhatsApp client", () => {
  it("sends a template message in Meta's format", async () => {
    let req: { url: string; init: RequestInit } | undefined;
    const fake = (async (url: string, init: RequestInit) => { req = { url, init }; return new Response(JSON.stringify({ messages: [{ id: "wamid.X" }] }), { status: 200 }); }) as unknown as typeof fetch;
    const wa = createWhatsApp({ token: "T", phoneNumberId: "123" }, fake);
    expect(await wa.sendTemplate("+919800000000", "reminder", ["Gym", "17:30 today"])).toEqual({ messageId: "wamid.X" });
    expect(req!.url).toBe("https://graph.facebook.com/v23.0/123/messages");
    expect((req!.init.headers as Record<string, string>).authorization).toBe("Bearer T");
    expect(JSON.parse(String(req!.init.body))).toEqual({
      messaging_product: "whatsapp", to: "919800000000", type: "template",
      template: { name: "reminder", language: { code: "en" }, components: [{ type: "body", parameters: [{ type: "text", text: "Gym" }, { type: "text", text: "17:30 today" }] }] },
    });
  });
  it("marks rate limits and server errors as retryable, others not", async () => {
    const respond = (status: number) => (async () => new Response(JSON.stringify({ error: { message: "nope", code: 1 } }), { status })) as unknown as typeof fetch;
    await expect(createWhatsApp({ token: "T", phoneNumberId: "1" }, respond(429)).sendTemplate("+1", "reminder", [])).rejects.toMatchObject({ retryable: true });
    await expect(createWhatsApp({ token: "T", phoneNumberId: "1" }, respond(400)).sendTemplate("+1", "reminder", [])).rejects.toMatchObject({ retryable: false, message: "nope" });
  });
  it("reads the secret only when it's complete", () => {
    expect(parseWhatsAppSecret(undefined)).toBeNull();
    expect(parseWhatsAppSecret("not json")).toBeNull();
    expect(parseWhatsAppSecret('{"token":"T"}')).toBeNull();
    expect(parseWhatsAppSecret('{"token":"T","phoneNumberId":"1"}')).toEqual({ token: "T", phoneNumberId: "1" });
  });
});
