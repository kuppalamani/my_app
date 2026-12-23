"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { INTERVIEW_CATEGORY_LABEL, dayInTz, goalProgress, isDue, masteryOf, nextShift, shortServiceName } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";

const TZ = "Asia/Kolkata";
const WEEK_TARGET_H = 10;
const DAY_TARGET_H = WEEK_TARGET_H / 7;
const SPAN_H = 14; // the timeline shows 14 hours
type Shift = Rec & { date: string; status: string; shift?: string; startTime?: string; endTime?: string };

const pane = "glass-panel rise flex flex-col gap-2.5 p-4";
const PaneTitle = ({ id, dot, n, children }: { id: string; dot: string; n: number; children: React.ReactNode }) => (
  <h2 id={id} className="text-[13px] font-medium text-ink-muted"><span aria-hidden style={{ color: dot }}>●</span> [{n}] {children}</h2>
);
const Skeleton = ({ h = "h-24" }: { h?: string }) => <div className={`skeleton w-full ${h}`} />;
const hhmm = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
const hourOf = (d: Date) => Number(d.toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: TZ })) % 24;
const MASTERY_LEVEL = { new: 0, learning: 1, strong: 2, mastered: 3 } as const;

export function Dashboard() {
  const roster = useQuery({ queryKey: ["roster"], queryFn: async () => (await api.listAll("roster")) as Shift[] });
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => api.listAll("tasks") });
  const tracks = useQuery({ queryKey: ["learning-tracks"], queryFn: () => api.listAll("learning-tracks") });
  const stats = useQuery({ queryKey: ["learning-stats", "all"], queryFn: () => api.learning.stats() });
  const logs = useQuery({ queryKey: ["learning-activity"], queryFn: () => api.list("learning-activity", { limit: "20" }) });
  const goals = useQuery({ queryKey: ["goals"], queryFn: () => api.listAll("goals") });
  const milestones = useQuery({ queryKey: ["milestones"], queryFn: () => api.listAll("milestones") });
  const questions = useQuery({ queryKey: ["interview-questions"], queryFn: () => api.listAll("interview-questions") });
  const finops = useQuery({ queryKey: ["finops"], queryFn: api.finops.summary });
  const posts = useQuery({ queryKey: ["social-posts"], queryFn: () => api.listAll("social-posts") });

  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  const today = dayInTz(now, TZ);
  const tomorrow = dayInTz(new Date(now.getTime() + 86400000), TZ);

  // [1] Tonight: a 14-hour window starting on the even hour at or before two hours ago.
  const startH = Math.floor(((hourOf(now) - 2 + 24) % 24) / 2) * 2;
  const winStart = useMemo(() => {
    const d = new Date(now); d.setMinutes(0, 0, 0);
    while (hourOf(d) !== startH) d.setTime(d.getTime() - 3600000);
    return d.getTime();
  }, [now, startH]);
  const pos = (t: number) => Math.max(0, Math.min(100, ((t - winStart) / (SPAN_H * 3600000)) * 100));
  const up = nextShift(roster.data ?? [], now);
  const shiftBar = up && up.start.getTime() < winStart + SPAN_H * 3600000 ? { left: pos(up.start.getTime()), right: pos(up.end.getTime()) } : null;
  const plans = (tasks.data ?? [])
    .filter((t) => t.status !== "done" && t.dueTime && (t.dueDate === today || t.dueDate === tomorrow))
    .map((t) => {
      const at = new Date(`${t.dueDate}T${t.dueTime}:00+05:30`).getTime();
      return { id: t.id, at, time: String(t.dueTime), text: String(t.title) };
    })
    .filter((p) => p.at >= winStart && p.at <= winStart + SPAN_H * 3600000);
  const rows = [
    ...(up ? [{ id: "start", at: up.start.getTime(), time: hhmm(up.start), tag: "shift", ink: "var(--color-m-blue)", text: `${up.inProgress ? "started" : "starts"} · ${String(up.shift.shift ?? "shift").replace(/_/g, " ")}` },
      { id: "end", at: up.end.getTime(), time: hhmm(up.end), tag: "worklog", ink: "var(--color-ink-muted)", text: "shift ends · log your work" }] : []),
    ...plans.map((p) => ({ ...p, tag: "plan", ink: "var(--color-m-amber)" })),
  ].filter((r) => r.at >= winStart && r.at <= winStart + SPAN_H * 3600000).sort((a, b) => a.at - b.at);
  const ticks = Array.from({ length: SPAN_H / 2 + 1 }, (_, i) => ({ left: (i * 2 / SPAN_H) * 100, label: String((startH + i * 2) % 24).padStart(2, "0") }));

  // [2] This week: learning hours per day against the daily target, plus three progress bars.
  const days = (stats.data?.week ?? []) as Array<{ date: string; label: string; minutes: number; future: boolean }>;
  const weekHours = (stats.data?.weekMinutes ?? 0) / 60;
  const topH = Math.max(DAY_TARGET_H * 1.6, ...days.map((d) => d.minutes / 60));
  const due = (questions.data ?? []).filter((q) => isDue(q as never, today)).length;
  const reviewedToday = (questions.data ?? []).filter((q) => String(q.lastReviewedAt ?? "").slice(0, 10) === today).length;
  const activeGoals = (goals.data ?? []).filter((g) => g.status === "in_progress" || g.status === "not_started");
  const avgGoal = activeGoals.length ? activeGoals.reduce((a, g) => a + goalProgress((milestones.data ?? []).filter((m) => m.goalId === g.id) as unknown as Array<{ status: string }>), 0) / activeGoals.length : 0;
  const active = (tracks.data ?? []).filter((t) => t.status === "in_progress");
  const recentTrackId = (logs.data?.items ?? []).map((l) => String(l.trackId)).find((id) => active.some((t) => t.id === id));
  const focus = active.find((t) => t.id === recentTrackId) ?? active[0];
  const bars = [
    { name: "learning", value: weekHours.toFixed(1), of: `of ${WEEK_TARGET_H}h`, pct: (weekHours / WEEK_TARGET_H) * 100, c: "var(--color-m-green)", href: "/app/learning" },
    { name: "practice", value: String(reviewedToday), of: `of ${due + reviewedToday} cards today`, pct: due + reviewedToday ? (reviewedToday / (due + reviewedToday)) * 100 : 100, c: "var(--color-m-blue)", href: "/app/interviews" },
    { name: "goals", value: `${Math.round(avgGoal)}%`, of: "avg progress", pct: avgGoal, c: "var(--color-m-red)", href: "/app/goals" },
  ];

  // [3] Interview mastery by category, 0–100.
  const mastery = useMemo(() => {
    const by = new Map<string, number[]>();
    for (const q of questions.data ?? []) { const k = String(q.category ?? "other"); by.set(k, [...(by.get(k) ?? []), MASTERY_LEVEL[masteryOf(q as never)]]); }
    return [...by.entries()].map(([k, v]) => ({ k, label: (INTERVIEW_CATEGORY_LABEL[k] ?? k).toLowerCase(), pct: Math.round((v.reduce((a, b) => a + b, 0) / (v.length * 3)) * 100), n: v.length }))
      .sort((a, b) => b.pct - a.pct || b.n - a.n).slice(0, 7);
  }, [questions.data]);

  // [4] FinOps: cost per day this month.
  const s = finops.data?.summary ?? null;
  const daily = s?.daily ?? [];
  const maxDay = Math.max(0.01, ...daily.map((d) => d.total));
  const spikeDates = new Set((s?.spikes ?? []).map((x) => x.date));

  // [5] Content pipeline.
  const STAGES: Array<[string, string]> = [["idea", "ideas"], ["draft", "drafts"], ["review", "review"], ["scheduled", "scheduled"], ["published", "published"]];
  const counts = STAGES.map(([k, label]) => ({ k, label, n: (posts.data ?? []).filter((p) => p.status === k || (k === "scheduled" && p.status === "approved")).length }));
  const maxCount = Math.max(1, ...counts.map((c) => c.n));

  const failed = [roster, tasks, stats, questions, finops].find((q) => q.isError);

  return (
    <div className="grid gap-3">
      {failed && <p role="alert" className="glass-card p-3 text-sm text-danger-ink">Some panes could not load: {(failed.error as Error).message} <button className="underline" onClick={() => failed.refetch()}>retry</button></p>}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* [1] Tonight */}
        <section className={`${pane} lg:col-span-7`} aria-labelledby="p1">
          <PaneTitle id="p1" n={1} dot="var(--color-m-green)">{up?.inProgress ? "on shift now" : "next 14 hours"} · roster + plans</PaneTitle>
          {roster.isLoading ? <Skeleton h="h-[74px]" /> : (
            <div className="relative h-[74px]" role="img" aria-label={`Timeline from ${ticks[0]!.label}:00 for 14 hours${up ? `, shift ${hhmm(up.start)} to ${hhmm(up.end)}` : ", no shift"}, now ${hhmm(now)}`}>
              {ticks.map((t) => (
                <span key={t.left}>
                  <span className="absolute bottom-[18px] top-0 border-l border-dashed border-line" style={{ left: `${t.left}%` }} />
                  <span className="absolute bottom-0 -translate-x-1/2 text-[11px] text-ink-faint" style={{ left: `${t.left}%` }}>{t.label}</span>
                </span>
              ))}
              {shiftBar && (
                <span className="absolute top-6 flex h-6 items-center overflow-hidden whitespace-nowrap rounded-[5px] border border-ok bg-ok-bg px-2 text-[11px] font-bold text-ok"
                  style={{ left: `${shiftBar.left}%`, width: `${Math.max(2, shiftBar.right - shiftBar.left)}%` }}>
                  {String(up!.shift.shift ?? "shift").toUpperCase()} {hhmm(up!.start)}→{hhmm(up!.end)}
                </span>
              )}
              {plans.map((p) => <span key={p.id} className="absolute top-1.5 -ml-[5px] h-2.5 w-2.5 rounded-full bg-m-amber" style={{ left: `${pos(p.at)}%` }} />)}
              <span className="absolute bottom-[18px] top-0 border-l-2 border-signal" style={{ left: `${pos(now.getTime())}%` }} />
            </div>
          )}
          <ul className="text-[13px]">
            {rows.map((r) => (
              <li key={r.id} className="grid grid-cols-[52px_76px_minmax(0,1fr)] gap-2.5 border-t border-line py-1.5 sm:grid-cols-[56px_96px_minmax(0,1fr)]">
                <span className="text-signal">{r.time}</span><span className="font-bold" style={{ color: r.ink }}>{r.tag}</span><span className="min-w-0 truncate">{r.text}</span>
              </li>
            ))}
            {!roster.isLoading && !rows.length && <li className="border-t border-line py-2 text-ink-muted">Nothing in the next 14 hours. <Link href="/app/roster" className="text-signal hover:underline">Add a shift or plan</Link></li>}
          </ul>
        </section>

        {/* [2] This week */}
        <section className={`${pane} lg:col-span-5`} aria-labelledby="p2">
          <PaneTitle id="p2" n={2} dot="var(--color-m-blue)">this week</PaneTitle>
          {stats.isLoading ? <Skeleton h="h-[170px]" /> : (
            <div className="flex flex-col gap-4 sm:flex-row">
              <div className="min-w-0 flex-[1.3]">
                <div className="relative flex h-[150px] items-end gap-1.5 border-b border-line" role="img"
                  aria-label={`Learning hours per day: ${days.filter((d) => !d.future).map((d) => `${d.label} ${(d.minutes / 60).toFixed(1)}`).join(", ")}. Target ${DAY_TARGET_H.toFixed(1)} a day`}>
                  <span className="absolute inset-x-0 border-t-2 border-dashed border-m-amber" style={{ bottom: `${(DAY_TARGET_H / topH) * 130}px` }} />
                  <span className="absolute right-0 -mb-4 text-[10px] font-bold text-m-amber" style={{ bottom: `${(DAY_TARGET_H / topH) * 130}px` }}>target {DAY_TARGET_H.toFixed(1)}h</span>
                  {days.map((d) => {
                    const h = d.minutes / 60;
                    return (
                      <span key={d.date} className="grow-y relative flex-1 rounded-t-md rounded-b-sm"
                        style={{ height: `${Math.max(4, (h / topH) * 130)}px`, background: h ? (h >= DAY_TARGET_H ? "var(--color-m-green)" : "color-mix(in srgb, var(--color-m-green) 45%, var(--color-midnight))") : "var(--color-tint-strong)" }}>
                        {h > 0 && <span className="absolute -inset-x-1 -top-4 text-center text-[10px] font-bold">{h.toFixed(1)}</span>}
                      </span>
                    );
                  })}
                </div>
                <div className="mt-1.5 flex gap-1.5">{days.map((d) => <span key={d.date} className={`flex-1 text-center text-[11px] ${d.date === today ? "font-bold text-ink" : "text-ink-faint"}`}>{d.label}</span>)}</div>
              </div>
              <ul className="flex flex-1 flex-col justify-center gap-3">
                {bars.map((b) => (
                  <li key={b.name}>
                    <Link href={b.href} className="block rounded-md hover:bg-tint">
                      <span className="block text-[11px] font-bold" style={{ color: b.c }}>{b.name}</span>
                      <span className="block text-lg font-bold leading-tight">{b.value}<span className="text-[11px] font-normal text-ink-muted"> {b.of}</span></span>
                      <span className="mt-1 block h-1.5 rounded-full bg-tint-strong"><span className="grow-x block h-full rounded-full" style={{ width: `${Math.min(100, Math.max(2, b.pct))}%`, background: b.c }} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="truncate text-[13px] text-ink-muted">now: {focus ? <Link href={`/app/learning?track=${focus.id}`} className="text-ink hover:underline">{String(focus.name).toLowerCase().replace(/\s+/g, "-")}</Link> : <Link href="/app/learning" className="text-signal hover:underline">pick a track</Link>}</p>
        </section>

        {/* [3] Interview mastery */}
        <section className={`${pane} lg:col-span-4`} aria-labelledby="p3">
          <PaneTitle id="p3" n={3} dot="var(--color-m-blue)">interview · mastery %</PaneTitle>
          {questions.isLoading ? <Skeleton h="h-40" /> : mastery.length ? (
            <ul className="grid gap-1.5 text-[13px]">
              {mastery.map((m) => (
                <li key={m.k} className="grid grid-cols-[minmax(0,104px)_minmax(0,1fr)_38px] items-center gap-2">
                  <span className="truncate">{m.label}</span>
                  <span className="h-2.5 rounded-sm bg-tint-strong"><span className="grow-x block h-full rounded-sm bg-m-blue" style={{ width: `${Math.max(2, m.pct)}%` }} /></span>
                  <span className="text-right text-ink-muted">{m.pct}%</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-[13px] text-ink-muted">No questions yet.</p>}
          <Link href="/app/interviews" className="mt-auto text-[13px] font-bold text-m-amber hover:underline">{due ? `${due} due · run practise` : "all reviewed"}</Link>
        </section>

        {/* [4] FinOps */}
        <section className={`${pane} lg:col-span-5`} aria-labelledby="p4">
          <PaneTitle id="p4" n={4} dot="var(--color-m-orange)">finops · cost per day{s ? `, ${s.monthLabel.toLowerCase()}` : ""}</PaneTitle>
          {finops.isLoading ? <Skeleton h="h-[130px]" /> : (
            <div className="flex h-[130px] items-end gap-[3px] border-b border-line" role="img" aria-label={`Daily AWS cost this month${s?.spikes[0] ? `, spike of $${s.spikes[0].amount} on ${s.spikes[0].date}` : ""}`}>
              {daily.map((d) => <span key={d.date} className="grow-y flex-1 rounded-t-[3px]" title={`${d.date}: $${d.total.toFixed(2)}`} style={{ height: `${Math.max(2, (d.total / maxDay) * 126)}px`, background: spikeDates.has(d.date) ? "var(--color-m-red)" : "var(--bar-quiet)" }} />)}
            </div>
          )}
          <p className="text-[13px]">
            {s?.spikes[0] ? <><b className="text-m-red">ALERT</b> {shortServiceName(s.spikes[0].service).toLowerCase()} ${s.spikes[0].amount.toFixed(2)} on {s.spikes[0].date.slice(5)} ({(s.spikes[0].amount / Math.max(0.01, s.spikes[0].usual)).toFixed(1)}× usual) · </> : null}
            mtd <b>${(s?.mtd ?? 0).toFixed(2)}</b>{s?.budget ? <> / budget ${s.budget.limit}</> : null}{s?.isSampleData ? <span className="text-ink-faint"> · sample data</span> : null}
          </p>
          <Link href="/app/finops" className="text-[13px] text-signal hover:underline">open finops →</Link>
        </section>

        {/* [5] Content pipeline */}
        <section className={`${pane} lg:col-span-3`} aria-labelledby="p5">
          <PaneTitle id="p5" n={5} dot="var(--color-m-purple)">content · pipeline</PaneTitle>
          {posts.isLoading ? <Skeleton h="h-32" /> : (
            <ul className="grid gap-1.5 text-[13px]">
              {counts.map((c) => (
                <li key={c.k} className="grid grid-cols-[82px_minmax(0,1fr)_22px] items-center gap-2">
                  <span>{c.label}</span>
                  <span className="h-2.5 rounded-sm bg-tint-strong"><span className="grow-x block h-full rounded-sm bg-m-purple" style={{ width: `${c.n ? Math.max(4, (c.n / maxCount) * 100) : 0}%` }} /></span>
                  <span className="text-right font-bold">{c.n}</span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/app/social" className="mt-auto text-[13px] text-signal hover:underline">open social studio →</Link>
        </section>
      </div>
    </div>
  );
}
