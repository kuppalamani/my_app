import { beforeEach, describe, expect, it } from "vitest";
import { createRepo } from "../src/lib/repo.js";
import { makeOwnerHandler } from "../src/handlers/owner.js";
import { memoryDoc } from "../src/lib/memory-doc.js";
import { makePublicHandler } from "../src/api/public-api.js";

const OWNER = "owner-1";
let repo: ReturnType<typeof createRepo>;
let doc: ReturnType<typeof memoryDoc>;
let call: (m: string, p: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; body: any }>;
beforeEach(() => {
  doc = memoryDoc();
  repo = createRepo(doc as never, "t");
  const h = makeOwnerHandler(repo);
  call = async (m, p, body, headers = {}) => {
    const [path, qs] = p.split("?");
    const r = await h({ rawPath: path, queryStringParameters: Object.fromEntries(new URLSearchParams(qs ?? "")), headers, isBase64Encoded: false, body: body === undefined ? undefined : JSON.stringify(body),
      requestContext: { requestId: `r${Math.random()}`, http: { method: m }, authorizer: { jwt: { claims: { sub: OWNER, "cognito:groups": "[owner]" }, scopes: [] } } } } as never);
    return { status: r.statusCode!, body: JSON.parse(r.body as string) };
  };
});
const item = { brand: "cloud", title: "NAT gateway bill", platform: "youtube", category: "aws", script: "SECRET-SCRIPT", aiPrompt: "SECRET-PROMPT", research: "SECRET-RESEARCH", notes: "SECRET-NOTE", metrics: { views: 4242 } };
const pub = (e: string, id: string, visibility = "public") => call("POST", `/v1/${e}/${id}/visibility`, { visibility, confirm: true });

describe("brand content pipeline", () => {
  it("refuses to mix brands", async () => {
    expect((await call("POST", "/v1/content-items", { ...item, brand: "kids" })).status).toBe(422);
    expect((await call("POST", "/v1/content-items", { ...item, category: "moral_story" })).status).toBe(422);
  });

  it("keeps unpublished work off the public pages", async () => {
    const c = (await call("POST", "/v1/content-items", item)).body;
    expect((await pub("content-items", c.id)).status).toBe(422);
    expect(await repo.listPublic()).toHaveLength(0);
  });

  it("publishes only the public card, and takes it down again", async () => {
    const c = (await call("POST", "/v1/content-items", { ...item, stage: "published", publishedUrl: "https://youtu.be/x", publishDate: "2026-12-20" })).body;
    const ok = await pub("content-items", c.id);
    expect(ok.status).toBe(200);
    const text = JSON.stringify(await repo.listPublic());
    expect(text).toContain("NAT gateway bill");
    for (const s of ["SECRET-", "4242", "metrics", "notes"]) expect(text).not.toContain(s);
    // Edits flow through, still without private fields.
    await call("PATCH", `/v1/content-items/${c.id}`, { title: "NAT gateway bill, fixed", script: "SECRET-2" }, { "if-match": String(ok.body.version) });
    const after = JSON.stringify(await repo.listPublic());
    expect(after).toContain("fixed");
    expect(after).not.toContain("SECRET-2");
    // Moving it back out of Published while public is refused.
    const cur = (await call("GET", `/v1/content-items/${c.id}`)).body;
    expect((await call("PATCH", `/v1/content-items/${c.id}`, { stage: "editing" }, { "if-match": String(cur.version) })).status).toBe(422);
    await pub("content-items", c.id, "private");
    expect(await repo.listPublic()).toHaveLength(0);
  });

  it("never shows brand setup progress or posting days", async () => {
    const b = (await call("POST", "/v1/brands", { key: "kids", name: "Kids Studio", setupDone: ["yt_channel"], postingDays: [2], notes: "SECRET-NOTE" })).body;
    expect((await pub("brands", b.id)).status).toBe(200);
    const text = JSON.stringify(await repo.listPublic());
    expect(text).toContain("Kids Studio");
    for (const s of ["setupDone", "postingDays", "SECRET-"]) expect(text).not.toContain(s);
  });
});

