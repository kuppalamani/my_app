import { beforeEach, describe, expect, it } from "vitest";
import { createRepo } from "../src/lib/repo.js";
import { makeOwnerHandler } from "../src/handlers/owner.js";
import { memoryDoc } from "../src/lib/memory-doc.js";

const OWNER = "owner-1";
function ev(method: string, path: string, opts: { body?: unknown; sub?: string } = {}) {
  return {
    rawPath: path, headers: {}, isBase64Encoded: false,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    requestContext: { requestId: `req-${Math.random().toString(36).slice(2, 10)}`, http: { method }, authorizer: { jwt: { claims: { sub: opts.sub ?? OWNER, "cognito:groups": "[owner]" }, scopes: [] } } },
  } as any;
}
let db: ReturnType<typeof memoryDoc>;
let repo: ReturnType<typeof createRepo>;
let call: (m: string, p: string, o?: { body?: unknown; sub?: string }) => Promise<{ status: number; body: any }>;
beforeEach(() => {
  db = memoryDoc();
  repo = createRepo(db as any, "t");
  const h = makeOwnerHandler(repo);
  call = async (m, p, o) => { const r = await h(ev(m, p, o)); return { status: r.statusCode!, body: JSON.parse(r.body as string) }; };
});

const CSV = "Date,Shift,Start,End\n2026-12-14,Morning,,\n2026-12-15,Night,,\n2026-12-16,WO,,";

describe("roster CSV import", () => {
  it("previews without writing, then applies", async () => {
    const pre = await call("POST", "/v1/roster/import", { body: { csv: CSV } });
    expect(pre.status).toBe(200);
    expect(pre.body).toMatchObject({ applied: false, errors: [], summary: { create: 3, update: 0, unchanged: 0 } });
    expect((await call("GET", "/v1/roster")).body.items).toHaveLength(0);

    const done = await call("POST", "/v1/roster/import", { body: { csv: CSV, apply: true } });
    expect(done.body).toMatchObject({ applied: true, summary: { create: 3 } });
    const items = (await call("GET", "/v1/roster")).body.items;
    expect(items).toHaveLength(3);
    expect(items.find((i: any) => i.date === "2026-12-15")).toMatchObject({ shift: "night", startTime: "22:00", endTime: "07:00", source: "csv" });
  });

  it("updates existing days in place and drops stale times", async () => {
    await call("POST", "/v1/roster/import", { body: { csv: CSV, apply: true } });
    const again = await call("POST", "/v1/roster/import", { body: { csv: "Date,Shift\n2026-12-14,Morning\n2026-12-15,Leave\n2026-12-17,General", apply: true } });
    expect(again.body.summary).toEqual({ create: 1, update: 1, unchanged: 1 });
    const items = (await call("GET", "/v1/roster")).body.items;
    expect(items).toHaveLength(4);
    const leave = items.find((i: any) => i.date === "2026-12-15");
    expect(leave.status).toBe("leave");
    expect(leave.startTime).toBeUndefined();
    expect(leave.shift).toBeUndefined();
  });

  it("refuses to apply a file with bad rows, and reports them in preview", async () => {
    const bad = "Date,Shift\n2026-12-14,Morning\nnope,Morning";
    const pre = await call("POST", "/v1/roster/import", { body: { csv: bad } });
    expect(pre.body.errors).toEqual([{ line: 3, message: expect.stringMatching(/isn't a date/) }]);
    const r = await call("POST", "/v1/roster/import", { body: { csv: bad, apply: true } });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe("roster_csv_invalid");
    expect((await call("GET", "/v1/roster")).body.items).toHaveLength(0);
  });

  it("validates the body and keeps owners apart", async () => {
    expect((await call("POST", "/v1/roster/import", { body: { csv: "" } })).status).toBe(422);
    expect((await call("POST", "/v1/roster/import", { body: { csv: CSV, extra: 1 } })).status).toBe(422);
    await call("POST", "/v1/roster/import", { body: { csv: CSV, apply: true } });
    const other = await call("POST", "/v1/roster/import", { body: { csv: CSV }, sub: "owner-2" });
    expect(other.body.summary.create).toBe(3);
  });
});

describe("work records and achievements stay private unless approved", () => {
  it("publishes a work record only as a sanitized summary", async () => {
    const w = (await call("POST", "/v1/work-records", { body: {
      title: "Restored sync after IdP token expiry", date: "2026-12-10", category: "incident", description: "Customer sync failing",
      rootCause: "Expired client secret at tenant X", actionsTaken: "Rotated secret", technologies: ["Okta", "CloudWatch"], achievementValue: "Sync restored within the hour",
    } })).body;
    expect(w.visibility).toBe("private");
    expect((await call("POST", `/v1/work-records/${w.id}/visibility`, { body: { visibility: "public", confirm: true } })).status).toBe(422);
    expect((await call("POST", `/v1/work-records/${w.id}/visibility`, { body: { visibility: "public_sanitized", confirm: true } })).status).toBe(200);

    // listPublic is exactly what /public/portfolio serves.
    const text = JSON.stringify(await repo.listPublic());
    expect(text).toContain("Restored sync after IdP token expiry");
    expect(text).not.toContain("tenant X");
    expect(text).not.toContain("Rotated secret");
  });

  it("hides an achievement's exact figure when published as a summary", async () => {
    const a = (await call("POST", "/v1/achievements", { body: {
      title: "Cut API calls", date: "2026-11-02", category: "automation", description: "Caching change", metricValue: "41.7%", sanitizedValue: "~40% fewer calls",
    } })).body;
    await call("POST", `/v1/achievements/${a.id}/visibility`, { body: { visibility: "public_sanitized", confirm: true } });
    const text = JSON.stringify(await repo.listPublic());
    expect(text).toContain("~40% fewer calls");
    expect(text).not.toContain("41.7%");
  });
});
