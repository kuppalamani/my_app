import { describe, expect, it } from "vitest";
import { scheduleReview, nextInterval, masteryOf, isDue } from "../src/interview.js";

describe("spaced repetition", () => {
  it("grows the interval on good answers and resets on misses", () => {
    let s = scheduleReview({}, "good", "2026-12-20");
    expect(s).toMatchObject({ intervalDays: 1, nextReviewAt: "2026-12-21", reviewCount: 1, ease: 2.5, answerScore: 8 });
    s = scheduleReview(s, "good", "2026-12-21");
    expect(s.intervalDays).toBe(3);
    s = scheduleReview(s, "good", "2026-12-24");
    expect(s.intervalDays).toBe(8);
    const miss = scheduleReview(s, "again", "2027-01-01");
    expect(miss).toMatchObject({ intervalDays: 1, lapses: 1, ease: 2.3, nextReviewAt: "2027-01-02" });
    expect(miss.answerScore).toBeLessThan(s.answerScore);
  });
  it("previews intervals for each button and caps them", () => {
    expect(nextInterval({}, "easy")).toBe(3);
    expect(nextInterval({ intervalDays: 10, ease: 2.5 }, "hard")).toBe(12);
    expect(nextInterval({ intervalDays: 100, ease: 3 }, "easy")).toBe(180);
  });
  it("keeps ease within bounds", () => {
    let s = {};
    for (let i = 0; i < 10; i++) s = scheduleReview(s, "again", "2026-12-20");
    expect((s as { ease: number }).ease).toBe(1.3);
  });
  it("reports mastery and due state", () => {
    expect(masteryOf({})).toBe("new");
    expect(masteryOf({ reviewCount: 2, intervalDays: 3 })).toBe("learning");
    expect(masteryOf({ reviewCount: 5, intervalDays: 30 })).toBe("mastered");
    expect(isDue({}, "2026-12-20")).toBe(true);
    expect(isDue({ nextReviewAt: "2026-12-21" }, "2026-12-20")).toBe(false);
  });
});
