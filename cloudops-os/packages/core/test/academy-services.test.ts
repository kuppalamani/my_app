import { describe, expect, it } from "vitest";
import { ALL_STARTER_LESSONS, ALL_STARTER_QUESTIONS, ENTITIES, EXPLAINERS, SERVICE_LESSONS, SERVICE_LESSON_SECTIONS, SERVICE_QUESTIONS, scanPublicText, starterQuestionRecord } from "../src/index.js";

const pub = { visibility: "public", visibilityApprovedAt: "2026-12-25T00:00:00Z" };

describe("service lessons", () => {
  it("are complete, valid and safe to publish", () => {
    for (const l of SERVICE_LESSONS) {
      expect(l.sections, l.slug).toHaveLength(SERVICE_LESSON_SECTIONS);
      const r = ENTITIES.AcademyLesson.schema.parse({ ...l, ...pub });
      expect(ENTITIES.AcademyLesson.validate?.(r as never) ?? null, l.slug).toBeNull();
    }
    expect(new Set(ALL_STARTER_LESSONS.map((l) => l.slug)).size).toBe(ALL_STARTER_LESSONS.length);
    expect(scanPublicText({ SERVICE_LESSONS, SERVICE_QUESTIONS } as never).filter((f) => f.kind === "account_id" || f.severity === "block")).toEqual([]);
  });
  it("have at least four questions per service, each option with a reason", () => {
    for (const l of ALL_STARTER_LESSONS) expect(ALL_STARTER_QUESTIONS.filter((q) => q.service === l.service).length, l.service).toBeGreaterThanOrEqual(4);
    for (const q of SERVICE_QUESTIONS) {
      const r = ENTITIES.QuizQuestion.schema.parse({ ...starterQuestionRecord(q), ...pub });
      expect(ENTITIES.QuizQuestion.validate?.(r as never) ?? null, q.key).toBeNull();
      expect(q.options.every(([, , why]) => why.length > 5), q.key).toBe(true);
    }
    expect(new Set(ALL_STARTER_QUESTIONS.map((q) => q.key)).size).toBe(ALL_STARTER_QUESTIONS.length);
  });
  it("do not always put the right answer in the same place", () => {
    const at = [0, 0, 0, 0];
    for (const q of SERVICE_QUESTIONS.filter((x) => x.kind !== "multi")) at[q.options.findIndex((o) => o[1])]!++;
    expect(Math.min(...at)).toBeGreaterThanOrEqual(7);
  });
});

describe("explainers", () => {
  it("only refer to things on the diagram, and move along real lines", () => {
    expect(EXPLAINERS).toHaveLength(16);
    for (const e of EXPLAINERS) {
      const ids = new Set(e.nodes.map((n) => n.id));
      expect(new Set(e.nodes.map((n) => `${n.col},${n.row}`)).size, e.key).toBe(e.nodes.length);
      for (const [a, b] of e.edges) expect(ids.has(a) && ids.has(b), `${e.key} ${a}-${b}`).toBe(true);
      for (const s of e.steps) {
        for (const id of [...s.focus, ...(s.down ?? [])]) expect(ids.has(id), `${e.key} ${id}`).toBe(true);
        if (s.path) expect(e.edges.some(([a, b]) => a === s.path![0] && b === s.path![1]), `${e.key} ${s.path}`).toBe(true);
      }
    }
  });
});
