import { describe, expect, it } from "vitest";
import {
  ENTITIES, STARTER_LESSONS, STARTER_QUESTIONS, STARTER_SCENARIOS, dailyPick, gradeLab, gradeQuestion, questionIssues,
  starterQuestionRecord, stripAnswers, toPublicProjection, scanPublicText,
} from "../src/index.js";

const pub = { visibility: "public", visibilityApprovedAt: "2026-12-25T00:00:00Z" };

describe("question rules and grading", () => {
  it("needs a correct answer and the right shape", () => {
    expect(questionIssues({ kind: "single", options: [{ id: "a", text: "x" }, { id: "b", text: "y" }] })).toContain("Mark the correct answer.");
    expect(questionIssues({ kind: "single", options: [{ id: "a", text: "x", correct: true }, { id: "b", text: "y", correct: true }] }).join()).toMatch(/Only multiple-answer/);
    expect(questionIssues({ kind: "truefalse", options: [{ id: "a", text: "T", correct: true }, { id: "b", text: "F" }, { id: "c", text: "?" }] }).join()).toMatch(/exactly two/);
  });
  it("grades all-or-nothing", () => {
    const q = { options: [{ id: "a", text: "", correct: true }, { id: "b", text: "", correct: true }, { id: "c", text: "" }] };
    expect(gradeQuestion(q, ["a", "b"])).toBe(true);
    expect(gradeQuestion(q, ["a"])).toBe(false);
    expect(gradeQuestion(q, ["a", "b", "c"])).toBe(false);
  });
  it("strips answers before the page sees them", () => {
    const out = stripAnswers({ prompt: "p", explanation: "E", reference: "R", options: [{ id: "a", text: "x", correct: true, why: "W" }] });
    expect(JSON.stringify(out)).not.toMatch(/correct|"W"|"E"|"R"/);
  });
  it("picks the same daily set for everyone on a day", () => {
    const items = Array.from({ length: 30 }, (_, i) => ({ id: `q${i}` }));
    expect(dailyPick(items, "2026-12-25")).toEqual(dailyPick(items, "2026-12-25"));
    expect(dailyPick(items, "2026-12-25")).not.toEqual(dailyPick(items, "2026-12-26"));
  });
  it("scores lab attempts with a penalty for wrong picks", () => {
    const rc = [{ correct: true }, { correct: false }, { correct: false }];
    expect(gradeLab(rc, [0])).toEqual({ score: 1, max: 1 });
    expect(gradeLab(rc, [0, 1])).toEqual({ score: 0.5, max: 1 });
    expect(gradeLab(rc, [1])).toEqual({ score: 0, max: 1 });
  });
});

describe("starter pack", () => {
  it("every item is valid and safe to publish", () => {
    for (const l of STARTER_LESSONS) {
      const r = ENTITIES.AcademyLesson.schema.parse({ ...l, ...pub });
      expect(ENTITIES.AcademyLesson.validate?.(r as never) ?? null).toBeNull();
      expect(l.sections).toHaveLength(17);
    }
    for (const sc of STARTER_SCENARIOS) {
      const r = ENTITIES.LabScenario.schema.parse({ ...sc, ...pub });
      expect(ENTITIES.LabScenario.validate?.(r as never) ?? null).toBeNull();
    }
    for (const q of STARTER_QUESTIONS) {
      const r = ENTITIES.QuizQuestion.schema.parse({ ...starterQuestionRecord(q), ...pub });
      expect(ENTITIES.QuizQuestion.validate?.(r as never) ?? null, q.key).toBeNull();
    }
    expect(new Set(STARTER_QUESTIONS.map((q) => q.key)).size).toBe(STARTER_QUESTIONS.length);
  });
  it("has no account IDs or keys anywhere", () => {
    const all = { STARTER_LESSONS, STARTER_SCENARIOS, STARTER_QUESTIONS };
    const found = scanPublicText(all as never).filter((f) => f.kind === "account_id" || f.severity === "block");
    expect(found).toEqual([]);
  });
});

describe("academy public rules", () => {
  it("refuses public text with an ARN that has an account ID", () => {
    const r = ENTITIES.AcademyLesson.schema.parse({ slug: "x", title: "X", domain: "aws", service: "IAM", sections: [{ title: "t", body: "arn:aws:iam::123456789012:role/Prod" }], ...pub });
    expect(ENTITIES.AcademyLesson.validate?.(r as never)).toMatch(/ARN with an AWS account ID/);
  });
  it("keeps the starter key private", () => {
    const r = ENTITIES.QuizQuestion.schema.parse({ ...starterQuestionRecord(STARTER_QUESTIONS[0]!), notes: "n", ...pub });
    const out = toPublicProjection(ENTITIES.QuizQuestion, { id: "q", ...r, ...pub } as never)!;
    expect(out).not.toHaveProperty("starterKey");
    expect(out).not.toHaveProperty("notes");
  });
});
