import { type NextRequest, NextResponse } from "next/server";
import { buildDashboard } from "@cloudops/core";
import { currentSession } from "@/lib/session";
import { ownerCall, ownerListAll } from "@/lib/owner-call";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const LISTS = {
  tracks: "learning-tracks", categories: "learning-categories", resources: "learning-resources", activity: "learning-activity",
  goals: "goals", milestones: "milestones", tasks: "tasks", reminders: "reminders", roster: "roster", work: "work-records",
  achievements: "achievements", interviewQuestions: "interview-questions", projects: "projects", projectMilestones: "project-milestones",
  contentItems: "content-items", socialPosts: "social-posts", channels: "creator-channels", brands: "brands",
  lessons: "academy-lessons", questions: "quiz-questions", scenarios: "lab-scenarios", ebooks: "ebooks", chapters: "ebook-chapters",
  preferences: "preferences",
} as const;

/**
 * Everything the Home dashboard shows, in one request. The lists are read in-process
 * (no network hops between them) and summarised on the server, so the phone receives a
 * few kilobytes instead of making a dozen calls.
 */
export async function GET(req: NextRequest) {
  const s = await currentSession(req.headers);
  if (!s?.isOwner || s.needsSecondFactor) return NextResponse.json({ error: { message: "Sign in as the owner." } }, { status: 401 });
  const owner = s.sub;
  const failed: string[] = [];
  const entries = await Promise.all(Object.entries(LISTS).map(async ([k, path]) => {
    try { return [k, await ownerListAll(owner, path)] as const; } catch { failed.push(k); return [k, []] as const; }
  }));
  const L = Object.fromEntries(entries) as Record<keyof typeof LISTS, any[]>;
  const fin = await ownerCall(owner, "GET", "/v1/finops/summary").catch(() => null);
  const sum = fin?.summary ?? null;
  const pref = (key: string) => L.preferences.find((p) => p.key === key)?.value;
  const data = buildDashboard({
    now: new Date(), ...L,
    finops: sum ? { mtd: Number(sum.mtd ?? 0), budget: sum.budget ? { limit: Number(sum.budget.limit) } : null, spikes: sum.spikes ?? [], isSampleData: !!sum.isSampleData } : null,
    weeklyTargetMinutes: typeof pref("learning.weeklyTargetMinutes") === "number" ? pref("learning.weeklyTargetMinutes") : undefined,
  });
  const finops = sum ? { daily: (sum.daily ?? []).map((d: any) => ({ date: d.date, total: d.total })), monthLabel: sum.monthLabel, forecast: sum.forecast ?? null } : null;
  return NextResponse.json({ data, finops, layout: pref("dashboard.layout") ?? null, failed }, { headers: { "cache-control": "private, no-store" } });
}
