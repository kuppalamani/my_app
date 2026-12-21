import { describe, expect, it } from "vitest";
import { weekMinutes, learningStreak, activityHeatmap, parseLearningUrl, isoDurationMinutes, nextTrackStatus, dayInTz } from "../src/index.js";

describe("dayInTz", () => {
  it("uses the India calendar day, not UTC", () => {
    // 20:00 UTC on 10 Dec is 01:30 on 11 Dec in India
    expect(dayInTz(new Date("2026-12-10T20:00:00Z"))).toBe("2026-12-11");
  });
});

describe("weekMinutes", () => {
  const today = "2026-12-11"; // Friday
  it("buckets minutes Monday to Sunday and marks future days", () => {
    const w = weekMinutes([{ date: "2026-12-07", minutes: 30 }, { date: "2026-12-07", minutes: 15 }, { date: "2026-12-11", minutes: 60 }, { date: "2026-12-06", minutes: 99 }], today);
    expect(w.days.map((d) => d.minutes)).toEqual([45, 0, 0, 0, 60, 0, 0]);
    expect(w.days[0]!.date).toBe("2026-12-07");
    expect(w.days[5]!.future).toBe(true);
    expect(w.totalMinutes).toBe(105);
  });
});

describe("learningStreak", () => {
  it("counts consecutive days ending today", () => {
    expect(learningStreak([{ date: "2026-12-11", minutes: 5 }, { date: "2026-12-10", minutes: 5 }, { date: "2026-12-08", minutes: 5 }], "2026-12-11")).toBe(2);
  });
  it("keeps yesterday's streak alive before anything is logged today", () => {
    expect(learningStreak([{ date: "2026-12-10", minutes: 5 }, { date: "2026-12-09", minutes: 5 }], "2026-12-11")).toBe(2);
  });
  it("is zero after a missed day", () => {
    expect(learningStreak([{ date: "2026-12-08", minutes: 5 }], "2026-12-11")).toBe(0);
  });
});

describe("activityHeatmap", () => {
  it("returns Monday-aligned weeks with levels and future days marked", () => {
    const h = activityHeatmap([{ date: "2026-12-11", minutes: 75 }, { date: "2026-12-10", minutes: 10 }], "2026-12-11", 2);
    expect(h).toHaveLength(14);
    expect(h[0]!.date).toBe("2026-11-30");
    expect(h.find((c) => c.date === "2026-12-11")!.level).toBe(3);
    expect(h.find((c) => c.date === "2026-12-10")!.level).toBe(1);
    expect(h.find((c) => c.date === "2026-12-13")!.level).toBe(-1);
  });
});

describe("parseLearningUrl", () => {
  it("recognises YouTube playlists, videos, shorts and channels", () => {
    expect(parseLearningUrl("https://www.youtube.com/playlist?list=PL7iMyoQPMtAP7XeXabzWnNKGkCex1C_3C")).toEqual({ kind: "youtube_playlist", playlistId: "PL7iMyoQPMtAP7XeXabzWnNKGkCex1C_3C" });
    expect(parseLearningUrl("https://youtube.com/watch?v=dQw4w9WgXcQ&list=PL7iMyoQPMtAP7XeXabzWnNKGkCex1C_3C")?.kind).toBe("youtube_playlist");
    expect(parseLearningUrl("https://youtu.be/dQw4w9WgXcQ")).toEqual({ kind: "youtube_video", videoId: "dQw4w9WgXcQ" });
    expect(parseLearningUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toEqual({ kind: "youtube_video", videoId: "dQw4w9WgXcQ" });
    expect(parseLearningUrl("https://www.youtube.com/@TechWorldwithNana")).toEqual({ kind: "youtube_channel", handle: "@TechWorldwithNana" });
  });
  it("classifies other links and rejects junk", () => {
    expect(parseLearningUrl("https://github.com/hashicorp/terraform")).toEqual({ kind: "github" });
    expect(parseLearningUrl("https://developer.hashicorp.com/terraform/tutorials")).toEqual({ kind: "documentation" });
    expect(parseLearningUrl("https://www.udemy.com/course/terraform")).toEqual({ kind: "course" });
    expect(parseLearningUrl("https://example.com/blog/post")).toEqual({ kind: "article" });
    expect(parseLearningUrl("javascript:alert(1)")).toBeNull();
    expect(parseLearningUrl("not a url")).toBeNull();
  });
});

describe("isoDurationMinutes", () => {
  it("parses YouTube durations", () => {
    expect(isoDurationMinutes("PT12M40S")).toBe(13);
    expect(isoDurationMinutes("PT1H2M")).toBe(62);
    expect(isoDurationMinutes("PT45S")).toBe(1);
    expect(isoDurationMinutes("P0D")).toBe(0);
    expect(isoDurationMinutes("garbage")).toBe(0);
  });
});

describe("nextTrackStatus", () => {
  it("moves through planned, in progress and completed but respects paused", () => {
    expect(nextTrackStatus("planned", { totalResources: 3, completedResources: 0, progressPct: 10 })).toBe("in_progress");
    expect(nextTrackStatus("in_progress", { totalResources: 3, completedResources: 3, progressPct: 100 })).toBe("completed");
    expect(nextTrackStatus("completed", { totalResources: 4, completedResources: 3, progressPct: 75 })).toBe("in_progress");
    expect(nextTrackStatus("paused", { totalResources: 3, completedResources: 3, progressPct: 100 })).toBe("paused");
    expect(nextTrackStatus("planned", { totalResources: 0, completedResources: 0, progressPct: 0 })).toBe("planned");
  });
});
