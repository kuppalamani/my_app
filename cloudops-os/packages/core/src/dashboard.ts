/**
 * The Home dashboard ("command center"), worked out from the owner's own records.
 * Pure: the server route loads the lists, this turns them into numbers, lists and
 * recommendations. Nothing here is invented; an empty input gives zeros and empty lists.
 */
import { goalProgress } from "./progress.js";
import { isDue, masteryOf } from "./interview.js";
import { nextShift } from "./roster.js";
import { estimateDaysLeft } from "./learning-catalog.js";

const MASTERY_LEVEL = { new: 0, learning: 1, strong: 2, mastered: 3 } as const;

type R = Record<string, any>;

export interface DashboardInput {
  now: Date;
  tz?: string;
  tracks: R[]; categories: R[]; resources: R[]; activity: R[];
  goals: R[]; milestones: R[]; tasks: R[]; reminders: R[];
  roster: R[]; work: R[]; achievements: R[]; interviewQuestions: R[];
  projects: R[]; projectMilestones: R[];
  contentItems: R[]; socialPosts: R[]; channels: R[]; brands: R[];
  lessons: R[]; questions: R[]; scenarios: R[]; ebooks: R[]; chapters: R[];
  finops?: { mtd: number; budget?: { limit: number } | null; forecast?: number; spikes?: Array<{ service: string; date: string; amount: number; usual: number }>; isSampleData?: boolean } | null;
  weeklyTargetMinutes?: number;
}

export interface Recommendation { id: string; tone: "urgent" | "warn" | "good" | "info"; title: string; detail: string; href: string; action: string }
export interface CalendarEvent { date: string; time?: string; kind: "shift" | "leave" | "task" | "goal" | "milestone" | "content" | "post" | "reminder"; title: string; href: string }
export interface TimelineItem { at: string; kind: string; title: string; verb: string; href: string }

const DAY = 86400000;
const dayIn = (d: Date, tz: string) => d.toLocaleDateString("en-CA", { timeZone: tz });
const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const words = (s: unknown) => (typeof s === "string" ? s.trim().split(/\s+/).filter(Boolean).length : 0);
const live = (r: R) => r.status !== "archived" && !r.deletedAt;

