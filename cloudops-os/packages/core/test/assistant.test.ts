import { describe, expect, it } from "vitest";
import * as core from "../src/index.js";

const now = new Date("2026-12-28T04:30:00Z");
const empty = (): core.DashboardInput => ({
  now, tracks: [], categories: [], resources: [], activity: [], goals: [], milestones: [], tasks: [], reminders: [], roster: [], work: [],
  achievements: [], interviewQuestions: [], projects: [], projectMilestones: [], contentItems: [], socialPosts: [], channels: [], brands: [],
  lessons: [], questions: [], scenarios: [], ebooks: [], chapters: [], finops: null,
});

describe("assistant", () => {
  const d = core.buildDashboard(empty() as never);
  it("answers every suggested question from an empty workspace without failing", () => {
    for (const q of ["What should I do next?", "How is my learning?", "Next shift?", "AWS spend?", "open roster"]) expect(JSON.stringify(core.answerFromDashboard(d, q)).length, q).toBeGreaterThan(5);
  });
  it("leaves unrelated questions unanswered instead of guessing", () => {
    expect(core.answerFromDashboard(d, "tell me a joke")).toBeNull();
  });
});
