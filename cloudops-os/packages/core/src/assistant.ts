/**
 * The workspace assistant: answers questions about the owner's own records from the numbers the
 * dashboard already worked out. Rule-based on purpose: no model, no key, no cost, nothing leaves
 * the app, and it can never invent a figure. Unknown questions return null so the UI can offer search.
 */
import type { Dashboard } from "./dashboard.js";

export interface AssistantReply { text: string; items?: string[]; link?: { href: string; label: string } }

const hm = (m: number) => { const r = Math.round(m); return r >= 60 ? `${Math.floor(r / 60)}h${r % 60 ? ` ${r % 60}m` : ""}` : `${r} min`; };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const RULES: Array<{ re: RegExp; run: (d: Dashboard) => AssistantReply }> = [
  { re: /\b(help|what can you)\b/i, run: () => ({ text: "Ask me about any of these:", items: ["What should I do next?", "When is my next shift?", "How is my learning this week?", "Which goals are behind?", "What is on my calendar?", "How much am I spending on AWS?", "What content is in progress?", "Where are my eBooks?"] }) },
  { re: /\b(shifts?|roster|duty|on.?call|leave)\b/i, run: (d) => {
    const s = d.today.shift;
    return { text: s ? s.inProgress ? `You're on the ${s.label} shift now. It ends at ${s.endText}.` : `Your next shift is ${s.label}, ${s.date}, ${s.startText} to ${s.endText}. That's in about ${s.hoursAway < 48 ? plural(Math.max(1, Math.round(s.hoursAway)), "hour") : plural(Math.round(s.hoursAway / 24), "day")}.` : "There's no upcoming shift in your roster.", link: { href: "/app/roster", label: s ? "Open roster" : "Add your roster" } };
  } },
  { re: /\b(aws (cost|spend|bill)|costs?|spend(ing)?|bill|budget|finops)\b/i, run: (d) => {
    const o = d.overview;
    if (o.finopsMtd == null) return { text: "No cost data yet. Connect your AWS account to see spending here.", link: { href: "/app/finops", label: "Open FinOps" } };
    return { text: `AWS is at $${o.finopsMtd.toFixed(2)} this month${o.finopsBudget ? `, ${Math.round((o.finopsMtd / o.finopsBudget) * 100)}% of your $${o.finopsBudget} budget` : ""}.${o.finopsSample ? " This is sample data, not your real bill." : ""}`, link: { href: "/app/finops", label: "Open FinOps" } };
  } },
  { re: /\b(goals?|behind|milestones?)\b/i, run: (d) => {
    const late = d.goals.rows.filter((g) => g.state !== "on_track");
    const show = late.length ? late : d.goals.rows.slice(0, 4);
    return { text: !d.goals.active ? "You have no active goals." : late.length ? `${plural(d.goals.behind, "goal")} of ${d.goals.active} need${d.goals.behind === 1 ? "s" : ""} attention:` : `All ${d.goals.active} active goals are on track, ${d.goals.avgPct}% done on average.`, items: show.map((g) => `${g.title}: ${g.pct}%${g.state === "overdue" ? ", past its date" : g.expected != null ? `, ${g.expected}% of time used` : ""}`), link: { href: "/app/goals", label: "Open goals" } };
  } },
  { re: /\b(interviews?|cards?|mastery)\b/i, run: (d) => ({ text: `${plural(d.today.interviewDue, "interview card")} due for review. Mastery is ${d.career.interviewMastery}% across ${plural(d.career.interviewQuestions, "question")}.`, link: { href: "/app/interviews", label: "Practise" } }) },
  { re: /\b(e-?books?|books?|chapters?)\b/i, run: (d) => ({ text: d.ebooks.length ? `You have ${plural(d.ebooks.length, "eBook")} in progress:` : "No eBooks started yet.", items: d.ebooks.map((b) => `${b.title}: ${b.final} of ${b.chapters} chapters final`), link: { href: "/app/ebooks", label: "Open eBooks" } }) },
  { re: /\b(academy|quiz(zes)?|website|learn with mani|scenarios?)\b/i, run: (d) => ({ text: `The learning site has ${plural(d.academy.lessons.published, "lesson")}, ${plural(d.academy.questions.published, "question")} and ${plural(d.academy.scenarios.published, "scenario")} live. ${plural(d.academy.lessons.drafts + d.academy.questions.drafts + d.academy.scenarios.drafts, "draft")} still private.`, link: { href: "/app/academy", label: "Open Academy" } }) },
  { re: /\b(content|posts?|videos?|brands?|reels?|kids|instagram|youtube)\b/i, run: (d) => ({ text: "Here's your content pipeline:", items: d.creator.brands.map((b) => `${b.name}: ${plural(b.total, "item")}, ${b.published30} published in 30 days, ${b.upcoming} planned this week`), link: { href: "/app/brands", label: "Open brands" } }) },
  { re: /\b(learn(ing)?|stud(y|ied|ying)|streak|lessons?|topics?|courses?)\b/i, run: (d) => {
    const L = d.learning;
    return { text: `${hm(L.weekMinutes)} in the last 7 days against a ${hm(L.weeklyTargetMinutes)} target. ${L.streak ? `Your streak is ${plural(L.streak, "day")}.` : "No streak yet."}${L.next ? ` ${L.next.resume ? "Pick up" : "Start"} “${L.next.title}” next${L.next.minutesLeft ? ` (${hm(L.next.minutesLeft)} left)` : ""}.` : ""}`, link: { href: L.next ? `/app/learning?topic=${L.next.trackId}` : "/app/learning", label: L.next?.resume ? "Resume" : "Open learning" } };
  } },
  { re: /\b(calendar|week|upcoming|schedule|plan(ned)?)\b/i, run: (d) => ({ text: d.calendar.length ? "Coming up in the next 14 days:" : "Nothing is scheduled in the next 14 days.", items: d.calendar.slice(0, 6).map((e) => `${e.date}${e.time ? ` ${e.time}` : ""}: ${e.title}`) }) },
  { re: /\b(tasks?|today|due|overdue|to.?do)\b/i, run: (d) => ({ text: d.today.dueTodayCount || d.today.overdueCount ? `${plural(d.today.dueTodayCount, "task")} due today and ${d.today.overdueCount} overdue.` : `Nothing is due today. ${plural(d.today.openTasks, "task")} open in total.`, items: [...d.today.overdue.map((t) => `Late: ${t.title}`), ...d.today.dueToday.map((t) => t.title)].slice(0, 6), link: { href: "/app/goals", label: "Open tasks" } }) },
  { re: /\b(next|focus|priorit(y|ies)|recommend|should i|what now)\b/i, run: (d) => ({ text: "In this order:", items: d.recommendations.slice(0, 4).map((r) => `${r.title}. ${r.detail}`), link: d.recommendations[0] ? { href: d.recommendations[0].href, label: d.recommendations[0].action } : undefined }) },
];

/** "What should I do next?" must win over words such as "learn" inside it. */
export function answerFromDashboard(d: Dashboard, question: string): AssistantReply | null {
  const q = question.trim();
  if (!q) return null;
  if (/\bwhat (should|do) i (do|work on|focus)|what'?s next|what next\b/i.test(q)) return RULES.at(-1)!.run(d);
  return RULES.find((r) => r.re.test(q))?.run(d) ?? null;
}
