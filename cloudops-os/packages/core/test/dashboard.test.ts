import { describe, expect, it } from "vitest";
import { buildDashboard, type DashboardInput } from "../src/index.js";

// 28 Dec 2026, 10:00 in India.
const now = new Date("2026-12-28T04:30:00Z");
const empty = (): DashboardInput => ({
  now, tracks: [], categories: [], resources: [], activity: [], goals: [], milestones: [], tasks: [], reminders: [], roster: [], work: [],
  achievements: [], interviewQuestions: [], projects: [], projectMilestones: [], contentItems: [], socialPosts: [], channels: [], brands: [],
  lessons: [], questions: [], scenarios: [], ebooks: [], chapters: [], finops: null,
});
const stamp = { createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" };

describe("buildDashboard", () => {
  it("shows zeros and an all-clear with no data, inventing nothing", () => {
    const d = buildDashboard(empty());
    expect(d.overview).toMatchObject({ learningWeekMinutes: 0, learningDeltaPct: null, streak: 0, goalsAvgPct: 0, tasksOverdue: 0, published: 0, finopsMtd: null });
    expect(d.learning.series).toHaveLength(28);
    expect(d.learning.next).toBeNull();
    expect(d.recommendations.map((r) => r.id)).toEqual(["clear"]);
    expect(d.timeline).toEqual([]);
    expect(d.calendar).toEqual([]);
  });

  it("counts learning time, the week-on-week change and the streak from activity", () => {
    const i = empty();
    i.activity = [
      { date: "2026-12-28", minutes: 30 }, { date: "2026-12-27", minutes: 60 }, { date: "2026-12-26", minutes: 30 },
      { date: "2026-12-20", minutes: 60 }, // previous week
      { date: "2026-12-10", minutes: 15 },
    ];
    const d = buildDashboard(i);
    expect(d.learning.todayMinutes).toBe(30);
    expect(d.learning.weekMinutes).toBe(120);
    expect(d.learning.prevWeekMinutes).toBe(60);
    expect(d.overview.learningDeltaPct).toBe(100);
    expect(d.learning.streak).toBe(3);
    expect(d.learning.monthMinutes).toBe(195);
  });

  it("flags overdue tasks, behind goals and a streak at risk, most urgent first", () => {
    const i = empty();
    i.tasks = [
      { id: "t1", title: "Renew SSL cert", status: "todo", dueDate: "2026-12-20", ...stamp },
      { id: "t2", title: "Write runbook", status: "todo", dueDate: "2026-12-28", dueTime: "18:00", ...stamp },
      { id: "t3", title: "Old", status: "done", dueDate: "2026-12-01", completedAt: "2026-12-27T10:00:00Z", ...stamp },
    ];
    i.goals = [{ id: "g1", title: "Pass SAA", status: "in_progress", startDate: "2026-12-01", targetDate: "2027-01-07", ...stamp }];
    i.milestones = [{ id: "m1", goalId: "g1", title: "Domain 1", status: "completed" }, { id: "m2", goalId: "g1", title: "Domain 2", status: "not_started" }, { id: "m3", goalId: "g1", title: "Domain 3", status: "not_started" }, { id: "m4", goalId: "g1", title: "Mock", status: "not_started" }];
    i.activity = [{ date: "2026-12-27", minutes: 40 }];
    const d = buildDashboard(i);
    expect(d.today.overdueCount).toBe(1);
    expect(d.today.dueTodayCount).toBe(1);
    expect(d.today.doneThisWeek).toBe(1);
    expect(d.goals.rows[0]).toMatchObject({ pct: 25, state: "behind", daysLeft: 10 });
    expect(d.recommendations[0]!.id).toBe("overdue");
    expect(d.recommendations.map((r) => r.id)).toEqual(expect.arrayContaining(["goal-g1", "streak"]));
    expect(d.calendar.map((e) => e.kind)).toEqual(expect.arrayContaining(["task", "goal"]));
  });

  it("splits published from draft Academy content and tracks eBook chapters", () => {
    const i = empty();
    i.lessons = [{ id: "l1", title: "EC2", visibility: "public", ...stamp }, { id: "l2", title: "VPC", visibility: "private", ...stamp }];
    i.ebooks = [{ id: "b1", title: "SAA guide", status: "writing", ...stamp }];
    i.chapters = [{ id: "c1", ebookId: "b1", title: "IAM", status: "final", body: "one two three" }, { id: "c2", ebookId: "b1", title: "VPC", status: "review", body: "four five" }];
    const d = buildDashboard(i);
    expect(d.academy.lessons).toEqual({ published: 1, drafts: 1 });
    expect(d.ebooks[0]).toMatchObject({ chapters: 2, final: 1, review: 1, words: 5, pct: 50 });
    expect(d.recommendations.map((r) => r.id)).toEqual(expect.arrayContaining(["academy", "ebook"]));
  });

  it("suggests resuming the most recently watched lesson", () => {
    const i = empty();
    i.tracks = [{ id: "tr", name: "EC2", status: "in_progress" }];
    i.resources = [
      { id: "a", trackId: "tr", title: "Old", status: "in_progress", totalMinutes: 20, watchedMinutes: 5, updatedAt: "2026-12-20T00:00:00Z" },
      { id: "b", trackId: "tr", title: "Recent", status: "in_progress", totalMinutes: 30, watchedMinutes: 12, updatedAt: "2026-12-27T00:00:00Z" },
    ];
    i.activity = [{ date: "2026-12-28", minutes: 10 }];
    const d = buildDashboard(i);
    expect(d.learning.next).toMatchObject({ id: "b", resume: true, minutesLeft: 18, topic: "EC2" });
    expect(d.recommendations.find((r) => r.id === "next")?.href).toBe("/app/learning?topic=tr");
  });
});
