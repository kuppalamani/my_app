"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DASHBOARD_WIDGETS, type Dashboard as Data, type WidgetId } from "@cloudops/core";
import { api } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";
import { Icon } from "@/components/app/icons";
import { dashboardQuery, type DashboardPayload } from "@/lib/dashboard-query";
import { PathAccordion, TopicRing } from "./LearningPath";

type Payload = DashboardPayload;
type Layout = { order: WidgetId[]; hidden: WidgetId[] };

const ALL = DASHBOARD_WIDGETS.map((w) => w.id) as WidgetId[];
/** Container-based, so panels fit whether the assistant is open or not. */
const SPAN: Record<WidgetId, string> = {
  focus: "@3xl:col-span-6", recommendations: "@3xl:col-span-6", goals: "@3xl:col-span-6", calendar: "@3xl:col-span-6", timeline: "@3xl:col-span-12",
  learning: "@3xl:col-span-12", career: "@3xl:col-span-7", projects: "@3xl:col-span-5", creator: "@3xl:col-span-12", academy: "@3xl:col-span-12", finops: "@3xl:col-span-12",
};
const TABS = [
  { id: "overview", label: "Overview", widgets: ["focus", "goals", "calendar", "recommendations", "timeline"] },
  { id: "learning", label: "Learning", widgets: ["learning"] },
  { id: "career", label: "Career", widgets: ["career", "projects"] },
  { id: "content", label: "Content", widgets: ["creator", "academy"] },
  { id: "costs", label: "Costs", widgets: ["finops"] },
] as const satisfies ReadonlyArray<{ id: string; label: string; widgets: readonly WidgetId[] }>;
type TabId = (typeof TABS)[number]["id"];
const hm = (m: number) => { const r = Math.round(m); return r >= 60 ? `${Math.floor(r / 60)}h ${r % 60 ? `${r % 60}m` : ""}`.trim() : `${r}m`; };
const dayLabel = (d: string, today: string) => {
  const diff = Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  if (diff === 0) return "Today"; if (diff === 1) return "Tomorrow";
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
};
const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${Math.max(1, m)}m ago`; if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
};
const greeting = () => { const h = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

function normalise(l: Payload["layout"]): Layout {
  const order = [...(l?.order ?? []).filter((x): x is WidgetId => ALL.includes(x as WidgetId))];
  for (const id of ALL) if (!order.includes(id)) order.push(id);
  return { order, hidden: (l?.hidden ?? []).filter((x): x is WidgetId => ALL.includes(x as WidgetId)) };
}

/* ------------------------------------------------------------------ */

function Card({ id, title, href, link, children, className = "" }: { id: string; title: string; href?: string; link?: string; children: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={`w-${id}`} className={`@container glass-panel flex min-w-0 flex-col gap-3 p-4 sm:p-5 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={`w-${id}`} className="text-[15px] font-semibold">{title}</h2>
        {href && <Link href={href} className="shrink-0 text-xs text-signal hover:underline">{link ?? "Open"} →</Link>}
      </div>
      {children}
    </section>
  );
}

function Meter({ pct, tone = "var(--color-signal)", marker }: { pct: number; tone?: string; marker?: number | null }) {
  return (
    <span className="relative block h-2 rounded-full bg-tint-strong">
      <span className="block h-full rounded-full" style={{ width: `${Math.min(100, Math.max(pct ? 2 : 0, pct))}%`, background: tone }} />
      {marker != null && <span className="absolute -top-1 h-4 w-0.5 rounded bg-ink" style={{ left: `${Math.min(100, marker)}%` }} title={`Expected by now: ${marker}%`} />}
    </span>
  );
}

function Kpi({ label, value, sub, href, tone }: { label: string; value: string; sub?: React.ReactNode; href: string; tone?: "good" | "bad" | "warn" }) {
  const c = tone === "good" ? "text-ok" : tone === "bad" ? "text-danger-ink" : tone === "warn" ? "text-m-amber" : "text-ink-muted";
  return (
    <Link href={href} className="glass-panel block min-w-0 p-3 transition hover:border-signal sm:p-4">
      <span className="block truncate text-xs text-ink-muted">{label}</span>
      <span className="mt-1 block text-2xl font-semibold tabular-nums leading-tight">{value}</span>
      {sub && <span className={`mt-0.5 block truncate text-xs ${c}`}>{sub}</span>}
    </Link>
  );
}

