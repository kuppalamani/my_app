/**
 * Cloud Academy, CloudOps Scenario Lab and the quiz engine: shared vocabulary, checks and grading.
 * All lab material is synthetic. Grading runs on the server so answers never ship to the page.
 */
import { scanPublicText } from "./public-scan.js";

export const ACADEMY_DOMAINS = ["aws", "devops", "sre", "platform", "ai"] as const;
export type DomainKey = (typeof ACADEMY_DOMAINS)[number];
export const DOMAIN_LABEL: Record<DomainKey, string> = { aws: "AWS Cloud", devops: "DevOps", sre: "SRE and Cloud Operations", platform: "Platform Engineering", ai: "Agentic AI" };

export const LEVELS = ["beginner", "intermediate", "advanced", "expert"] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", expert: "Production expert" };

export const CERTS = ["clf", "saa", "dva", "soa"] as const;
export type Cert = (typeof CERTS)[number];
export const CERT_LABEL: Record<Cert, string> = { clf: "Cloud Practitioner", saa: "Solutions Architect Associate", dva: "Developer Associate", soa: "CloudOps Engineer Associate" };

export const QUESTION_KINDS = ["single", "multi", "truefalse", "scenario", "architecture", "troubleshooting"] as const;
export const KIND_LABEL: Record<(typeof QUESTION_KINDS)[number], string> = { single: "Multiple choice", multi: "Multiple answer", truefalse: "True or false", scenario: "Scenario", architecture: "Architecture", troubleshooting: "Troubleshooting" };

/** The standard layout of a service lesson, from the brief. */
export const LESSON_SECTIONS = [
  "Service overview", "Why the service is required", "Internal architecture", "How the service works", "Real-world use cases",
  "Architecture diagram", "Practical demonstration", "Security best practices", "Monitoring and logging", "Cost optimization",
  "Scalability and high availability", "Common production issues", "Troubleshooting procedures", "AWS CLI commands",
  "Terraform example", "Interview questions and answers", "Certification-oriented questions",
] as const;


/* ---------------- Questions ---------------- */

export interface QOption { id: string; text: string; correct?: boolean; why?: string }
export interface QuestionLike { kind?: string; options?: QOption[] }

export function questionIssues(q: QuestionLike): string[] {
  const opts = q.options ?? [];
  const out: string[] = [];
  const right = opts.filter((o) => o.correct).length;
  if (opts.length < 2) out.push("Add at least two options.");
  if (new Set(opts.map((o) => o.id)).size !== opts.length) out.push("Each option needs its own id.");
  if (!right) out.push("Mark the correct answer.");
  if (q.kind === "truefalse" && opts.length !== 2) out.push("True or false needs exactly two options.");
  if (q.kind !== "multi" && right > 1) out.push("Only multiple-answer questions can have more than one correct option.");
  return out;
}

/** All-or-nothing: the picked set must equal the correct set. */
export function gradeQuestion(q: { options: QOption[] }, picked: string[]): boolean {
  const right = new Set(q.options.filter((o) => o.correct).map((o) => o.id));
  const got = new Set(picked);
  return right.size === got.size && [...right].every((id) => got.has(id));
}

/** What the page may see before the learner answers. */
export function stripAnswers<T extends { options?: QOption[] }>(q: T) {
  const { explanation: _e, reference: _r, ...rest } = q as T & { explanation?: string; reference?: string };
  return { ...rest, options: (q.options ?? []).map(({ id, text }) => ({ id, text })) };
}

/** Same five questions for everyone on a given day (Asia/Kolkata date string), different each day. */
export function dailyPick<T extends { id: string }>(items: T[], day: string, n = 5): T[] {
  let h = 2166136261;
  for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const score = (id: string) => { let x = h; for (const c of id) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x >>> 0; };
  return [...items].sort((a, b) => score(a.id) - score(b.id)).slice(0, n);
}

/* ---------------- Scenario lab ---------------- */

/** Fields the learner sees before submitting; the rest is revealed after. */
export const LAB_PROBLEM_FIELDS = ["slug", "title", "level", "services", "summary", "businessImpact", "architecture", "symptoms", "alert", "logs", "metrics", "questions", "order"] as const;
export const LAB_SOLUTION_FIELDS = ["rootCauses", "commands", "rca", "mitigation", "resolution", "verification", "prevention", "securityCost"] as const;

export function labIssues(s: { rootCauses?: Array<{ correct?: boolean }> }): string[] {
  const rc = s.rootCauses ?? [];
  if (rc.length < 2) return ["List at least two possible root causes."];
  if (!rc.some((r) => r.correct)) return ["Mark the actual root cause."];
  return [];
}

/** Score a lab attempt: full marks for picking exactly the true causes, partial otherwise. */
export function gradeLab(rootCauses: Array<{ correct?: boolean }>, picked: number[]): { score: number; max: number } {
  const max = rootCauses.filter((r) => r.correct).length;
  let score = 0;
  for (const i of new Set(picked)) score += rootCauses[i]?.correct ? 1 : -0.5;
  return { score: Math.max(0, Math.min(max, score)), max };
}

/** Public academy text must pass the secret scan; lab material must be synthetic. */
export function academyPublicBlock(r: Record<string, unknown>): string | null {
  if (r.visibility === "private" || r.visibility === undefined) return null;
  const blocked = scanPublicText(r).filter((f) => f.severity === "block" && f.field !== "visibility");
  return blocked.length ? `This can't be public: ${blocked.map((f) => `${f.label} in ${f.field}`).join("; ")}. Use placeholders such as <ACCOUNT_ID>.` : null;
}
