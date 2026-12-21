import { describe, expect, it } from "vitest";
import { trackProgress, nextUnlock, goalProgress } from "../src/index.js";

const r = (o: Partial<Parameters<typeof trackProgress>[0][number]> & { id?: string }) => ({
  id: o.id ?? "x", status: "available" as const, totalItems: 1, completedItems: 0, totalMinutes: 0, watchedMinutes: 0, order: 0, ...o,
});

describe("trackProgress", () => {
  it("weights by items", () => {
    const p = trackProgress([r({ totalItems: 10, completedItems: 5, status: "in_progress" }), r({ status: "completed" })]);
    expect(p.progressPct).toBe(54.5);
    expect(p.completedResources).toBe(1);
  });
  it("handles empty tracks", () => expect(trackProgress([]).progressPct).toBe(0));
});

describe("nextUnlock", () => {
  it("unlocks the first locked resource after completed ones", () => {
    const next = nextUnlock([r({ id: "a", order: 0, status: "completed" }), r({ id: "b", order: 1, status: "locked" }), r({ id: "c", order: 2, status: "locked" })]);
    expect(next?.id).toBe("b");
  });
  it("does nothing while an earlier resource is unfinished", () => {
    expect(nextUnlock([r({ id: "a", order: 0, status: "in_progress" }), r({ id: "b", order: 1, status: "locked" })])).toBeUndefined();
  });
});

it("goalProgress", () => expect(goalProgress([{ status: "completed" }, { status: "in_progress" }])).toBe(50));
