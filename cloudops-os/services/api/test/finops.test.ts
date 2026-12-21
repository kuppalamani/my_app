import { describe, it, expect, beforeEach } from "vitest";
import { createRepo } from "../src/lib/repo.js";
import { memoryDoc } from "../src/lib/memory-doc.js";
import { createFinOps, type CostSource } from "../src/lib/finops.js";
import { makeOwnerHandler } from "../src/handlers/owner.js";
import { createLearning } from "../src/lib/learning.js";
import { createNotifier } from "../src/lib/notifier.js";
import { ENTITIES, type CostDay } from "@cloudops/core";

const OWNER = "owner-1";
let clock = new Date("2026-12-20T06:00:00Z");
let pulls = 0;
const source: CostSource = {
  async pull(today) {
    pulls++;
    expect(today).toBe(clock.toISOString().slice(0, 10));
    return {
      currency: "USD", forecast: 3,
      daily: [{ date: "2026-12-18", services: { "AWS Lambda": 0.1 } }, { date: "2026-12-19", services: { "AWS Lambda": 0.1, "Amazon Simple Storage Service": 0.05 } }] as CostDay[],
      monthly: [{ month: "2026-12", services: { "AWS Lambda": 0.2, "Amazon Simple Storage Service": 0.05 } }],
    };
  },
};
const ev = (method: string, path: string, body?: unknown) => ({
  rawPath: path, headers: {}, isBase64Encoded: false, body: body === undefined ? undefined : JSON.stringify(body),
  requestContext: { requestId: `r-${Math.random()}`, http: { method }, authorizer: { jwt: { claims: { sub: OWNER, "cognito:groups": "[owner]" }, scopes: [] } } },
}) as any;

let repo: ReturnType<typeof createRepo>;
const handler = (src?: CostSource) => {
  const finops = createFinOps(repo, src, () => clock);
  const h = makeOwnerHandler(repo, createLearning(repo), createNotifier(repo, { sender: async () => null }), finops);
  return { finops, call: async (m: string, p: string, b?: unknown) => { const r = await h(ev(m, p, b)); return { status: r.statusCode, body: JSON.parse(r.body as string) }; } };
};
beforeEach(() => { repo = createRepo(memoryDoc() as never, "t"); clock = new Date("2026-12-20T06:00:00Z"); pulls = 0; });

describe("FinOps", () => {
  it("shows a marked sample and explains how to connect when AWS isn't connected", async () => {
    const { call } = handler();
    const s = await call("GET", "/v1/finops/summary");
    expect(s.body).toMatchObject({ connected: false, hasData: false });
    expect(s.body.summary.isSampleData).toBe(true);
    const r = await call("POST", "/v1/finops/refresh");
    expect(r.status).toBe(501);
    expect(r.body.error.code).toBe("finops_not_connected");
  });

  it("pulls from AWS, stores one snapshot and limits refreshes to every 6 hours", async () => {
    const { call } = handler(source);
    expect((await call("GET", "/v1/finops/summary")).body).toMatchObject({ connected: true, hasData: false, summary: null });
    const r = await call("POST", "/v1/finops/refresh");
    expect(r.status).toBe(200);
    expect(r.body.summary).toMatchObject({ mtd: 0.25, isSampleData: false, forecastSource: "aws", forecast: 3.25 });
    expect(r.body.summary.services.map((x: any) => x.service)).toEqual(["AWS Lambda", "Amazon Simple Storage Service"]);
    const again = await call("POST", "/v1/finops/refresh");
    expect(again.status).toBe(429);
    expect(again.body.error.message).toMatch(/Try again in 6 h/);
    clock = new Date("2026-12-20T12:01:00Z");
    expect((await call("POST", "/v1/finops/refresh")).status).toBe(200);
    expect(pulls).toBe(2);
    const snaps = await repo.listAll(ENTITIES.CostSnapshot, OWNER);
    expect(snaps).toHaveLength(1);
  });

  it("the daily job refreshes only when automatic refresh is on", async () => {
    const { finops, call } = handler(source);
    expect(await finops.scheduledRefresh(OWNER, "c1")).toEqual({ skipped: "auto_refresh_off" });
    const b = await call("POST", "/v1/budgets", { name: "AWS monthly", monthlyLimitUsd: 5, autoRefreshDaily: true });
    expect(b.status).toBe(201);
    expect(await finops.scheduledRefresh(OWNER, "c2")).toEqual({ refreshed: true, mtd: 0.25 });
    const s = (await call("GET", "/v1/finops/summary")).body;
    expect(s.budget).toMatchObject({ monthlyLimitUsd: 5, autoRefreshDaily: true });
    expect(s.summary.budget.usedPct).toBeCloseTo(0.05);
  });

  it("clients can't write snapshots through the generic API", async () => {
    const { call } = handler(source);
    const r = await call("POST", "/v1/cost-snapshots", { takenAt: "2026-12-20T00:00:00Z", daily: [], monthly: [] });
    expect([403, 405, 422]).toContain(r.status);
  });
});
