import { beforeEach, describe, expect, it } from "vitest";
import { createRepo } from "../src/lib/repo.js";
import { makeOwnerHandler } from "../src/handlers/owner.js";
import { memoryDoc } from "../src/lib/memory-doc.js";

const OWNER = "owner-1";
let repo: ReturnType<typeof createRepo>;
let call: (m: string, p: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; body: any }>;
beforeEach(() => {
  repo = createRepo(memoryDoc() as never, "t");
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
