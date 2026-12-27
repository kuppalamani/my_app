/**
 * Learning helpers shared by the API and the web app. Pure functions only, so they are unit tested
 * without AWS. Dates are calendar days in the owner's timezone (default Asia/Kolkata).
 */

export const DEFAULT_TZ = "Asia/Kolkata";

/** YYYY-MM-DD for an instant in a timezone. */
export function dayInTz(at: Date, tz = DEFAULT_TZ): string {
  return at.toLocaleDateString("en-CA", { timeZone: tz });
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday. */
function weekdayIndex(day: string): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
}

export interface ActivityLike { date: string; minutes: number; itemsCompleted?: number }

function minutesByDay(acts: ActivityLike[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const a of acts) m.set(a.date, (m.get(a.date) ?? 0) + Math.max(0, a.minutes));
  return m;
}

/** Minutes per day for the Monday–Sunday week containing `today`. */
export function weekMinutes(acts: ActivityLike[], today: string) {
  const byDay = minutesByDay(acts);
  const monday = addDays(today, -weekdayIndex(today));
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return { date, label: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i]!, minutes: byDay.get(date) ?? 0, future: date > today };
  });
  return { days, totalMinutes: days.reduce((n, d) => n + d.minutes, 0) };
}

/**
 * Consecutive days with any learning, ending today. If nothing is logged yet today the streak
 * still counts up to yesterday, so it doesn't look broken first thing in the morning.
 */
export function learningStreak(acts: ActivityLike[], today: string): number {
  const byDay = minutesByDay(acts);
  let day = (byDay.get(today) ?? 0) > 0 ? today : addDays(today, -1);
  let n = 0;
  while ((byDay.get(day) ?? 0) > 0) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** Heatmap cells for the last `weeks` full weeks (Monday-aligned, oldest first), level 0–3. */
export function activityHeatmap(acts: ActivityLike[], today: string, weeks = 10) {
  const byDay = minutesByDay(acts);
  const start = addDays(today, -weekdayIndex(today) - (weeks - 1) * 7);
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const date = addDays(start, i);
    const minutes = byDay.get(date) ?? 0;
    const level = date > today ? -1 : minutes === 0 ? 0 : minutes < 30 ? 1 : minutes < 60 ? 2 : 3;
    return { date, minutes, level };
  });
}

export type LearningUrl =
  | { kind: "youtube_playlist"; playlistId: string; videoId?: string }
  | { kind: "youtube_video"; videoId: string }
  | { kind: "youtube_channel"; handle: string }
  | { kind: "github" }
  | { kind: "documentation" | "article" | "course" };

const COURSE_HOSTS = /(^|\.)(udemy\.com|coursera\.org|kodekloud\.com|acloudguru\.com|pluralsight\.com|skillbuilder\.aws|edx\.org)$/i;
const DOC_HOSTS = /(^|\.)(docs\.aws\.amazon\.com|developer\.hashicorp\.com|kubernetes\.io|docs\.docker\.com|docs\.python\.org|docs\.claude\.com)$/i;

/** Classifies a learning link so the UI can prefill the resource kind and offer playlist import. */
export function parseLearningUrl(raw: string): LearningUrl | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtube.com" || host === "music.youtube.com") {
    const list = u.searchParams.get("list");
    const v = u.searchParams.get("v");
    if (list && /^[A-Za-z0-9_-]{10,64}$/.test(list)) return { kind: "youtube_playlist", playlistId: list, ...(v ? { videoId: v } : {}) };
    if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return { kind: "youtube_video", videoId: v };
    const shorts = u.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
    if (shorts) return { kind: "youtube_video", videoId: shorts[1]! };
    const handle = u.pathname.match(/^\/(@[A-Za-z0-9._-]{3,100}|c\/[^/]+|channel\/[^/]+)/);
    if (handle) return { kind: "youtube_channel", handle: handle[1]! };
    return null;
  }
  if (host === "youtu.be") {
    const id = u.pathname.slice(1, 12);
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? { kind: "youtube_video", videoId: id } : null;
  }
  if (host === "github.com") return { kind: "github" };
  if (COURSE_HOSTS.test(host)) return { kind: "course" };
  if (DOC_HOSTS.test(host) || u.pathname.includes("/docs")) return { kind: "documentation" };
  return { kind: "article" };
}

/** Parses an ISO-8601 duration like PT1H2M30S into whole minutes (rounded up). */
export function isoDurationMinutes(iso: string): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso);
  if (!m) return 0;
  const [, d, h, min, s] = m.map((x) => Number(x ?? 0));
  return Math.ceil(((d ?? 0) * 1440 * 60 + (h ?? 0) * 3600 + (min ?? 0) * 60 + (s ?? 0)) / 60);
}

/** Track status after a progress change: never overrides paused or archived chosen by the owner. */
export function nextTrackStatus(current: string, p: { totalResources: number; completedResources: number; progressPct: number }): string {
  if (current === "paused" || current === "archived") return current;
  if (p.totalResources > 0 && p.completedResources === p.totalResources) return "completed";
  if (p.progressPct > 0 && (current === "not_started" || current === "planned" || current === "completed")) return "in_progress";
  // A completed topic that gains new videos or has one reopened is no longer complete.
  if (current === "completed") return "planned";
  return current;
}
