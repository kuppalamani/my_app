import { beforeEach, describe, expect, it } from "vitest";
import { createRepo } from "../src/lib/repo.js";
import { memoryDoc } from "../src/lib/memory-doc.js";
import { makeOwnerHandler } from "../src/handlers/owner.js";
import { createLearning } from "../src/lib/learning.js";
import { createNotifier } from "../src/lib/notifier.js";

const OWNER = "owner-1";
const ev = (method: string, path: string, body?: unknown) => ({
  rawPath: path, headers: {}, isBase64Encoded: false, body: body === undefined ? undefined : JSON.stringify(body),
  requestContext: { requestId: `r-${Math.random()}`, http: { method }, authorizer: { jwt: { claims: { sub: OWNER, "cognito:groups": "[owner]" }, scopes: [] } } },
}) as never;
let call: (m: string, p: string, b?: unknown) => Promise<{ status: number; body: any }>;
beforeEach(() => {
  const repo = createRepo(memoryDoc() as never, "t");
  const h = makeOwnerHandler(repo, createLearning(repo), createNotifier(repo, { sender: async () => null }));
  call = async (m, p, b) => { const r = await h(ev(m, p, b)); return { status: r.statusCode!, body: JSON.parse(r.body as string) }; };
});

async function setup() {
  const t = (await call("POST", "/v1/learning-tracks", { name: "EC2", category: "AWS Cloud" })).body;
  const v = (await call("POST", "/v1/learning-resources", { trackId: t.id, kind: "youtube_video", title: "EC2 basics", url: "https://www.youtube.com/watch?v=abcdefghijk" })).body;
  return { t, v };
}

describe("honest playback tracking", () => {
  it("does not complete a video that was opened and skipped to the end", async () => {
    const { v } = await setup();
    const r = (await call("POST", `/v1/learning-resources/${v.id}/playback`, { ranges: [[0, 5], [590, 600]], position: 600, duration: 600, seconds: 15 })).body;
    expect(r.resource.status).toBe("in_progress");
    expect(r.completedNow).toBe(false);
    expect(r.resource.watchedMinutes).toBeCloseTo(0.3, 1);
  });

  it("completes at 90% unique watched, counting re-watched parts once", async () => {
    const { v, t } = await setup();
    await call("POST", `/v1/learning-resources/${v.id}/playback`, { ranges: [[0, 300]], position: 300, duration: 600, seconds: 300 });
    await call("POST", `/v1/learning-resources/${v.id}/playback`, { ranges: [[0, 300]], position: 300, duration: 600, seconds: 300 }); // re-watch
    let r = (await call("GET", `/v1/learning-resources/${v.id}`)).body;
    expect(r.status).toBe("in_progress");
    const done = (await call("POST", `/v1/learning-resources/${v.id}/playback`, { ranges: [[300, 545]], position: 545, duration: 600, seconds: 245 })).body;
    expect(done.completedNow).toBe(true);
    expect(done.track.status).toBe("completed");
    // learning time counts real watching (5 + 5 + 4 whole minutes), not the video length
    void t;
    const st = (await call("GET", "/v1/learning/stats")).body;
    expect(st.weekMinutes).toBe(14);
    r = (await call("GET", `/v1/learning-resources/${v.id}`)).body;
    expect(r.watchedRanges).toEqual([[0, 545]]);
  });

  it("marks manual completion as manual, and can be undone", async () => {
    const { v } = await setup();
    const c = (await call("POST", `/v1/learning-resources/${v.id}/complete`)).body;
    expect(c.resource.completedManually).toBe(true);
    const u = (await call("POST", `/v1/learning-resources/${v.id}/reopen`)).body;
    expect(u.resource.status).toBe("available");
    expect(u.track.status).not.toBe("completed");
  });
});
