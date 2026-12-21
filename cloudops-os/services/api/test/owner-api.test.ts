import { beforeEach, describe, expect, it } from "vitest";
import { createRepo } from "../src/lib/repo.js";
import { makeOwnerHandler } from "../src/handlers/owner.js";
import { memoryDoc } from "../src/lib/memory-doc.js";

const OWNER = "owner-sub-1";
function ev(method: string, path: string, opts: { body?: unknown; groups?: string; sub?: string | null; headers?: Record<string, string> } = {}) {
  const claims = opts.sub === null ? undefined : { sub: opts.sub ?? OWNER, "cognito:groups": opts.groups ?? "[owner]" };
  return {
    rawPath: path,
    headers: opts.headers ?? {},
    queryStringParameters: undefined,
    isBase64Encoded: false,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    requestContext: { requestId: `req-${Math.random().toString(36).slice(2, 10)}`, http: { method }, authorizer: claims ? { jwt: { claims, scopes: [] } } : undefined },
  } as any;
}
const body = (r: any) => JSON.parse(r.body);

let db: ReturnType<typeof memoryDoc>;
let handler: ReturnType<typeof makeOwnerHandler>;
beforeEach(() => {
  db = memoryDoc();
  handler = makeOwnerHandler(createRepo(db as any, "t"));
});

describe("authorization", () => {
  it("rejects requests without verified claims", async () => {
    expect((await handler(ev("GET", "/v1/goals", { sub: null }))).statusCode).toBe(401);
  });
  it("rejects authenticated users outside the owner group", async () => {
    expect((await handler(ev("GET", "/v1/goals", { groups: "[recruiter]" }))).statusCode).toBe(403);
  });
  it("isolates owners from each other", async () => {
    const created = body(await handler(ev("POST", "/v1/goals", { body: { title: "Learn Terraform", category: "learning" } })));
    const other = await handler(ev("GET", `/v1/goals/${created.id}`, { sub: "someone-else" }));
    expect(other.statusCode).toBe(404);
  });
});

describe("CRUD", () => {
  it("creates, lists, updates with optimistic locking, archives and soft-deletes", async () => {
    const created = body(await handler(ev("POST", "/v1/goals", { body: { title: "Learn Docker", category: "learning" } })));
    expect(created.visibility).toBe("private");
    expect(created.version).toBe(1);

    const list = body(await handler(ev("GET", "/v1/goals")));
    expect(list.items).toHaveLength(1);

    const stale = await handler(ev("PATCH", `/v1/goals/${created.id}`, { body: { status: "in_progress" }, headers: { "if-match": "7" } }));
    expect(stale.statusCode).toBe(409);
    const ok = body(await handler(ev("PATCH", `/v1/goals/${created.id}`, { body: { status: "in_progress" }, headers: { "if-match": "1" } })));
    expect(ok.status).toBe("in_progress");
    expect(ok.title).toBe("Learn Docker");

    await handler(ev("POST", `/v1/goals/${created.id}/archive`));
    expect(body(await handler(ev("GET", "/v1/goals"))).items).toHaveLength(0);

    expect((await handler(ev("DELETE", `/v1/goals/${created.id}`))).statusCode).toBe(200);
    expect((await handler(ev("GET", `/v1/goals/${created.id}`))).statusCode).toBe(404);
  });

  it("returns field-level validation errors", async () => {
    const r = await handler(ev("POST", "/v1/goals", { body: { title: "", category: "nope" } }));
    expect(r.statusCode).toBe(422);
    expect(body(r).error.details.map((d: any) => d.field)).toEqual(expect.arrayContaining(["title", "category"]));
  });

  it("blocks unconfirmed rights for licensed characters", async () => {
    // "Rights not confirmed" may be saved (it blocks the character's videos from approval); a licence claim needs confirmation.
    const draft = await handler(ev("POST", "/v1/characters", { body: { channelId: "c1", name: "Borrowed Bear", rights: "rights_not_confirmed" } }));
    expect(draft.statusCode).toBe(201);
    const r = await handler(ev("POST", "/v1/characters", { body: { channelId: "c1", name: "Borrowed Bear", rights: "licensed" } }));
    expect(r.statusCode).toBe(422);
  });
});

describe("public visibility safety", () => {
  const publicItems = () => [...db.store.values()].filter((i) => i.PK === "PUBLIC");

  it("ignores client attempts to self-publish or set system fields on create", async () => {
    const r = await handler(ev("POST", "/v1/achievements", {
      body: { title: "x", date: "2026-01-01", category: "cost", description: "d", visibility: "public", visibilityApprovedAt: "2026-01-01T00:00:00Z" },
    }));
    expect(r.statusCode).toBe(422); // strict schema rejects visibilityApprovedAt
    const r2 = body(await handler(ev("POST", "/v1/achievements", { body: { title: "x", date: "2026-01-01", category: "cost", description: "d", visibility: "public" } })));
    expect(r2.visibility).toBe("private");
    expect(publicItems()).toHaveLength(0);
  });

  it("requires the approval endpoint and explicit confirmation to publish", async () => {
    const a = body(await handler(ev("POST", "/v1/achievements", { body: { title: "Cut API calls", date: "2026-01-01", category: "cost", description: "Caching layer", metricValue: "412k/day", sanitizedValue: "~40% fewer calls" } })));
    expect((await handler(ev("PATCH", `/v1/achievements/${a.id}`, { body: { visibility: "public" }, headers: { "if-match": "1" } }))).statusCode).toBe(422);
    expect((await handler(ev("POST", `/v1/achievements/${a.id}/visibility`, { body: { visibility: "public_sanitized" } }))).statusCode).toBe(422);

    await handler(ev("POST", `/v1/achievements/${a.id}/visibility`, { body: { visibility: "public_sanitized", confirm: true } }));
    const pub = publicItems();
    expect(pub).toHaveLength(1);
    expect(pub[0]).not.toHaveProperty("metricValue");
    expect(pub[0]).not.toHaveProperty("ownerId");
    expect(pub[0].sanitizedValue).toBe("~40% fewer calls");

    // Withdrawing removes the projection in the same transaction.
    await handler(ev("POST", `/v1/achievements/${a.id}/visibility`, { body: { visibility: "private" } }));
    expect(publicItems()).toHaveLength(0);
  });

  it("refuses to publish private-by-design entities", async () => {
    const s = body(await handler(ev("POST", "/v1/roster", { body: { date: "2026-03-02", shift: "night" } })));
    const r = await handler(ev("POST", `/v1/roster/${s.id}/visibility`, { body: { visibility: "public", confirm: true } }));
    expect(r.statusCode).toBe(422);
    expect(publicItems()).toHaveLength(0);
  });

  it("withdraws the public projection when a published record is deleted", async () => {
    const p = body(await handler(ev("POST", "/v1/projects", { body: { slug: "finops", title: "FinOps", tagline: "t" } })));
    await handler(ev("POST", `/v1/projects/${p.id}/visibility`, { body: { visibility: "public", confirm: true } }));
    expect(publicItems()).toHaveLength(1);
    await handler(ev("DELETE", `/v1/projects/${p.id}`));
    expect(publicItems()).toHaveLength(0);
  });
});