export function buildDashboard(i: DashboardInput) {
  const tz = i.tz ?? "Asia/Kolkata";
  const today = dayIn(i.now, tz);
  const monthStart = `${today.slice(0, 8)}01`;

  /* ---------- learning ---------- */
  const byDay = new Map<string, number>();
  for (const a of i.activity) byDay.set(String(a.date), (byDay.get(String(a.date)) ?? 0) + Number(a.minutes ?? 0));
  const sumRange = (from: string, to: string) => [...byDay].reduce((s, [d, m]) => (d >= from && d <= to ? s + m : s), 0);
  const series = Array.from({ length: 28 }, (_, k) => { const d = addDays(today, k - 27); return { date: d, minutes: byDay.get(d) ?? 0 }; });
  let streak = 0;
  for (let d = byDay.get(today) ? today : addDays(today, -1); byDay.get(d); d = addDays(d, -1)) streak++;
  const week = sumRange(addDays(today, -6), today), prevWeek = sumRange(addDays(today, -13), addDays(today, -7));
  const videos = i.resources.filter((r) => live(r));
  const doneRes = videos.filter((r) => r.status === "completed").length;
  const remainingMin = videos.filter((r) => r.status !== "completed").reduce((s, r) => s + Math.max(0, Number(r.totalMinutes ?? 0) - Number(r.watchedMinutes ?? 0)), 0);
  const trackName = new Map(i.tracks.map((t) => [t.id, String(t.name)]));
  const resume = videos.filter((r) => r.status === "in_progress" || (r.status !== "completed" && Number(r.watchedMinutes ?? 0) > 0))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
  const nextUp = resume ?? videos.filter((r) => r.status === "available").sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))[0];
  const monthByTrack = new Map<string, number>();
  for (const a of i.activity) if (String(a.date) >= monthStart && a.trackId) monthByTrack.set(a.trackId, (monthByTrack.get(a.trackId) ?? 0) + Number(a.minutes ?? 0));
  const catRows = i.categories.map((c) => {
    const ts = i.tracks.filter((t) => t.categoryId === c.id && live(t));
    const tot = ts.reduce((s, t) => s + Number(t.totalResources ?? 0), 0), dn = ts.reduce((s, t) => s + Number(t.completedResources ?? 0), 0);
    return { id: c.id, name: String(c.name), topics: ts.length, lessons: tot, done: dn, pct: tot ? Math.round((dn / tot) * 100) : 0, order: Number(c.order ?? 100) };
  }).sort((a, b) => a.order - b.order);
  const learning = {
    todayMinutes: byDay.get(today) ?? 0, weekMinutes: week, prevWeekMinutes: prevWeek, monthMinutes: sumRange(monthStart, today), streak, series,
    weeklyTargetMinutes: i.weeklyTargetMinutes ?? 420,
    lessons: videos.length, lessonsDone: doneRes,
    topics: i.tracks.filter(live).length, topicsDone: i.tracks.filter((t) => t.status === "completed").length, topicsActive: i.tracks.filter((t) => t.status === "in_progress").length,
    categories: catRows,
    remainingMinutes: Math.round(remainingMin),
    daysLeft: estimateDaysLeft(remainingMin, i.activity.map((a) => ({ date: String(a.date), minutes: Number(a.minutes ?? 0) })), today),
    mostStudied: [...monthByTrack].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, m]) => ({ id, name: trackName.get(id) ?? "Topic", minutes: m })),
    next: nextUp ? { id: nextUp.id, title: String(nextUp.title), trackId: nextUp.trackId, topic: trackName.get(nextUp.trackId) ?? "", minutesLeft: Math.max(0, Math.round(Number(nextUp.totalMinutes ?? 0) - Number(nextUp.watchedMinutes ?? 0))), resume: nextUp === resume } : null,
  };

  /* ---------- goals ---------- */
  const goalRows = i.goals.filter((g) => !["completed", "archived", "cancelled"].includes(g.status)).map((g) => {
    const ms = i.milestones.filter((m) => m.goalId === g.id);
    const pct = goalProgress(ms as Array<{ status: string }>);
    const start = String(g.startDate ?? String(g.createdAt ?? "").slice(0, 10) ?? today);
    let expected: number | null = null, daysLeft: number | null = null;
    if (g.targetDate) {
      daysLeft = daysBetween(today, g.targetDate);
      const span = Math.max(1, daysBetween(start, g.targetDate));
      expected = Math.max(0, Math.min(100, Math.round((daysBetween(start, today) / span) * 100)));
    }
    const state = daysLeft !== null && daysLeft < 0 ? "overdue" : expected !== null && ms.length && pct + 15 < expected ? "behind" : "on_track";
    return { id: g.id, title: String(g.title), category: String(g.category ?? ""), pct, expected, daysLeft, targetDate: g.targetDate ?? null, milestones: ms.length, milestonesDone: ms.filter((m) => m.status === "completed").length, state };
  }).sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));
  const goals = { active: goalRows.length, completed: i.goals.filter((g) => g.status === "completed").length, avgPct: goalRows.length ? Math.round(goalRows.reduce((s, g) => s + g.pct, 0) / goalRows.length) : 0, behind: goalRows.filter((g) => g.state !== "on_track").length, rows: goalRows.slice(0, 6) };

  /* ---------- tasks and today ---------- */
  const open = i.tasks.filter((t) => t.status !== "done" && live(t));
  const overdue = open.filter((t) => t.dueDate && t.dueDate < today).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  const dueToday = open.filter((t) => t.dueDate === today).sort((a, b) => String(a.dueTime ?? "99").localeCompare(String(b.dueTime ?? "99")));
  const doneWeek = i.tasks.filter((t) => t.status === "done" && t.completedAt && dayIn(new Date(t.completedAt), tz) >= addDays(today, -6)).length;
  const up = nextShift(i.roster as Array<{ date: string; status?: string; startTime?: string; endTime?: string }>, i.now, tz);
  const hhmm = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });
  const shift = up ? { date: up.shift.date, label: String((up.shift as R).shift ?? "shift"), start: up.start.toISOString(), end: up.end.toISOString(), startText: hhmm(up.start), endText: hhmm(up.end), inProgress: up.inProgress, hoursAway: Math.round(((up.start.getTime() - i.now.getTime()) / 3600000) * 10) / 10 } : null;
  const today_ = {
    date: today, shift,
    overdue: overdue.slice(0, 6).map((t) => ({ id: t.id, title: String(t.title), dueDate: t.dueDate })), overdueCount: overdue.length,
    dueToday: dueToday.slice(0, 8).map((t) => ({ id: t.id, title: String(t.title), dueTime: t.dueTime ?? null, status: t.status })), dueTodayCount: dueToday.length,
    openTasks: open.length, doneThisWeek: doneWeek,
    interviewDue: i.interviewQuestions.filter((q) => isDue(q as never, today)).length,
  };

  /* ---------- work and career ---------- */
  const workMonth = i.work.filter((w) => String(w.date ?? "") >= monthStart);
  const byCat = new Map<string, number>(); for (const w of workMonth) byCat.set(String(w.category ?? "daily"), (byCat.get(String(w.category ?? "daily")) ?? 0) + 1);
  const masteryAvg = i.interviewQuestions.length ? Math.round((i.interviewQuestions.reduce((s, q) => s + MASTERY_LEVEL[masteryOf(q as never)], 0) / (i.interviewQuestions.length * 3)) * 100) : 0;
  const monthKey = today.slice(0, 7);
  const career = {
    workThisMonth: workMonth.length, incidentsThisMonth: workMonth.filter((w) => w.category === "incident").length,
    workByCategory: [...byCat].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => ({ k, n })),
    achievements: i.achievements.length,
    latestAchievements: [...i.achievements].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 3).map((a) => ({ id: a.id, title: String(a.title), date: a.date })),
    interviewQuestions: i.interviewQuestions.length, interviewMastery: masteryAvg,
    shiftsThisMonth: i.roster.filter((s) => String(s.date).startsWith(monthKey) && (s.status ?? "working") === "working").length,
    leaveAhead: i.roster.filter((s) => s.status === "leave" && s.date >= today && s.date <= addDays(today, 30)).length,
  };

  /* ---------- projects ---------- */
  const projects = i.projects.filter((p) => !["archived", "completed"].includes(p.status)).map((p) => {
    const ms = i.projectMilestones.filter((m) => m.projectId === p.id);
    const dn = ms.filter((m) => m.status === "done").length;
    return { id: p.id, title: String(p.title), status: String(p.status), milestones: ms.length, done: dn, pct: ms.length ? Math.round((dn / ms.length) * 100) : 0 };
  }).sort((a, b) => (a.status === "in_progress" ? -1 : 0) - (b.status === "in_progress" ? -1 : 0)).slice(0, 5);

  /* ---------- creator ---------- */
  const STAGES = ["idea", "research", "script", "video", "editing", "review", "scheduled", "published"];
  const brandRow = (key: string) => {
    const items = i.contentItems.filter((c) => c.brand === key && live(c));
    const b = i.brands.find((x) => x.key === key);
    return {
      key, name: String(b?.name ?? (key === "kids" ? "Kids" : "Learn with Mani")), setupDone: Array.isArray(b?.setupDone) ? b.setupDone.length : 0,
      total: items.length,
      stages: STAGES.map((s) => ({ s, n: items.filter((c) => (c.stage ?? "idea") === s).length })),
      published30: items.filter((c) => c.stage === "published" && String(c.publishDate ?? c.updatedAt ?? "").slice(0, 10) >= addDays(today, -30)).length,
      upcoming: items.filter((c) => c.publishDate && c.publishDate >= today && c.publishDate <= addDays(today, 7) && c.stage !== "published").length,
    };
  };
  const postStatus = ["idea", "draft", "review", "approved", "scheduled", "published"].map((s) => ({ s, n: i.socialPosts.filter((p) => p.status === s).length }));
  const creator = { brands: [brandRow("kids"), brandRow("cloud")], posts: postStatus, channels: i.channels.map((c) => ({ id: c.id, name: String(c.name), platform: c.platform, roadmapDone: Array.isArray(c.roadmapDone) ? c.roadmapDone.length : 0 })) };

  /* ---------- academy and ebooks ---------- */
  const pub = (rs: R[]) => ({ published: rs.filter((r) => r.visibility === "public").length, drafts: rs.filter((r) => r.visibility !== "public" && live(r)).length });
  const academy = { lessons: pub(i.lessons), questions: pub(i.questions), scenarios: pub(i.scenarios) };
  const ebooks = i.ebooks.filter(live).map((b) => {
    const ch = i.chapters.filter((c) => c.ebookId === b.id);
    return { id: b.id, title: String(b.title), status: String(b.status ?? "draft"), chapters: ch.length, final: ch.filter((c) => c.status === "final").length, review: ch.filter((c) => c.status === "review").length, words: ch.reduce((s, c) => s + words(c.body), 0), pct: ch.length ? Math.round((ch.filter((c) => c.status === "final").length / ch.length) * 100) : 0 };
  });

  /* ---------- calendar: next 14 days ---------- */
  const end = addDays(today, 13);
  const inWin = (d?: string) => !!d && d >= today && d <= end;
  const cal: CalendarEvent[] = [];
  for (const s of i.roster) if (inWin(s.date)) {
    const st = s.status ?? "working";
    if (st === "working" || st === "on_call") cal.push({ date: s.date, time: s.startTime, kind: "shift", title: `${st === "on_call" ? "On call" : `${String(s.shift ?? "").replace(/^\w/, (c: string) => c.toUpperCase())} shift`}${s.startTime ? ` ${s.startTime}–${s.endTime ?? ""}` : ""}`, href: "/app/roster" });
    else if (st === "leave" || st === "holiday") cal.push({ date: s.date, kind: "leave", title: st === "leave" ? "Leave" : "Holiday", href: "/app/roster" });
  }
  for (const t of open) if (inWin(t.dueDate)) cal.push({ date: t.dueDate, time: t.dueTime, kind: "task", title: String(t.title), href: "/app/goals" });
  for (const g of goalRows) if (inWin(g.targetDate ?? undefined)) cal.push({ date: g.targetDate!, kind: "goal", title: `Goal due: ${g.title}`, href: "/app/goals" });
  for (const m of i.milestones) if (m.status !== "completed" && inWin(m.targetDate)) cal.push({ date: m.targetDate, kind: "milestone", title: String(m.title), href: "/app/goals" });
  for (const c of i.contentItems) if (c.stage !== "published" && inWin(c.publishDate)) cal.push({ date: c.publishDate, kind: "content", title: `${c.brand === "kids" ? "Kids" : "Learn with Mani"}: ${c.title}`, href: "/app/brands" });
  for (const p of i.socialPosts) if (p.scheduledAt && p.status !== "published") { const d = dayIn(new Date(p.scheduledAt), tz); if (inWin(d)) cal.push({ date: d, time: hhmm(new Date(p.scheduledAt)), kind: "post", title: `${String(p.platform)} post`, href: "/app/social" }); }
  for (const r of i.reminders) if (r.status === "scheduled" && r.fireAt) { const d = dayIn(new Date(r.fireAt), tz); if (inWin(d)) cal.push({ date: d, time: hhmm(new Date(r.fireAt)), kind: "reminder", title: String(r.type ?? "Reminder").replace(/_/g, " "), href: "/app/notifications" }); }
  cal.sort((a, b) => a.date.localeCompare(b.date) || String(a.time ?? "").localeCompare(String(b.time ?? "")));

  /* ---------- timeline: latest changes everywhere ---------- */
  const tl: TimelineItem[] = [];
  const push = (rs: R[], kind: string, title: (r: R) => string, href: (r: R) => string) => {
    for (const r of rs) if (r.updatedAt) tl.push({ at: String(r.updatedAt), kind, title: title(r), verb: r.createdAt && Math.abs(Date.parse(r.updatedAt) - Date.parse(r.createdAt)) < 60000 ? "added" : "updated", href: href(r) });
  };
  push(i.tasks, "Task", (r) => r.status === "done" ? `Done: ${r.title}` : String(r.title), () => "/app/goals");
  push(i.goals, "Goal", (r) => String(r.title), () => "/app/goals");
  push(i.work, "Work", (r) => String(r.title), () => "/app/work");
  push(i.achievements, "Achievement", (r) => String(r.title), () => "/app/work");
  push(i.resources.filter((r) => r.status === "completed"), "Lesson", (r) => `Completed: ${r.title}`, (r) => `/app/learning?topic=${r.trackId}`);
  push(i.lessons, "Academy", (r) => String(r.title), () => "/app/academy");
  push(i.contentItems, "Content", (r) => String(r.title), () => "/app/brands");
  push(i.chapters, "eBook", (r) => String(r.title), () => "/app/ebooks");
  push(i.projects, "Project", (r) => String(r.title), () => "/app/projects");
  tl.sort((a, b) => b.at.localeCompare(a.at));

  /* ---------- recommendations, strongest first ---------- */
  const rec: Recommendation[] = [];
  if (overdue.length) rec.push({ id: "overdue", tone: "urgent", title: `${overdue.length} task${overdue.length > 1 ? "s are" : " is"} overdue`, detail: `Oldest: ${overdue[0]!.title} (due ${overdue[0]!.dueDate})`, href: "/app/goals", action: "Review tasks" });
  if (shift && !shift.inProgress && shift.hoursAway <= 12) rec.push({ id: "shift", tone: "info", title: `${shift.label.replace(/^\w/, (c) => c.toUpperCase())} shift at ${shift.startText}`, detail: `Starts in ${shift.hoursAway < 1 ? "under an hour" : `${Math.round(shift.hoursAway)} hours`}. Plan study around it.`, href: "/app/roster", action: "Open roster" });
  for (const g of goalRows.filter((x) => x.state !== "on_track").slice(0, 2)) rec.push({ id: `goal-${g.id}`, tone: g.state === "overdue" ? "urgent" : "warn", title: g.state === "overdue" ? `Goal past its date: ${g.title}` : `Behind on: ${g.title}`, detail: g.state === "overdue" ? `Target was ${g.targetDate}. ${g.pct}% done. Move the date or finish it.` : `${g.pct}% done, but ${g.expected}% of the time has passed.`, href: "/app/goals", action: "Open goal" });
  if (!learning.todayMinutes && streak > 0) rec.push({ id: "streak", tone: "warn", title: `Keep your ${streak}-day learning streak`, detail: learning.next ? `${learning.next.resume ? "Resume" : "Start"} “${learning.next.title}”${learning.next.minutesLeft ? `, about ${learning.next.minutesLeft} min left` : ""}.` : "Any study today keeps it going.", href: learning.next ? `/app/learning?topic=${learning.next.trackId}` : "/app/learning", action: "Study now" });
  else if (learning.next) rec.push({ id: "next", tone: "info", title: `${learning.next.resume ? "Continue" : "Up next"}: ${learning.next.title}`, detail: `${learning.next.topic}${learning.next.minutesLeft ? ` · about ${learning.next.minutesLeft} min left` : ""}`, href: `/app/learning?topic=${learning.next.trackId}`, action: learning.next.resume ? "Resume" : "Start" });
  if (week < learning.weeklyTargetMinutes * 0.5 && i.activity.length) rec.push({ id: "week", tone: "warn", title: "Learning is below your weekly target", detail: `${Math.round(week / 6) / 10}h in the last 7 days against ${Math.round(learning.weeklyTargetMinutes / 6) / 10}h.`, href: "/app/learning", action: "Plan study" });
  if (today_.interviewDue) rec.push({ id: "interview", tone: "info", title: `${today_.interviewDue} interview card${today_.interviewDue > 1 ? "s" : ""} due for review`, detail: `Current mastery ${masteryAvg}%.`, href: "/app/interviews", action: "Practise" });
  if (i.finops?.budget?.limit && i.finops.mtd >= i.finops.budget.limit * 0.8) rec.push({ id: "budget", tone: i.finops.mtd >= i.finops.budget.limit ? "urgent" : "warn", title: `AWS spend at ${Math.round((i.finops.mtd / i.finops.budget.limit) * 100)}% of budget`, detail: `$${i.finops.mtd.toFixed(2)} of $${i.finops.budget.limit} this month.`, href: "/app/finops", action: "Check costs" });
  if (i.finops?.spikes?.length) rec.push({ id: "spike", tone: "warn", title: "Cost spike detected", detail: `${i.finops.spikes[0]!.service}: $${i.finops.spikes[0]!.amount.toFixed(2)} on ${i.finops.spikes[0]!.date}.`, href: "/app/finops", action: "Investigate" });
  if (academy.lessons.drafts) rec.push({ id: "academy", tone: "info", title: `${academy.lessons.drafts} Academy lesson${academy.lessons.drafts > 1 ? "s" : ""} not published yet`, detail: "Review and publish to show them on Learn with Mani.", href: "/app/academy", action: "Review" });
  const reviewCh = ebooks.reduce((s, b) => s + b.review, 0);
  if (reviewCh) rec.push({ id: "ebook", tone: "info", title: `${reviewCh} eBook chapter${reviewCh > 1 ? "s" : ""} waiting for review`, detail: ebooks.filter((b) => b.review).map((b) => b.title).join(", "), href: "/app/ebooks", action: "Review" });
  if (!rec.length) rec.push({ id: "clear", tone: "good", title: "All clear", detail: "Nothing overdue and every goal is on track.", href: "/app/goals", action: "Plan ahead" });

  /* ---------- headline ---------- */
  const overview = {
    learningWeekMinutes: week, learningDeltaPct: prevWeek ? Math.round(((week - prevWeek) / prevWeek) * 100) : null, streak,
    lessonsPct: videos.length ? Math.round((doneRes / videos.length) * 100) : 0,
    goalsAvgPct: goals.avgPct, goalsBehind: goals.behind,
    tasksOpen: open.length, tasksOverdue: overdue.length,
    workThisMonth: workMonth.length,
    published: academy.lessons.published + academy.questions.published + academy.scenarios.published,
    finopsMtd: i.finops?.mtd ?? null, finopsBudget: i.finops?.budget?.limit ?? null, finopsSample: !!i.finops?.isSampleData,
  };

  return { generatedAt: i.now.toISOString(), today: today_, overview, learning, goals, career, projects, creator, academy, ebooks, calendar: cal.slice(0, 40), timeline: tl.slice(0, 15), recommendations: rec.slice(0, 6) };
}

export type Dashboard = ReturnType<typeof buildDashboard>;

export const DASHBOARD_WIDGETS = [
  { id: "focus", label: "Today's focus" },
  { id: "recommendations", label: "Recommendations" },
  { id: "learning", label: "Learning analytics" },
  { id: "goals", label: "Goals" },
  { id: "calendar", label: "Next 14 days" },
  { id: "career", label: "Work and career" },
  { id: "projects", label: "Projects" },
  { id: "creator", label: "Creator studio" },
  { id: "academy", label: "Academy and eBooks" },
  { id: "finops", label: "AWS costs" },
  { id: "timeline", label: "Recent activity" },
] as const;
export type WidgetId = (typeof DASHBOARD_WIDGETS)[number]["id"];
