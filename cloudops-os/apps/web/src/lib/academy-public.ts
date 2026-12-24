import "server-only";
import { LAB_PROBLEM_FIELDS, stripAnswers } from "@cloudops/core";
import { getPublicItems, type PublicRecord } from "./public-items";

export type Lesson = PublicRecord & { slug: string; title: string; domain: string; service: string; level: string; summary?: string; videoUrl?: string; certifications?: string[]; sections: Array<{ title: string; body: string }>; order: number };
export type Scenario = PublicRecord & { slug: string; title: string; level: string; services: string[]; summary?: string; order: number };
export type Question = PublicRecord & { kind: string; prompt: string; context?: string; options: Array<{ id: string; text: string; correct?: boolean; why?: string }>; explanation?: string; reference?: string; difficulty: string; domain: string; service: string; certifications?: string[]; tags?: string[] };

const by = <T,>(items: PublicRecord[], entity: string) => items.filter((i) => i.entity === entity) as T[];

export async function getLessons(): Promise<Lesson[]> {
  return by<Lesson>(await getPublicItems(), "AcademyLesson").sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.title.localeCompare(b.title));
}
export async function getLesson(slug: string) { return (await getLessons()).find((l) => l.slug === slug) ?? null; }

export async function getScenarios(): Promise<Scenario[]> {
  return by<Scenario>(await getPublicItems(), "LabScenario").sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
}
/** The problem only: root causes go to the page without saying which is right, and solutions stay on the server. */
export async function getScenarioProblem(slug: string) {
  const s = (await getScenarios()).find((x) => x.slug === slug);
  if (!s) return null;
  const out: Record<string, unknown> = { id: s.id };
  for (const k of LAB_PROBLEM_FIELDS) out[k] = s[k];
  // Shown in a fixed shuffled order (same for everyone) so the real cause isn't always first.
  let h = 0; for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  out.causes = ((s.rootCauses ?? []) as Array<{ cause: string }>).map((c, i) => ({ i, cause: c.cause, k: ((h ^ (i * 2654435761)) >>> 0) % 1000 }))
    .sort((a, b) => a.k - b.k).map(({ i, cause }) => ({ i, cause }));
  return out as Scenario & { causes: Array<{ i: number; cause: string }>; symptoms?: string[]; questions?: string[]; metrics?: Array<{ name: string; unit: string; points: number[]; threshold?: number }>; businessImpact?: string; architecture?: string; alert?: string; logs?: string };
}
export async function getScenarioFull(slug: string) { return (await getScenarios()).find((x) => x.slug === slug) ?? null; }

export async function getQuestions(): Promise<Question[]> { return by<Question>(await getPublicItems(), "QuizQuestion"); }
/** What the quiz page may send to the browser: no correct flags, reasons, explanations or references. */
export type PageQuestion = { id: string; kind: string; prompt: string; context?: string; options: Array<{ id: string; text: string }>; difficulty: string; domain: string; service: string; certifications?: string[]; tags?: string[] };
export async function getQuestionsForPage(): Promise<PageQuestion[]> {
  return (await getQuestions()).map((q) => {
    const s = stripAnswers(q);
    return { id: q.id, kind: q.kind, prompt: q.prompt, context: q.context, options: s.options, difficulty: q.difficulty, domain: q.domain, service: q.service, certifications: q.certifications, tags: q.tags };
  });
}
