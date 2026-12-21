import { beforeEach, describe, expect, it } from "vitest";
import { createRepo } from "../src/lib/repo.js";
import { makeOwnerHandler } from "../src/handlers/owner.js";
import { memoryDoc } from "../src/lib/memory-doc.js";

const OWNER = "owner-1";
let call: (m: string, p: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; body: any }>;
beforeEach(() => {
  const repo = createRepo(memoryDoc() as never, "t");
  const h = makeOwnerHandler(repo);
  call = async (m, p, body, headers = {}) => {
    const [path, qs] = p.split("?");
    const r = await h({ rawPath: path, queryStringParameters: Object.fromEntries(new URLSearchParams(qs ?? "")), headers, isBase64Encoded: false, body: body === undefined ? undefined : JSON.stringify(body),
      requestContext: { requestId: `r${Math.random()}`, http: { method: m }, authorizer: { jwt: { claims: { sub: OWNER, "cognito:groups": "[owner]" }, scopes: [] } } } } as never);
    return { status: r.statusCode!, body: JSON.parse(r.body as string) };
  };
});
const patch = (p: string, rec: { version: number }, body: unknown) => call("PATCH", p, body, { "if-match": String(rec.version) });

describe("creator studio", () => {
  it("creates 19 stages and blocks approval until compliance and rights are clean", async () => {
    const ch = (await call("POST", "/v1/creator-channels", { name: "Little Learners", platform: "youtube" })).body;
    const pip = (await call("POST", "/v1/characters", { channelId: ch.id, name: "Pip the Pangolin", rights: "rights_not_confirmed" })).body;
    const proj = (await call("POST", "/v1/content-projects", { channelId: ch.id, title: "Pip learns to share", characterIds: [pip.id] })).body;
    const steps = (await call("GET", `/v1/pipeline-steps?parentId=${proj.id}&limit=50`)).body.items;
    expect(steps).toHaveLength(19);
    const comp = steps.find((s: any) => s.stage === "compliance_review");
    expect(comp.checklist.length).toBeGreaterThanOrEqual(8);

    const blocked = await patch(`/v1/content-projects/${proj.id}`, proj, { stage: "approval" });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.message).toMatch(/Pip the Pangolin: Rights aren't confirmed yet. Finish the kids-content compliance checklist first./);
    expect((await patch(`/v1/content-projects/${proj.id}`, proj, { stage: "script" })).status).toBe(200);

    expect((await patch(`/v1/pipeline-steps/${comp.id}`, comp, { status: "done" })).status).toBe(422);
    const ticked = (await patch(`/v1/pipeline-steps/${comp.id}`, comp, { status: "done", checklist: comp.checklist.map((c: any) => ({ ...c, done: true })) })).body;
    expect(ticked.status).toBe("done");
    await patch(`/v1/characters/${pip.id}`, pip, { rights: "original" });
    const cur = (await call("GET", `/v1/content-projects/${proj.id}`)).body;
    expect((await patch(`/v1/content-projects/${proj.id}`, cur, { stage: "approval" })).status).toBe(200);
  });
  it("refuses a famous character without proof of rights", async () => {
    const ch = (await call("POST", "/v1/creator-channels", { name: "C", platform: "youtube" })).body;
    const r = await call("POST", "/v1/characters", { channelId: ch.id, name: "Peppa Pig", rights: "original" });
    expect(r.status).toBe(422);
    expect(r.body.error.message).toMatch(/well-known character/);
    expect((await call("POST", "/v1/characters", { channelId: ch.id, name: "Peppa Pig", rights: "licensed", rightsConfirmed: true, rightsEvidence: "Licence agreement on file" })).status).toBe(201);
  });
  it("deletes a project's stages with it", async () => {
    const ch = (await call("POST", "/v1/creator-channels", { name: "C", platform: "youtube" })).body;
    const p = (await call("POST", "/v1/content-projects", { channelId: ch.id, title: "T" })).body;
    await call("DELETE", `/v1/content-projects/${p.id}`);
    expect((await call("GET", `/v1/pipeline-steps?parentId=${p.id}&limit=50`)).body.items).toHaveLength(0);
  });
});

describe("social studio", () => {
  it("validates posts and records manual publishing", async () => {
    const a = (await call("POST", "/v1/social-accounts", { platform: "linkedin", handle: "me", purpose: "cloud_devops" })).body;
    const bad = await call("POST", "/v1/social-posts", { platform: "linkedin", accountId: a.id, postType: "text", caption: "", status: "scheduled" });
    expect(bad.status).toBe(422);
    const post = (await call("POST", "/v1/social-posts", { platform: "linkedin", accountId: a.id, postType: "text", caption: "Three lessons from on-call", hashtags: ["SRE"], status: "approved" })).body;
    const pub = await patch(`/v1/social-posts/${post.id}`, post, { status: "published", publishedAt: "2026-12-20T10:00:00.000Z", publishedUrl: "https://www.linkedin.com/feed/update/123" });
    expect(pub.status).toBe(200);
    expect(pub.body.status).toBe("published");
  });
});
