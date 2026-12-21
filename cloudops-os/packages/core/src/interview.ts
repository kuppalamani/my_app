/**
 * Spaced repetition for interview questions (a light SM-2). The server owns the state:
 * ease, intervalDays, reviewCount, lapses, lastReviewedAt, nextReviewAt and answerScore.
 */
export type Grade = "again" | "hard" | "good" | "easy";
export const GRADES: Grade[] = ["again", "hard", "good", "easy"];
const GRADE_SCORE: Record<Grade, number> = { again: 2, hard: 5, good: 8, easy: 10 };

export interface ReviewState { [field: string]: unknown; ease?: number; intervalDays?: number; reviewCount?: number; lapses?: number; answerScore?: number; nextReviewAt?: string; lastReviewedAt?: string }
export interface ReviewResult { ease: number; intervalDays: number; reviewCount: number; lapses: number; answerScore: number; nextReviewAt: string; lastReviewedAt: string }

const addDays = (iso: string, n: number) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);

/** Next interval for a grade, without changing anything (for the "Good · 4 days" button labels). */
export function nextInterval(s: ReviewState, grade: Grade): number {
  const ease = s.ease ?? 2.5, iv = s.intervalDays ?? 0;
  let next: number;
  if (grade === "again") next = 1;
  else if (grade === "hard") next = Math.max(1, Math.round(iv * 1.2));
  else if (grade === "good") next = iv === 0 ? 1 : iv === 1 ? 3 : Math.round(iv * ease);
  else next = iv === 0 ? 3 : Math.round(iv * ease * 1.3);
  return Math.min(180, Math.max(1, next));
}

export function scheduleReview(s: ReviewState, grade: Grade, today: string): ReviewResult {
  const ease0 = s.ease ?? 2.5;
  const ease = Math.min(3.2, Math.max(1.3, ease0 + ({ again: -0.2, hard: -0.15, good: 0, easy: 0.15 } as const)[grade]));
  const intervalDays = nextInterval(s, grade);
  const prev = s.answerScore;
  const answerScore = Math.round((prev == null ? GRADE_SCORE[grade] : prev * 0.6 + GRADE_SCORE[grade] * 0.4) * 10) / 10;
  return {
    ease: Math.round(ease * 100) / 100, intervalDays,
    reviewCount: (s.reviewCount ?? 0) + 1, lapses: (s.lapses ?? 0) + (grade === "again" ? 1 : 0),
    answerScore, nextReviewAt: addDays(today, intervalDays), lastReviewedAt: today,
  };
}

export type Mastery = "new" | "learning" | "strong" | "mastered";
export function masteryOf(s: ReviewState): Mastery {
  if (!s.reviewCount) return "new";
  const iv = s.intervalDays ?? 0;
  return iv >= 21 ? "mastered" : iv >= 7 ? "strong" : "learning";
}
export const isDue = (s: ReviewState, today: string) => !s.nextReviewAt || s.nextReviewAt <= today;

export const INTERVIEW_CATEGORY_LABEL: Record<string, string> = {
  aws: "AWS", cloud_ops: "Cloud operations", devops: "DevOps", sre: "SRE", linux: "Linux", networking: "Networking", terraform: "Terraform",
  docker: "Docker", kubernetes: "Kubernetes", python: "Python", databases: "Databases", security: "Security", finops: "FinOps",
  monitoring: "Observability", incident_management: "Incident management",
};
