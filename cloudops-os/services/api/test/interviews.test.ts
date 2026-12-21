import { beforeEach, describe, expect, it } from "vitest";
import { createRepo } from "../src/lib/repo.js";
import { makeOwnerHandler } from "../src/handlers/owner.js";
import { memoryDoc } from "../src/lib/memory-doc.js";

const OWNER = "owner-1";
let repo: ReturnType<typeof createRepo>;
let call: (m: string, p: string, body?: unknown, sub?: string, headers?: Record<string, string>) => Promise<{ status: number; body: any }>;
beforeEach(() => {
  repo = createRepo(memoryDoc() as never, "t");
  const h = makeOwnerHandler(repo);
  call = async (m, p, body, sub = OWNER, headers = {}) => {
    const r = await h({ rawPath: p, headers, isBase64Encoded: false, body: body === undefined ? undefined : JSON.stringify(body),
      requestContext: { requestId: `r${Math.random()}`, http: { method: m }, authorizer: { jwt: { claims: { sub, "cognito:groups": "[owner]" }, scopes: [] } } } } as never);
    return { status: r.statusCode!, body: JSON.parse(r.body as string) };
  };
});

describe("interview practice", () => {
  it("schedules reviews on the server and rejects client-set review state", async () => {
    const q = (await call("POST", "/v1/interview-questions", { category: "aws", question: "How do you troubleshoot a Lambda timeout?" })).body;
    const r1 = await call("POST", `/v1/interview-questions/${q.id}/review`, { grade: "good" });
    expect(r1.status).toBe(200);
    expect(r1.body).toMatchObject({ intervalDays: 1, reviewCount: 1, answerScore: 8 });
    const r2 = (await call("POST", `/v1/interview-questions/${q.id}/review`, { grade: "good" })).body;
    expect(r2.intervalDays).toBe(3);
    expect((await call("PATCH", `/v1/interview-questions/${q.id}`, { intervalDays: 99 }, OWNER, { "if-match": String(r2.version) })).status).toBe(422);
    expect((await call("POST", `/v1/interview-questions/${q.id}/review`, { grade: "perfect" })).status).toBe(422);
    expect((await call("POST", `/v1/interview-questions/${q.id}/review`, { grade: "good", extra: 1 })).status).toBe(422);
  });
  it("keeps questions and interview records private and per owner", async () => {
    const q = (await call("POST", "/v1/interview-questions", { category: "sre", question: "What is an error budget?" })).body;
    expect((await call("POST", `/v1/interview-questions/${q.id}/review`, { grade: "easy" }, "someone-else")).status).toBe(404);
    const i = (await call("POST", "/v1/interviews", { company: "Acme", role: "Cloud Engineer", date: "2026-12-10", round: "Technical 1", type: "aws", feedback: "Strong on IAM" })).body;
    expect((await call("POST", `/v1/interviews/${i.id}/visibility`, { visibility: "public", confirm: true })).status).toBe(422);
    expect(JSON.stringify(await repo.listPublic())).not.toContain("Acme");
  });
});
