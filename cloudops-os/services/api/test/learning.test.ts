import { beforeEach, describe, expect, it } from "vitest";
import { createRepo } from "../src/lib/repo.js";
import { createLearning } from "../src/lib/learning.js";
import { makeOwnerHandler } from "../src/handlers/owner.js";
import { memoryDoc } from "../src/lib/memory-doc.js";
import { createYouTubeClient, type YouTubeClient } from "../src/lib/youtube.js";

const OWNER = "owner-1";
const NOW = new Date("2026-12-11T09:00:00Z"); // Friday 14:30 in India

function ev(method: string, path: string, opts: { body?: unknown; sub?: string; query?: Record<string, string>; headers?: Record<string, string> } = {}) {
  return {
    rawPath: path, headers: opts.headers ?? {}, queryStringParameters: opts.query, isBase64Encoded: false,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    requestContext: { requestId: `req-${Math.random().toString(36).slice(2, 10)}`, http: { method }, authorizer: { jwt: { claims: { sub: opts.sub ?? OWNER, "cognito:groups": "[owner]" }, scopes: [] } } },
  } as any;
}
const body = (r: any) => JSON.parse(r.body);

const fakeYouTube = (videos: Array<{ videoId: string; title: string; minutes: number }>): YouTubeClient => ({ playlistVideos: async () => videos, channelUploads: async () => ({ channelTitle: "Agentic Lab", playlistId: "UUabcdefghijklmnop", videos: [...videos].reverse() }) });

let db: ReturnType<typeof memoryDoc>;
let call: (m: string, p: string, o?: Parameters<typeof ev>[2]) => Promise<any>;
let youtube: YouTubeClient | undefined;

beforeEach(() => {
  db = memoryDoc();
  youtube = undefined;
  const repo = createRepo(db as any, "t");
  const learning = createLearning(repo, { now: () => NOW, get youtube() { return youtube; } } as any);
  const h = makeOwnerHandler(repo, learning);
  call = async (m, p, o) => {
    const r = await h(ev(m, p, o));
    return { status: r.statusCode, body: body(r) };
  };
});

async function track(sequenced = true) {
  return (await call("POST", "/v1/learning-tracks", { body: { name: "Terraform", category: "DevOps", status: "planned", sequenced } })).body;
}
async function resource(trackId: string, order: number, extra: Record<string, unknown> = {}) {
  return (await call("POST", "/v1/learning-resources", {
    body: { trackId, kind: "youtube_video", title: `Video ${order + 1}`, url: `https://youtu.be/abcdefghij${order}`, order, totalItems: 1, totalMinutes: 15, status: order === 0 ? "available" : "locked", ...extra },
  })).body;
}
const activities = () => [...db.store.values()].filter((i) => i.entity === "LearningActivity" && !i.deletedAt);