/* ------------------------------------------------------------------ */

function Focus({ d }: { d: Data }) {
  const t = d.today, s = t.shift;
  return (
    <Card id="focus" title="Today's focus" href="/app/goals" link="All tasks">
      <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
        <Link href="/app/roster" className="rounded-[14px] border border-line p-3 hover:border-signal">
          <span className="text-xs text-ink-muted">{s ? (s.inProgress ? "On shift now" : "Next shift") : "Roster"}</span>
          {s ? <>
            <span className="block text-lg font-semibold capitalize">{s.label} · {s.startText}–{s.endText}</span>
            <span className="text-xs text-ink-muted">{s.inProgress ? `Ends at ${s.endText}` : s.hoursAway < 24 ? `Starts in ${s.hoursAway < 1 ? "under an hour" : `${Math.round(s.hoursAway)}h`}` : dayLabel(s.date, t.date)}</span>
          </> : <span className="block text-sm text-ink-muted">No upcoming shift. Add your roster.</span>}
        </Link>
        <Link href={d.learning.next ? `/app/learning?topic=${d.learning.next.trackId}` : "/app/learning"} className="rounded-[14px] border border-line p-3 hover:border-signal">
          <span className="text-xs text-ink-muted">{d.learning.next?.resume ? "Resume learning" : "Next lesson"}</span>
          {d.learning.next ? <>
            <span className="block truncate text-lg font-semibold">{d.learning.next.title}</span>
            <span className="text-xs text-ink-muted">{d.learning.next.topic}{d.learning.next.minutesLeft ? ` · ${hm(d.learning.next.minutesLeft)} left` : ""}</span>
          </> : <span className="block text-sm text-ink-muted">Add YouTube links to a topic to get a next lesson.</span>}
        </Link>
      </div>
      <div>
        <p className="text-xs text-ink-muted">Due today {t.dueTodayCount ? `· ${t.dueTodayCount}` : ""}{t.overdueCount ? <span className="text-danger-ink"> · {t.overdueCount} overdue</span> : null}</p>
        <ul className="mt-1 grid text-sm">
          {[...t.overdue.map((x) => ({ ...x, late: true, dueTime: null as string | null })), ...t.dueToday.map((x) => ({ ...x, late: false }))].slice(0, 6).map((x) => (
            <li key={x.id} className="flex items-center gap-3 border-t border-line py-2">
              <span className={`w-14 shrink-0 text-xs tabular-nums ${x.late ? "text-danger-ink" : "text-ink-muted"}`}>{x.late ? "late" : x.dueTime ?? "today"}</span>
              <span className="min-w-0 truncate">{x.title}</span>
            </li>
          ))}
          {!t.overdueCount && !t.dueTodayCount && <li className="border-t border-line py-2 text-ink-muted">Nothing due today.</li>}
        </ul>
      </div>
      <p className="mt-auto text-xs text-ink-muted">{t.openTasks} open tasks · {t.doneThisWeek} done in the last 7 days{t.interviewDue ? <> · <Link href="/app/interviews" className="text-signal hover:underline">{t.interviewDue} interview cards due</Link></> : null}</p>
    </Card>
  );
}