describe("academy records", () => {
  it("keeps drafts private and refuses reserved lesson addresses", async () => {
    const q = (await call("POST", "/v1/quiz-questions", { prompt: "2+2?", service: "Math", options: [{ id: "a", text: "4", correct: true, why: "W" }, { id: "b", text: "5" }] })).body;
    expect(await repo.listPublic()).toHaveLength(0);
    expect((await pub("quiz-questions", q.id)).status).toBe(200);
    expect(JSON.stringify(await repo.listPublic())).toContain("2+2?");
    expect((await call("POST", "/v1/academy-lessons", { slug: "quiz", title: "Q", domain: "aws", service: "X" })).status).toBe(422);
  });
  it("refuses a question with no correct answer", async () => {
    expect((await call("POST", "/v1/quiz-questions", { prompt: "?", service: "X", options: [{ id: "a", text: "1" }, { id: "b", text: "2" }] })).status).toBe(422);
  });
  it("refuses a lab scenario without a marked root cause", async () => {
    expect((await call("POST", "/v1/lab-scenarios", { slug: "x", title: "X", rootCauses: [{ cause: "a" }, { cause: "b" }] })).status).toBe(422);
  });
});

describe("open public endpoint", () => {
  it("never returns quiz answers or lab solutions", async () => {
    const q = (await call("POST", "/v1/quiz-questions", { prompt: "Pick", service: "X", explanation: "SECRET-EXPLAIN", options: [{ id: "a", text: "A", correct: true, why: "SECRET-WHY" }, { id: "b", text: "B" }] })).body;
    await pub("quiz-questions", q.id);
    const l = (await call("POST", "/v1/lab-scenarios", { slug: "s", title: "S", rca: "SECRET-RCA", rootCauses: [{ cause: "c1", correct: true, why: "SECRET-W" }, { cause: "c2" }] })).body;
    await pub("lab-scenarios", l.id);
    const h = makePublicHandler(doc as never, "t", { turnstileSecret: async () => undefined });
    const r = await h({ routeKey: "GET /public/portfolio", headers: {}, isBase64Encoded: false, requestContext: { requestId: "x", http: { method: "GET", sourceIp: "1.1.1.1" } } } as never);
    const body = String((r as { body: string }).body);
    expect(body).toContain("Pick");
    for (const s of ["SECRET-", '"correct"', "rootCauses"]) expect(body).not.toContain(s);
  });
});

describe("ebooks", () => {
  const book = { slug: "saa-guide", title: "SAA guide", cert: "saa", examGuideUrl: "https://aws.amazon.com/certification/", examCheckedAt: new Date().toISOString().slice(0, 10) };
  it("keeps chapters private unless made a sample, and deletes them with the book", async () => {
    const b = (await call("POST", "/v1/ebooks", { ...book, status: "ready", description: "SECRET-DRAFT-NOTE? no" })).body;
    const c1 = (await call("POST", "/v1/ebook-chapters", { ebookId: b.id, title: "Sample chapter", body: "free text" })).body;
    await call("POST", "/v1/ebook-chapters", { ebookId: b.id, title: "Paid chapter", body: "SECRET-PAID" });
    expect((await pub("ebooks", b.id)).status).toBe(200);
    expect((await pub("ebook-chapters", c1.id)).status).toBe(200);
    const text = JSON.stringify(await repo.listPublic());
    expect(text).toContain("Sample chapter");
    expect(text).not.toContain("SECRET-PAID");
    expect((await call("DELETE", `/v1/ebooks/${b.id}`)).status).toBe(200);
    expect(await repo.listPublic()).toHaveLength(0);
    expect((await call("GET", `/v1/ebook-chapters?parentId=${b.id}`)).body.items).toHaveLength(0);
  });
  it("refuses store wording that promises a pass or claims endorsement", async () => {
    const b = (await call("POST", "/v1/ebooks", { ...book, status: "ready", description: "Guaranteed pass, endorsed by AWS." })).body;
    const r = await pub("ebooks", b.id);
    expect(r.status).toBe(422);
    expect(r.body.error.message).toMatch(/pass guarantee/);
  });
  it("refuses a book that is still being written", async () => {
    const b = (await call("POST", "/v1/ebooks", { ...book, status: "writing" })).body;
    expect((await pub("ebooks", b.id)).status).toBe(422);
  });
});