describe("completing resources", () => {
  it("completes, logs time, unlocks the next video and updates the track", async () => {
    const t = await track();
    const r1 = await resource(t.id, 0);
    const r2 = await resource(t.id, 1);
    await resource(t.id, 2);

    const res = await call("POST", `/v1/learning-resources/${r1.id}/complete`);
    expect(res.status).toBe(200);
    expect(res.body.resource.status).toBe("completed");
    expect(res.body.resource.completedAt).toBe(NOW.toISOString());
    expect(res.body.unlocked.id).toBe(r2.id);
    expect(res.body.track).toMatchObject({ totalResources: 3, completedResources: 1, progressPct: 33.3, status: "in_progress", completedHours: 0.3 });

    const acts = activities();
    expect(acts).toHaveLength(1);
    expect(acts[0]).toMatchObject({ trackId: t.id, resourceId: r1.id, date: "2026-12-11", minutes: 15, itemsCompleted: 1 });
  });

  it("is idempotent: completing twice logs the time once", async () => {
    const t = await track();
    const r1 = await resource(t.id, 0);
    await call("POST", `/v1/learning-resources/${r1.id}/complete`);
    const again = await call("POST", `/v1/learning-resources/${r1.id}/complete`);
    expect(again.status).toBe(200);
    expect(again.body.alreadyCompleted).toBe(true);
    expect(activities()).toHaveLength(1);
  });

  it("refuses to complete a locked video", async () => {
    const t = await track();
    await resource(t.id, 0);
    const r2 = await resource(t.id, 1);
    const res = await call("POST", `/v1/learning-resources/${r2.id}/complete`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("locked");
  });

  it("marks the track completed when the last item is done", async () => {
    const t = await track(false);
    const r1 = await resource(t.id, 0, { status: "available" });
    const r2 = await resource(t.id, 1, { status: "available" });
    await call("POST", `/v1/learning-resources/${r1.id}/complete`);
    const res = await call("POST", `/v1/learning-resources/${r2.id}/complete`);
    expect(res.body.track).toMatchObject({ progressPct: 100, status: "completed", completedResources: 2 });
  });
});

describe("partial progress", () => {
  it("records items and minutes, then completes when all items are done", async () => {
    const t = await track(false);
    const course = await resource(t.id, 0, { kind: "course", totalItems: 10, totalMinutes: 300, status: "available" });
    const p1 = await call("POST", `/v1/learning-resources/${course.id}/progress`, { body: { completedItems: 4, minutes: 30, currentItem: "Lesson 5: state" } });
    expect(p1.status).toBe(200);
    expect(p1.body.resource).toMatchObject({ status: "in_progress", completedItems: 4, watchedMinutes: 30, currentItem: "Lesson 5: state" });
    expect(p1.body.track.progressPct).toBe(40);

    const p2 = await call("POST", `/v1/learning-resources/${course.id}/progress`, { body: { completedItems: 10, minutes: 45 } });
    expect(p2.body.resource.status).toBe("completed");
    expect(p2.body.track.status).toBe("completed");
    expect(activities().map((a) => a.minutes)).toEqual([30, 45]);
  });

  it("validates the body", async () => {
    const t = await track(false);
    const r = await resource(t.id, 0, { status: "available" });
    const bad = await call("POST", `/v1/learning-resources/${r.id}/progress`, { body: { minutes: 0, hack: true } });
    expect(bad.status).toBe(422);
  });
});

describe("derived fields are server-owned", () => {
  it("rejects a client trying to set progress on a track", async () => {
    const t = await track();
    const res = await call("PATCH", `/v1/learning-tracks/${t.id}`, { body: { progressPct: 100 }, headers: { "if-match": String(t.version) } });
    expect(res.status).toBe(422);
  });

  it("re-derives the track when a resource is added or deleted through the generic API", async () => {
    const t = await track(false);
    const r1 = await resource(t.id, 0, { status: "available" });
    await resource(t.id, 1, { status: "completed", completedItems: 1 });
    let got = (await call("GET", `/v1/learning-tracks/${t.id}`)).body;
    expect(got).toMatchObject({ totalResources: 2, completedResources: 1, progressPct: 50 });
    await call("DELETE", `/v1/learning-resources/${r1.id}`);
    got = (await call("GET", `/v1/learning-tracks/${t.id}`)).body;
    expect(got).toMatchObject({ totalResources: 1, completedResources: 1, progressPct: 100, status: "completed" });
  });

  it("keeps owners apart", async () => {
    const t = await track();
    const r1 = await resource(t.id, 0);
    const res = await call("POST", `/v1/learning-resources/${r1.id}/complete`, { sub: "someone-else" });
    expect(res.status).toBe(404);
  });
});

describe("stats", () => {
  it("returns this week's minutes, the streak and a 70-day heatmap", async () => {
    const t = await track(false);
    const r = await resource(t.id, 0, { kind: "course", totalItems: 5, totalMinutes: 200, status: "available" });
    await call("POST", `/v1/learning-resources/${r.id}/progress`, { body: { minutes: 40 } });
    const s = (await call("GET", "/v1/learning/stats")).body;
    expect(s.today).toBe("2026-12-11");
    expect(s.weekMinutes).toBe(40);
    expect(s.week[4]).toMatchObject({ label: "Fri", minutes: 40 });
    expect(s.streak).toBe(1);
    expect(s.heatmap).toHaveLength(70);
  });
});

describe("YouTube playlist import", () => {
  const URL_OK = "https://www.youtube.com/playlist?list=PLtestPlaylist0001";

  it("explains manual mode when no API key is configured", async () => {
    const t = await track();
    const res = await call("POST", `/v1/learning-tracks/${t.id}/import-playlist`, { body: { url: URL_OK } });
    expect(res.status).toBe(501);
    expect(res.body.error.code).toBe("youtube_not_configured");
  });

  it("imports a channel's uploads oldest first, and refuses old /c/ links", async () => {
    youtube = fakeYouTube([
      { videoId: "bbbbbbbbbb1", title: "What is an agent?", minutes: 12 },
      { videoId: "bbbbbbbbbb2", title: "Tool calling", minutes: 18 },
    ]);
    const t = await track();
    const res = await call("POST", `/v1/learning-tracks/${t.id}/import-playlist`, { body: { url: "https://www.youtube.com/@agenticlab" } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ imported: 2, source: "Agentic Lab" });
    const list = (await call("GET", "/v1/learning-resources", { query: { parentId: t.id } })).body.items.sort((a: any, b: any) => a.order - b.order);
    expect(list.map((r: any) => r.title)).toEqual(["What is an agent?", "Tool calling"]);
    expect(list[0].url).toBe("https://www.youtube.com/watch?v=bbbbbbbbbb1");
    const old = await call("POST", `/v1/learning-tracks/${t.id}/import-playlist`, { body: { url: "https://www.youtube.com/c/SomeName" } });
    expect(old.status).toBe(422);
  });

  it("rejects links that aren't playlists", async () => {
    youtube = fakeYouTube([]);
    const t = await track();
    const res = await call("POST", `/v1/learning-tracks/${t.id}/import-playlist`, { body: { url: "https://youtu.be/dQw4w9WgXcQ" } });
    expect(res.status).toBe(422);
  });

  it("creates one resource per video, locks all but the first, and skips duplicates on re-import", async () => {
    youtube = fakeYouTube([
      { videoId: "aaaaaaaaaa1", title: "Why modules?", minutes: 13 },
      { videoId: "aaaaaaaaaa2", title: "Inputs and outputs", minutes: 19 },
      { videoId: "aaaaaaaaaa3", title: "Remote state", minutes: 15 },
    ]);
    const t = await track(true);
    const res = await call("POST", `/v1/learning-tracks/${t.id}/import-playlist`, { body: { url: URL_OK } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ imported: 3, skipped: 0 });
    expect(res.body.track).toMatchObject({ totalResources: 3, progressPct: 0 });

    const list = (await call("GET", "/v1/learning-resources", { query: { parentId: t.id } })).body.items
      .sort((a: any, b: any) => a.order - b.order);
    expect(list.map((r: any) => r.status)).toEqual(["available", "locked", "locked"]);
    expect(list[0]).toMatchObject({ kind: "youtube_video", totalMinutes: 13, syncMode: "youtube_api", url: "https://www.youtube.com/watch?v=aaaaaaaaaa1&list=PLtestPlaylist0001" });

    const again = await call("POST", `/v1/learning-tracks/${t.id}/import-playlist`, { body: { url: URL_OK } });
    expect(again.body).toMatchObject({ imported: 0, skipped: 3 });
  });
});

describe("YouTube client", () => {
  it("pages playlist items, skips private videos and reads durations", async () => {
    const calls: string[] = [];
    const responses: Record<string, unknown> = {
      playlistItems1: { nextPageToken: "p2", items: [{ snippet: { title: "One" }, contentDetails: { videoId: "v1" } }, { snippet: { title: "Private video" }, contentDetails: { videoId: "vx" } }] },
      playlistItems2: { items: [{ snippet: { title: "Two" }, contentDetails: { videoId: "v2" } }] },
      videos: { items: [{ id: "v1", contentDetails: { duration: "PT12M40S" } }, { id: "v2", contentDetails: { duration: "PT1H" } }] },
    };
    const fake = async (url: string) => {
      calls.push(url);
      const key = url.includes("/videos?") ? "videos" : url.includes("pageToken=p2") ? "playlistItems2" : "playlistItems1";
      return { ok: true, status: 200, json: async () => responses[key] };
    };
    const yt = createYouTubeClient("KEY123", fake);
    const vids = await yt.playlistVideos("PLx", 200);
    expect(vids).toEqual([{ videoId: "v1", title: "One", minutes: 13 }, { videoId: "v2", title: "Two", minutes: 60 }]);
    expect(calls.every((c) => c.startsWith("https://www.googleapis.com/youtube/v3/") && c.includes("key=KEY123"))).toBe(true);
  });

  it("surfaces HTTP errors with their status", async () => {
    const yt = createYouTubeClient("K", async () => ({ ok: false, status: 404, json: async () => ({}) }));
    await expect(yt.playlistVideos("PLx", 10)).rejects.toMatchObject({ status: 404 });
  });
});