function Recs({ d }: { d: Data }) {
  const tone = { urgent: "var(--color-m-red)", warn: "var(--color-m-amber)", good: "var(--color-m-green)", info: "var(--color-m-blue)" } as const;
  return (
    <Card id="recommendations" title="Recommended next">
      <ul className="grid gap-2">
        {d.recommendations.map((r) => (
          <li key={r.id}>
            <Link href={r.href} className="flex gap-3 rounded-[14px] border border-line p-3 hover:border-signal">
              <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: tone[r.tone] }} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{r.title}</span>
                <span className="block text-xs text-ink-muted">{r.detail}</span>
              </span>
              <span className="shrink-0 self-center text-xs font-semibold text-signal">{r.action}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function LearningW({ d }: { d: Data }) {
  const L = d.learning, max = Math.max(60, ...L.series.map((x) => x.minutes)), daily = L.weeklyTargetMinutes / 7;
  return (
    <Card id="learning" title="Learning" href="/app/learning" link="Open learning">
      <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <p className="text-xs text-ink-muted">Minutes per day, last 4 weeks · dashed line is your daily target ({hm(daily)})</p>
          <div className="relative mt-3 flex h-36 items-end gap-[3px] border-b border-line" role="img" aria-label={`Learning minutes per day for 28 days. This week ${hm(L.weekMinutes)}.`}>
            <span className="absolute inset-x-0 border-t border-dashed border-m-amber" style={{ bottom: `${(daily / max) * 100}%` }} />
            {L.series.map((x) => (
              <span key={x.date} title={`${x.date}: ${x.minutes} min`} className="flex-1 rounded-t-[3px]"
                style={{ height: `${Math.max(x.minutes ? 3 : 1, (x.minutes / max) * 100)}%`, background: x.minutes >= daily ? "var(--color-signal)" : x.minutes ? "color-mix(in srgb, var(--color-signal) 50%, transparent)" : "var(--color-tint-strong)" }} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-ink-faint"><span>4 weeks ago</span><span>Today</span></div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm @md:grid-cols-4">
            {[["Today", hm(L.todayMinutes)], ["This week", hm(L.weekMinutes)], ["This month", hm(L.monthMinutes)], ["Streak", `${L.streak} day${L.streak === 1 ? "" : "s"}`]].map(([k, v]) => (
              <div key={k}><dt className="text-xs text-ink-muted">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>
            ))}
          </dl>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-ink-muted">{L.lessonsDone} of {L.lessons} lessons · {L.topicsDone} of {L.topics} topics done{L.remainingMinutes ? ` · ${hm(L.remainingMinutes)} left${L.daysLeft ? `, about ${L.daysLeft} days at your pace` : ""}` : ""}</p>
          <ul className="mt-2 grid gap-2.5">
            {L.categories.filter((c) => c.topics).map((c) => (
              <li key={c.id} className="grid gap-1 text-sm">
                <span className="flex justify-between gap-2"><span className="truncate">{c.name}</span><span className="shrink-0 tabular-nums text-ink-muted">{c.lessons ? `${c.pct}%` : `${c.topics} topics`}</span></span>
                <Meter pct={c.pct} />
              </li>
            ))}
            {!L.categories.length && <li className="text-sm text-ink-muted">Open Learning once to set up your topics.</li>}
          </ul>
          {L.mostStudied.length > 0 && <p className="mt-3 text-xs text-ink-muted">Most studied this month: {L.mostStudied.map((m) => `${m.name} (${hm(m.minutes)})`).join(", ")}</p>}
        </div>
      </div>
    </Card>
  );
}

function Goals({ d }: { d: Data }) {
  return (
    <Card id="goals" title={`Goals · ${d.goals.active} active`} href="/app/goals">
      <ul className="grid gap-3">
        {d.goals.rows.map((g) => (
          <li key={g.id} className="grid gap-1 text-sm">
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate font-medium">{g.title}</span>
              <span className={`shrink-0 text-xs ${g.state === "on_track" ? "text-ink-muted" : g.state === "behind" ? "text-m-amber" : "text-danger-ink"}`}>
                {g.state === "overdue" ? "past date" : g.state === "behind" ? "behind" : g.daysLeft != null ? `${g.daysLeft}d left` : "no date"}
              </span>
            </span>
            <Meter pct={g.pct} tone={g.state === "on_track" ? "var(--color-m-blue)" : g.state === "behind" ? "var(--color-m-amber)" : "var(--color-m-red)"} marker={g.expected} />
            <span className="text-xs text-ink-muted">{g.pct}% · {g.milestonesDone} of {g.milestones} milestones{g.expected != null ? ` · ${g.expected}% of time used` : ""}</span>
          </li>
        ))}
        {!d.goals.rows.length && <li className="text-sm text-ink-muted">No active goals. Set one with a target date to track pace.</li>}
      </ul>
      {d.goals.rows.length > 0 && <p className="mt-auto text-xs text-ink-muted">The tick marks where you should be by now. {d.goals.completed} goals completed so far.</p>}
    </Card>
  );
}

function Calendar({ d }: { d: Data }) {
  const days = useMemo(() => {
    const m = new Map<string, Data["calendar"]>();
    for (const e of d.calendar) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return [...m];
  }, [d.calendar]);
  const ink: Record<string, string> = { shift: "var(--color-m-blue)", leave: "var(--color-m-green)", task: "var(--color-m-amber)", goal: "var(--color-m-red)", milestone: "var(--color-m-red)", content: "var(--color-m-purple)", post: "var(--color-m-purple)", reminder: "var(--color-ink-muted)" };
  return (
    <Card id="calendar" title="Next 14 days" href="/app/roster" link="Roster">
      <ol className="grid max-h-[340px] gap-3 overflow-y-auto pr-1">
        {days.map(([date, evs]) => (
          <li key={date}>
            <p className="text-xs font-semibold text-ink-muted">{dayLabel(date, d.today.date)}</p>
            <ul className="mt-1 grid gap-1">
              {evs.map((e, k) => (
                <li key={k}><Link href={e.href} className="flex items-center gap-2 text-sm hover:underline">
                  <span aria-hidden className="h-2 w-2 shrink-0 rounded-sm" style={{ background: ink[e.kind] }} />
                  <span className="w-11 shrink-0 text-xs tabular-nums text-ink-muted">{e.time ?? ""}</span>
                  <span className="min-w-0 truncate">{e.title}</span>
                </Link></li>
              ))}
            </ul>
          </li>
        ))}
        {!days.length && <li className="text-sm text-ink-muted">Nothing scheduled. Shifts, task due dates, goal dates and planned posts appear here.</li>}
      </ol>
    </Card>
  );
}

function Career({ d }: { d: Data }) {
  const c = d.career, max = Math.max(1, ...c.workByCategory.map((x) => x.n));
  return (
    <Card id="career" title="Work and career" href="/app/work" link="Work log">
      <dl className="grid grid-cols-2 gap-3 text-sm @md:grid-cols-4">
        {[["Logged this month", String(c.workThisMonth)], ["Incidents", String(c.incidentsThisMonth)], ["Shifts this month", String(c.shiftsThisMonth)], ["Interview mastery", `${c.interviewMastery}%`]].map(([k, v]) => (
          <div key={k}><dt className="text-xs text-ink-muted">{k}</dt><dd className="text-lg font-semibold tabular-nums">{v}</dd></div>
        ))}
      </dl>
      <div className="grid grid-cols-1 gap-4 @md:grid-cols-2">
        <div>
          <p className="text-xs text-ink-muted">Work by type this month</p>
          <ul className="mt-2 grid gap-1.5 text-sm">
            {c.workByCategory.map((w) => (
              <li key={w.k} className="grid grid-cols-[minmax(0,110px)_minmax(0,1fr)_24px] items-center gap-2">
                <span className="truncate capitalize">{w.k.replace(/_/g, " ")}</span>
                <span className="h-2 rounded-full bg-tint-strong"><span className="block h-full rounded-full bg-m-blue" style={{ width: `${(w.n / max) * 100}%` }} /></span>
                <span className="text-right tabular-nums">{w.n}</span>
              </li>
            ))}
            {!c.workByCategory.length && <li className="text-ink-muted">Nothing logged this month yet.</li>}
          </ul>
        </div>
        <div>
          <p className="text-xs text-ink-muted">Latest achievements · {c.achievements} total</p>
          <ul className="mt-2 grid gap-1.5 text-sm">
            {c.latestAchievements.map((a) => <li key={a.id} className="truncate">★ {a.title}</li>)}
            {!c.latestAchievements.length && <li className="text-ink-muted">Turn a work log into an achievement to see it here.</li>}
          </ul>
          {c.leaveAhead > 0 && <p className="mt-2 text-xs text-ink-muted">{c.leaveAhead} leave day{c.leaveAhead > 1 ? "s" : ""} in the next 30 days.</p>}
        </div>
      </div>
    </Card>
  );
}

function Projects({ d }: { d: Data }) {
  return (
    <Card id="projects" title="Projects" href="/app/projects">
      <ul className="grid gap-3">
        {d.projects.map((p) => (
          <li key={p.id} className="grid gap-1 text-sm">
            <span className="flex justify-between gap-2"><span className="truncate font-medium">{p.title}</span><span className="shrink-0 text-xs capitalize text-ink-muted">{p.status.replace(/_/g, " ")}</span></span>
            <Meter pct={p.pct} tone="var(--color-m-purple)" />
            <span className="text-xs text-ink-muted">{p.milestones ? `${p.done} of ${p.milestones} milestones` : "No milestones yet"}</span>
          </li>
        ))}
        {!d.projects.length && <li className="text-sm text-ink-muted">No active projects.</li>}
      </ul>
    </Card>
  );
}

function Creator({ d }: { d: Data }) {
  const STAGE = ["idea", "script", "video", "editing", "review", "scheduled", "published"];
  return (
    <Card id="creator" title="Creator studio" href="/app/brands" link="Brands">
      <div className="grid grid-cols-1 gap-4 @md:grid-cols-2">
        {d.creator.brands.map((b) => {
          const st = b.stages.filter((x) => STAGE.includes(x.s)), max = Math.max(1, ...st.map((x) => x.n));
          return (
            <div key={b.key} className="min-w-0 rounded-[14px] border border-line p-3">
              <p className="font-semibold">{b.name}</p>
              <p className="text-xs text-ink-muted">{b.total} items · {b.published30} published in 30 days · {b.upcoming} planned this week</p>
              <ul className="mt-2 grid gap-1 text-xs">
                {st.map((x) => (
                  <li key={x.s} className="grid grid-cols-[70px_minmax(0,1fr)_20px] items-center gap-2">
                    <span className="capitalize text-ink-muted">{x.s}</span>
                    <span className="h-2 rounded-full bg-tint-strong"><span className="block h-full rounded-full bg-m-purple" style={{ width: `${x.n ? Math.max(6, (x.n / max) * 100) : 0}%` }} /></span>
                    <span className="text-right tabular-nums">{x.n}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-ink-muted">Social posts: {d.creator.posts.map((p) => `${p.n} ${p.s}`).join(" · ")}{d.creator.channels.length ? ` · channel setup ${d.creator.channels.map((c) => `${c.name} ${c.roadmapDone}/15`).join(", ")}` : ""}</p>
    </Card>
  );
}

function AcademyW({ d }: { d: Data }) {
  const a = d.academy;
  return (
    <Card id="academy" title="Academy and eBooks" href="/app/academy" link="Academy">
      <dl className="grid grid-cols-3 gap-3 text-sm">
        {([["Lessons", a.lessons], ["Questions", a.questions], ["Scenarios", a.scenarios]] as const).map(([k, v]) => (
          <div key={k}><dt className="text-xs text-ink-muted">{k}</dt><dd className="text-lg font-semibold tabular-nums">{v.published}<span className="text-xs font-normal text-ink-muted"> live</span></dd><dd className="text-xs text-ink-muted">{v.drafts} draft{v.drafts === 1 ? "" : "s"}</dd></div>
        ))}
      </dl>
      <div>
        <p className="text-xs text-ink-muted">eBooks</p>
        <ul className="mt-2 grid gap-2.5">
          {d.ebooks.map((b) => (
            <li key={b.id} className="grid gap-1 text-sm">
              <span className="flex justify-between gap-2"><Link href="/app/ebooks" className="truncate font-medium hover:underline">{b.title}</Link><span className="shrink-0 text-xs capitalize text-ink-muted">{b.status}</span></span>
              <Meter pct={b.pct} tone="var(--color-m-orange)" />
              <span className="text-xs text-ink-muted">{b.final} of {b.chapters} chapters final · {b.review} in review · {b.words.toLocaleString("en-IN")} words</span>
            </li>
          ))}
          {!d.ebooks.length && <li className="text-sm text-ink-muted">No eBooks started.</li>}
        </ul>
      </div>
    </Card>
  );
}

function Finops({ d, f }: { d: Data; f: Payload["finops"] }) {
  const o = d.overview, daily = f?.daily ?? [], max = Math.max(0.01, ...daily.map((x) => x.total));
  return (
    <Card id="finops" title={`AWS costs${f?.monthLabel ? ` · ${f.monthLabel}` : ""}`} href="/app/finops" link="FinOps">
      {daily.length ? <>
        <div className="flex h-28 items-end gap-[3px] border-b border-line" role="img" aria-label={`Daily AWS cost this month, ${daily.length} days`}>
          {daily.map((x) => <span key={x.date} title={`${x.date}: $${x.total.toFixed(2)}`} className="flex-1 rounded-t-[3px] bg-[var(--bar-quiet)]" style={{ height: `${Math.max(2, (x.total / max) * 100)}%` }} />)}
        </div>
        <p className="text-sm">Month to date <b className="tabular-nums">${(o.finopsMtd ?? 0).toFixed(2)}</b>{o.finopsBudget ? <> of ${o.finopsBudget} budget</> : null}{f?.forecast ? <span className="text-ink-muted"> · forecast ${f.forecast.toFixed(2)}</span> : null}{o.finopsSample ? <span className="text-ink-faint"> · sample data</span> : null}</p>
        {o.finopsBudget ? <Meter pct={((o.finopsMtd ?? 0) / o.finopsBudget) * 100} tone={(o.finopsMtd ?? 0) >= o.finopsBudget * 0.8 ? "var(--color-m-red)" : "var(--color-m-green)"} /> : null}
      </> : <p className="text-sm text-ink-muted">No cost data yet. Connect your personal AWS account in FinOps.</p>}
    </Card>
  );
}

function Timeline({ d }: { d: Data }) {
  return (
    <Card id="timeline" title="Recent activity">
      <ol className="grid grid-cols-1 gap-x-8 @md:grid-cols-2 @5xl:grid-cols-3">
        {d.timeline.map((t, k) => (
          <li key={k} className="flex items-baseline gap-3 border-t border-line py-2 text-sm">
            <span className="w-16 shrink-0 text-xs tabular-nums text-ink-faint">{ago(t.at)}</span>
            <Link href={t.href} className="min-w-0 truncate hover:underline"><span className="text-ink-muted">{t.kind} {t.verb}:</span> {t.title}</Link>
          </li>
        ))}
        {!d.timeline.length && <li className="text-sm text-ink-muted">Changes you make anywhere in the workspace show up here.</li>}
      </ol>
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function Customize({ open, onClose, layout, onSave }: { open: boolean; onClose: () => void; layout: Layout; onSave: (l: Layout) => Promise<void> }) {
  const [l, setL] = useState(layout);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(false);
  if (open !== last) { setLast(open); if (open) setL(layout); }
  const move = (i: number, by: -1 | 1) => setL((x) => { const o = [...x.order]; const j = i + by; if (j < 0 || j >= o.length) return x; [o[i], o[j]] = [o[j]!, o[i]!]; return { ...x, order: o }; });
  const label = (id: WidgetId) => DASHBOARD_WIDGETS.find((w) => w.id === id)!.label;
  return (
    <Dialog open={open} onClose={onClose} title="Customize your dashboard">
      <p className="text-sm text-ink-muted">Choose which panels to show and their order. Saved to your account, so every device uses it.</p>
      <ol className="mt-3 grid gap-1">
        {l.order.map((id, i) => (
          <li key={id} className="flex items-center gap-2 rounded-[8px] border border-line px-3 py-2">
            <input id={`cw-${id}`} type="checkbox" checked={!l.hidden.includes(id)} onChange={(e) => setL((x) => ({ ...x, hidden: e.target.checked ? x.hidden.filter((h) => h !== id) : [...x.hidden, id] }))} />
            <label htmlFor={`cw-${id}`} className="flex-1 text-sm">{label(id)}</label>
            <button type="button" className="px-2 text-ink-muted disabled:opacity-30" disabled={i === 0} aria-label={`Move ${label(id)} up`} onClick={() => move(i, -1)}>▲</button>
            <button type="button" className="px-2 text-ink-muted disabled:opacity-30" disabled={i === l.order.length - 1} aria-label={`Move ${label(id)} down`} onClick={() => move(i, 1)}>▼</button>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        <button className="btn btn-quiet" onClick={() => setL({ order: [...ALL], hidden: [] })}>Reset to default</button>
        <span className="flex gap-2"><button className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy} onClick={async () => { setBusy(true); try { await onSave(l); onClose(); } finally { setBusy(false); } }}>{busy ? "Saving…" : "Save"}</button></span>
      </div>
    </Dialog>
  );
}

export function Dashboard() {
  const qc = useQueryClient();
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const q = useQuery(dashboardQuery);
  const [tab, setTab] = useState<TabId>("overview");
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});
  const layout = normalise(q.data?.layout ?? null);
  const saveLayout = async (l: Layout) => {
    try {
      const prefs = await api.listAll("preferences");
      const cur = prefs.find((p) => p.key === "dashboard.layout");
      if (cur) await api.update("preferences", await api.get("preferences", cur.id), { value: l });
      else await api.create("preferences", { key: "dashboard.layout", value: l });
      await qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast({ kind: "ok", text: "Dashboard layout saved." });
    } catch (e) { toast({ kind: "error", text: e instanceof Error ? e.message : "Could not save." }); throw e; }
  };

  if (q.isError) return <p role="alert" className="glass-card p-4 text-danger-ink">{(q.error as Error).message} <button className="underline" onClick={() => q.refetch()}>Try again</button></p>;
  if (!q.data) return (
    <div className="dash grid gap-3 p-5" aria-busy="true">
      <div className="skeleton h-14 w-72" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 8 }, (_, k) => <div key={k} className="skeleton h-24" />)}</div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12"><div className="skeleton h-72 lg:col-span-7" /><div className="skeleton h-72 lg:col-span-5" /></div>
    </div>
  );

  const d = q.data.data, o = d.overview;
  const date = new Date(`${d.today.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const W: Record<WidgetId, React.ReactNode> = {
    focus: <Focus d={d} />, recommendations: <Recs d={d} />, learning: <LearningW d={d} />, goals: <Goals d={d} />, calendar: <Calendar d={d} />,
    career: <Career d={d} />, projects: <Projects d={d} />, creator: <Creator d={d} />, academy: <AcademyW d={d} />, finops: <Finops d={d} f={q.data.finops} />, timeline: <Timeline d={d} />,
  };

  const shift = d.today.shift, next = d.learning.next;
  const shown = layout.order.filter((id) => !layout.hidden.includes(id) && (TABS.find((t) => t.id === tab)!.widgets as readonly string[]).includes(id));
  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab), step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const to = TABS[(i + step + TABS.length) % TABS.length]!.id;
    setTab(to); tabRefs.current[to]?.focus();
  };
  const facts: Array<[string, React.ReactNode, string]> = [
    [shift?.inProgress ? "On shift until" : "Next shift", shift ? (shift.inProgress ? shift.endText : `${dayLabel(shift.date, d.today.date)}, ${shift.startText}`) : "Not set", "/app/roster"],
    ["Learning streak", `${o.streak} day${o.streak === 1 ? "" : "s"}`, "/app/learning"],
    ["Open tasks", <>{o.tasksOpen}{o.tasksOverdue ? <span className="text-danger-ink"> · {o.tasksOverdue} late</span> : null}</>, "/app/goals"],
    ["Goals progress", <>{o.goalsAvgPct}%{o.goalsBehind ? <span className="text-m-amber"> · {o.goalsBehind} behind</span> : null}</>, "/app/goals"],
    ["Interview cards due", d.today.interviewDue, "/app/interviews"],
    ["AWS this month", o.finopsMtd == null ? "Not connected" : <>${o.finopsMtd.toFixed(2)}{o.finopsSample ? <span className="font-normal text-ink-muted"> sample</span> : null}</>, "/app/finops"],
  ];

  return (
    <div className="dash @container pb-10">
      <div className="relative border-b border-line px-4 pb-5 pt-5 sm:px-6">
        <div aria-hidden className="ws-grid pointer-events-none absolute left-0 top-0 h-32 w-72" />
        <div className="relative grid gap-5 @3xl:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
          <header className="flex min-w-0 flex-col items-start">
            <span aria-hidden className="ws-heroicon flex h-14 w-14 items-center justify-center rounded-2xl"><Icon name="/app" size={22} /></span>
            <p className="mt-auto pt-6 text-sm text-ink-muted">{date}</p>
            <h1 className="mt-0.5 text-[26px] font-semibold">{greeting()}, Mani</h1>
            <p className="mt-1.5 max-w-[56ch] text-[15px] text-ink-muted">
              {next ? <>{next.resume ? "Pick up" : "Start"} <Link href={`/app/learning?topic=${next.trackId}`} className="font-medium text-signal hover:underline">{next.title}</Link>{next.minutesLeft ? <>, {hm(next.minutesLeft)} left</> : null}. </> : null}
              {o.tasksOverdue ? <><Link href="/app/goals" className="font-medium text-signal hover:underline">{o.tasksOverdue} task{o.tasksOverdue > 1 ? "s are" : " is"} overdue</Link>.</> : d.today.dueTodayCount ? <><Link href="/app/goals" className="font-medium text-signal hover:underline">{d.today.dueTodayCount} due today</Link>.</> : "Nothing is overdue."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link href={next ? `/app/learning?topic=${next.trackId}` : "/app/learning"} className="btn btn-primary"><Icon name="play" size={16} />{next?.resume ? "Resume learning" : "Start learning"}</Link>
              <button className="btn btn-quiet" onClick={() => setEdit(true)}><Icon name="sliders" size={17} />Customize</button>
              <button className="btn btn-quiet w-11 px-0" aria-label="Refresh" title="Refresh" onClick={() => q.refetch()} disabled={q.isFetching}><Icon name="refresh" size={17} className={q.isFetching ? "animate-spin" : ""} /></button>
            </div>
          </header>
          <section aria-labelledby="now-h" className="glass-panel p-5">
            <h2 id="now-h" className="font-semibold">Right now</h2>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
              {facts.map(([k, v, href]) => <div key={k} className="min-w-0"><dt className="text-[13px] text-ink-muted">{k}</dt><dd className="font-medium tabular-nums"><Link href={href} className="hover:text-signal hover:underline">{v}</Link></dd></div>)}
            </dl>
          </section>
        </div>
      </div>

      <div className="grid gap-4 px-4 pt-5 sm:px-6">
        {q.data.failed.length > 0 && <p role="status" className="glass-card p-3 text-sm text-m-amber">Some data couldn&apos;t load ({q.data.failed.join(", ")}). The rest is up to date.</p>}
        <div role="tablist" aria-label="Dashboard sections" onKeyDown={onKey} className="ws-scroll flex gap-1 overflow-x-auto rounded-full bg-tint-strong p-1">
          {TABS.map((t) => <button key={t.id} ref={(el) => { tabRefs.current[t.id] = el; }} role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls="dash-panel" tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)} className="ws-tab min-h-11 flex-1 whitespace-nowrap rounded-full px-4 text-[15px]">{t.label}</button>)}
        </div>

        <div key={tab} role="tabpanel" id="dash-panel" aria-labelledby={`tab-${tab}`} className="rise grid gap-4">
          {tab === "learning" && (
            <div className="grid grid-cols-1 items-start gap-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(260px,320px)]"><PathAccordion d={d} /><TopicRing d={d} /></div>
          )}
          {tab === "overview" && (
            <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
              <Kpi label="Learning, last 7 days" value={hm(o.learningWeekMinutes)} href="/app/learning" tone={o.learningDeltaPct == null ? undefined : o.learningDeltaPct >= 0 ? "good" : "bad"}
                sub={o.learningDeltaPct == null ? "First week tracked" : `${o.learningDeltaPct >= 0 ? "▲" : "▼"} ${Math.abs(o.learningDeltaPct)}% vs week before`} />
              <Kpi label="Lessons done" value={`${o.lessonsPct}%`} href="/app/learning" sub={`${d.learning.lessonsDone} of ${d.learning.lessons}`} />
              <Kpi label="Work logged" value={String(o.workThisMonth)} href="/app/work" sub="This month" />
              <Kpi label="Live on learning site" value={String(o.published)} href="/app/academy" sub="Lessons, labs, questions" />
            </div>
          )}
          {shown.length > 0 && <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-12">
            {shown.map((id) => <div key={id} className={`flex min-w-0 ${SPAN[id]} [&>section]:flex-1`}>{W[id]}</div>)}
          </div>}
          {!shown.length && tab !== "learning" && tab !== "overview" && <p className="glass-panel p-6 text-center text-sm text-ink-muted">Every panel in this tab is hidden. <button className="font-semibold text-signal hover:underline" onClick={() => setEdit(true)}>Choose panels</button></p>}
        </div>
      </div>
      <Customize open={edit} onClose={() => setEdit(false)} layout={layout} onSave={saveLayout} />
    </div>
  );
}
