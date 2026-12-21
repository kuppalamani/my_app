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
const base = { title: "Ops dashboard", slug: "ops-dashboard", tagline: "A dashboard for API usage" };

describe("projects", () => {
  it("keeps project addresses unique", async () => {
    const a = (await call("POST", "/v1/projects", base)).body;
    const dup = await call("POST", "/v1/projects", { ...base, title: "Other" });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("slug_taken");
    const b = (await call("POST", "/v1/projects", { ...base, slug: "other" })).body;
    expect((await call("PATCH", `/v1/projects/${b.id}`, { slug: "ops-dashboard" }, { "if-match": String(b.version) })).status).toBe(409);
    expect((await call("PATCH", `/v1/projects/${a.id}`, { slug: "ops-dashboard", tagline: "Same slug, same project" }, { "if-match": String(a.version) })).status).toBe(200);
  });

  it("refuses to publish, or save while public, text with a key or account ARN", async () => {
    const p = (await call("POST", "/v1/projects", { ...base, caseStudy: { security: "Role arn:aws:iam::123456789012:role/Ops" } })).body;
    const pub = await call("POST", `/v1/projects/${p.id}/visibility`, { visibility: "public", confirm: true });
    expect(pub.status).toBe(422);
    expect(pub.body.error.message).toMatch(/ARN with an AWS account ID in caseStudy.security/);

    const clean = (await call("PATCH", `/v1/projects/${p.id}`, { caseStudy: { security: "Least-privilege IAM roles per function." } }, { "if-match": String(p.version) })).body;
    const ok = await call("POST", `/v1/projects/${clean.id}/visibility`, { visibility: "public", confirm: true });
    expect(ok.status).toBe(200);
    const leak = await call("PATCH", `/v1/projects/${p.id}`, { tagline: "key AKIAABCDEFGHIJKLMNOP" }, { "if-match": String(ok.body.version) });
    expect(leak.status).toBe(422);
    expect(JSON.stringify(await repo.listPublic())).not.toContain("AKIA");
  });

  it("removes milestones with their project and withdraws it from the portfolio", async () => {
    const p = (await call("POST", "/v1/projects", base)).body;
    await call("POST", "/v1/project-milestones", { projectId: p.id, title: "Ship v1" });
    await call("POST", `/v1/projects/${p.id}/visibility`, { visibility: "public", confirm: true });
    expect(JSON.stringify(await repo.listPublic())).toContain("Ops dashboard");
    expect((await call("DELETE", `/v1/projects/${p.id}`)).status).toBe(200);
    expect((await call("GET", `/v1/project-milestones?parentId=${p.id}`)).body.items).toHaveLength(0);
    expect(JSON.stringify(await repo.listPublic())).not.toContain("Ops dashboard");
  });
});
