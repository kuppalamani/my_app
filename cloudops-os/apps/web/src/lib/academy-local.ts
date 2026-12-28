"use client";

/**
 * Learner progress kept in this browser only (no account, no server copy). Reads and writes are
 * wrapped so private browsing or full storage never breaks the page.
 */
export interface QuizItemResult { id: string; service: string; domain: string; difficulty: string; certs: string[]; correct: boolean }
export interface QuizAttempt { at: string; mode: "practice" | "timed" | "daily"; seconds: number; items: QuizItemResult[] }
export interface LearnerState {
  attempts: QuizAttempt[];
  labs: Record<string, { at: string; score: number; max: number }>;
  lessons: Record<string, { done?: boolean; bookmarked?: boolean; quizBest?: number; at: string }>;
}
const KEY = "cos-academy-v1";
const empty = (): LearnerState => ({ attempts: [], labs: {}, lessons: {} });

export function loadState(): LearnerState {
  try { const raw = localStorage.getItem(KEY); if (!raw) return empty(); const s = JSON.parse(raw); return { ...empty(), ...s }; } catch { return empty(); }
}
export function saveState(next: LearnerState) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...next, attempts: next.attempts.slice(-200) })); window.dispatchEvent(new Event("cos-academy")); } catch { /* storage may be unavailable */ }
}
export function update(fn: (s: LearnerState) => LearnerState) { saveState(fn(loadState())); }
export function clearState() { try { localStorage.removeItem(KEY); window.dispatchEvent(new Event("cos-academy")); } catch { /* ignore */ } }
