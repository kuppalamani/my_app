"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { dayInTz, goalProgress, isDue, nextShift, shiftHours, shortServiceName } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Icon } from "@/components/app/icons";

const TZ = "Asia/Kolkata";
const WEEK_TARGET_H = 10;
type Shift = Rec & { date: string; status: string; shift?: string; startTime?: string; endTime?: string };

/** Counts up from 0 once data is ready; shows the final value at once with Reduce Motion on. */
function useCountUp(target: number, ready: boolean, ms = 1200) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!ready) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(target); return; }
    let raf = 0;
    const start = performance.now();
    const step = (t: number) => { const k = Math.min(1, (t - start) / ms); setV(target * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ready, ms]);
  return v;
}

const tile = "glass-card lift rise rounded-[26px] p-5";
const delay = (s: number) => ({ animationDelay: `${s}s` });
const Skeleton = ({ h = "h-24" }: { h?: string }) => <div className={`skeleton mt-4 w-full ${h}`} />;
const Toggle = ({ on }: { on: boolean }) => (
  <span aria-hidden className={`relative inline-block h-6 w-10 shrink-0 rounded-full transition-colors ${on ? "bg-[#a855f7]" : "bg-tint-strong"}`}>
    <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow transition-[left] ${on ? "left-[19px]" : "left-[3px]"}`} />
  </span>
);
const fmtIn = (mins: number) => (mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`);
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });

export function Dashboard() {
  const roster = useQuery({ queryKey: ["roster"], queryFn: async () => (await api.listAll("roster")) as Shift[] });
  const tracks = useQuery({ queryKey: ["learning-tracks"], queryFn: () => api.listAll("learning-tracks") });
  const stats = useQuery({ queryKey: ["learning-stats", "all"], queryFn: () => api.learning.stats() });
  const logs = useQuery({ queryKey: ["learning-activity"], queryFn: () => api.list("learning-activity", { limit: "20" }) });
  const goals = useQuery({ queryKey: ["goals"], queryFn: () => api.listAll("goals") });
  const milestones = useQuery({ queryKey: ["milestones"], queryFn: () => api.listAll("milestones") });
  const questions = useQuery({ queryKey: ["interview-questions"], queryFn: () => api.listAll("interview-questions") });
  const finops = useQuery({ queryKey: ["finops"], queryFn: api.finops.summary });
  const posts = useQuery({ queryKey: ["social-posts"], queryFn: () => api.listAll("social-posts") });
  const prefs = useQuery({ queryKey: ["notification-preferences"], queryFn: () => api.list("notification-preferences", { limit: "1" }) });
  const sent = useQuery({ queryKey: ["notification-log"], queryFn: () => api.list("notification-log", { limit: "10" }) });

  const now = new Date();
  const today = dayInTz(now, TZ);
  const dayOfWeek = ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7) + 1; // Mon = 1

  // Learning goal gauge
  const weekHours = (stats.data?.weekMinutes ?? 0) / 60;
  const pct = Math.min(100, (weekHours / WEEK_TARGET_H) * 100);
  const pace = (weekHours / dayOfWeek) * 7;
  const [showPace, setShowPace] = useState(true);
  const shownPct = useCountUp(pct, stats.isSuccess);
  const ARC = 377;

  // Now learning: the most recently studied active track, and its next open item
  const active = (tracks.data ?? []).filter((t) => t.status === "in_progress");
  const recentTrackId = (logs.data?.items ?? []).map((l) => String(l.trackId)).find((id) => active.some((t) => t.id === id));
  const focus = active.find((t) => t.id === recentTrackId) ?? active[0];
  const resources = useQuery({ queryKey: ["learning-resources", focus?.id], enabled: !!focus, queryFn: () => api.listAll("learning-resources", { parentId: focus!.id }) });
  const open = useMemo(() => [...(resources.data ?? [])].filter((r) => r.status !== "locked").sort((a, b) => Number(a.order) - Number(b.order)), [resources.data]);
  const firstOpen = Math.max(0, open.findIndex((r) => r.status !== "completed"));
  const [pick, setPick] = useState<number | null>(null);
  const idx = Math.min(pick ?? firstOpen, Math.max(0, open.length - 1));
  const item = open[idx];
  const itemNo = item ? (resources.data ?? []).filter((r) => Number(r.order) <= Number(item.order)).length : 0;

  // Shifts
  const byDate = useMemo(() => new Map((roster.data ?? []).map((s) => [s.date, s])), [roster.data]);
  const up = nextShift(roster.data ?? [], now);
  const minsToStart = up ? Math.max(0, Math.round((up.start.getTime() - now.getTime()) / 60000)) : 0;
  const startHour = up ? Number((up.shift.startTime ?? "09:00").slice(0, 2)) : 12;
  const night = startHour >= 18 || startHour < 5;
  const week = Array.from({ length: 7 }, (_, i) => {
    const x = new Date(`${today}T00:00:00Z`); x.setUTCDate(x.getUTCDate() - (dayOfWeek - 1) + i);
    const date = x.toISOString().slice(0, 10); const s = byDate.get(date);
    return { date, d: x.toLocaleDateString("en-IN", { weekday: "narrow", timeZone: "UTC" }), on: !!s && (s.status === "working" || s.status === "on_call"), h: s ? shiftHours(s) : 0 };
  });
  const weekShiftHours = Math.round(week.reduce((a, w) => a + w.h, 0));

  // Alerts
  const pref = prefs.data?.items[0];
  const alertsOn = !!pref && !!pref.whatsappNumber && !!pref.whatsappOptInAt;
  const lastSent = (sent.data?.items ?? []).find((x) => ["sent", "delivered", "read"].includes(String(x.status)));

  // Interviews, goals, content
  const due = (questions.data ?? []).filter((q) => isDue(q as never, today)).length;
  const dueShown = useCountUp(due, questions.isSuccess);
  const activeGoals = (goals.data ?? []).filter((g) => g.status === "in_progress" || g.status === "not_started");
  const avgGoal = activeGoals.length ? activeGoals.reduce((a, g) => a + goalProgress((milestones.data ?? []).filter((m) => m.goalId === g.id) as unknown as Array<{ status: string }>), 0) / activeGoals.length : 0;
  const weekEnd = week[6]!.date;
  const scheduled = (posts.data ?? []).filter((p) => p.status === "scheduled" && p.scheduledAt && String(p.scheduledAt).slice(0, 10) >= today && String(p.scheduledAt).slice(0, 10) <= weekEnd)
    .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)));
  const liveToday = scheduled.some((p) => String(p.scheduledAt).slice(0, 10) === today);

  // FinOps
  const s = finops.data?.summary ?? null;
  const spend = useCountUp(s?.mtd ?? 0, finops.isSuccess);
  const dialAngle = s ? Math.min(1, s.budget ? s.budget.usedPct : s.mtd / Math.max(1, s.forecast)) : 0;

  const failed = [roster, tracks, goals, questions].find((q) => q.isError);

  return (
    <div className="grid gap-3.5">
      {failed && <p role="alert" className="glass-card p-3 text-sm text-danger-ink">Some tiles could not load: {(failed.error as Error).message} <button className="underline" onClick={() => failed.refetch()}>Retry</button></p>}

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        {/* Learning goal */}
        <section className={`${tile} flex flex-col lg:col-span-5`} style={delay(0.02)} aria-labelledby="lg-h">
          <div className="flex items-start justify-between gap-3">
            <div><h2 id="lg-h" className="font-display text-base font-semibold">Learning goal</h2><p className="text-xs text-ink-muted">This week · {WEEK_TARGET_H} h target</p></div>
            <button type="button" onClick={() => setShowPace((v) => !v)} aria-pressed={showPace} className="flex min-h-11 items-center gap-2 text-xs text-ink-muted">Pace <Toggle on={showPace} /></button>
          </div>
          <div className="relative mx-auto mt-1 h-[176px] w-full max-w-[280px]">
            <svg viewBox="0 0 240 160" className="h-full w-full" role="img" aria-label={`${Math.round(pct)} percent of this week's ${WEEK_TARGET_H} hour learning goal`}>
              <defs><linearGradient id="arc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#a855f7" /><stop offset=".55" stopColor="#d946ef" /><stop offset="1" stopColor="#ec4899" /></linearGradient></defs>
              <path d="M40 140 A80 80 0 1 1 200 140" fill="none" stroke="var(--color-tint-strong)" strokeWidth="12" strokeLinecap="round" />
              <path d="M40 140 A80 80 0 1 1 200 140" fill="none" stroke="url(#arc)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(ARC * shownPct) / 100} ${ARC}`} />
            </svg>
            <div className="absolute inset-x-0 top-[84px] text-center">
              <p className="text-[10px] tracking-[0.12em] text-ink-muted">{pct >= 100 ? "DONE" : pace >= WEEK_TARGET_H ? "ON TRACK" : "BEHIND"}</p>
              <p className="font-display text-[44px] font-semibold leading-none tabular-nums">{Math.round(shownPct)}<span className="text-2xl">%</span></p>
              <p className="mt-1 text-xs text-ink-muted">{weekHours.toFixed(1)} h of {WEEK_TARGET_H} h</p>
            </div>
          </div>
          <p className={`mx-auto -mt-1 rounded-full bg-ok-bg px-2.5 py-0.5 text-[11px] text-ok-ink transition-opacity ${showPace && stats.isSuccess ? "opacity-100" : "opacity-0"}`} aria-hidden={!showPace}>At this pace: {pace.toFixed(1)} h by Sunday</p>
          <div className="mt-auto grid grid-cols-3 gap-2.5 pt-2">
            <Link href={focus ? `/app/learning?track=${focus.id}` : "/app/learning"} className="rounded-[20px] bg-accent-fill px-2 py-4 text-center text-xs font-semibold text-white transition-opacity hover:opacity-90"><Icon name="clock" size={18} className="mx-auto mb-1.5" />Log time</Link>
            <Link href="/app/interviews" className="rounded-[20px] bg-tint px-2 py-4 text-center text-xs hover:bg-tint-strong"><Icon name="/app/interviews" size={18} className="mx-auto mb-1.5" />Practise</Link>
            <Link href="/app/roster" className="rounded-[20px] bg-tint px-2 py-4 text-center text-xs hover:bg-tint-strong"><Icon name="/app/roster" size={18} className="mx-auto mb-1.5" />Roster</Link>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:col-span-7">
          {/* Now learning */}
          <section className={`${tile} flex flex-wrap items-center gap-4 p-3.5 sm:col-span-2`} style={delay(0.08)} aria-labelledby="nl-h">
            <div aria-hidden className="relative flex h-[130px] w-[150px] shrink-0 items-center justify-center rounded-[20px] font-display text-3xl font-bold text-white" style={{ background: "radial-gradient(80% 80% at 30% 20%, #ec4899, transparent 60%), radial-gradient(70% 70% at 80% 90%, #a855f7, transparent 60%), #3b1a5e" }}>
              {tracks.isLoading ? "" : String(focus?.name ?? "Learn").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
              {item && <span className="absolute bottom-2 left-2.5 rounded-md bg-black/35 px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.08em]">ITEM {itemNo} OF {resources.data?.length ?? 0}</span>}
            </div>
            <div className="min-w-0 flex-[1_1_220px]">
              <p className="text-[11px] text-ink-muted">Now learning · <span className="text-ok">●</span> {tracks.isLoading ? "…" : focus?.name ?? "No active track"}</p>
              <h2 id="nl-h" className="mt-1 truncate font-display text-lg font-semibold leading-snug">{tracks.isLoading || resources.isLoading ? <span className="skeleton inline-block h-5 w-48 align-middle" /> : item?.title ?? (focus ? "All caught up on this track" : "Start a learning track")}</h2>
              <p className="truncate text-xs text-ink-muted">{item ? `${String(item.kind).replace(/_/g, " ")}${item.totalMinutes ? ` · ${item.totalMinutes} min` : ""}${item.practiceTask ? " · practice task waiting" : ""}` : "Pick a track on the Learning screen."}</p>
              <div className="mt-3 flex items-center gap-3">
                <button type="button" aria-label="Previous item" disabled={idx <= 0} onClick={() => setPick(Math.max(0, idx - 1))} className="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-tint disabled:opacity-40"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M6 5h2v14H6zM20 5v14L9 12z" /></svg></button>
                <Link href={focus ? `/app/learning?track=${focus.id}` : "/app/learning"} aria-label={item ? `Open ${item.title}` : "Open learning"} className="flex h-12 w-12 items-center justify-center rounded-full bg-ink text-on-ink transition-transform hover:scale-105"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M7 4l13 8-13 8z" /></svg></Link>
                <button type="button" aria-label="Next item" disabled={idx >= open.length - 1} onClick={() => setPick(Math.min(open.length - 1, idx + 1))} className="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-tint disabled:opacity-40"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M16 5h2v14h-2zM4 5v14l11-7z" /></svg></button>
              </div>
            </div>
            {focus && (
              <div className="hidden flex-col items-center gap-2 pr-2 sm:flex" role="img" aria-label={`Track ${Math.round(Number(focus.progressPct ?? 0))} percent complete`}>
                <div className="relative h-24 w-1.5 rounded-full bg-tint-strong"><div className="grow-y absolute bottom-0 w-full rounded-full bg-ink" style={{ height: `${Math.max(4, Number(focus.progressPct ?? 0))}%` }} /></div>
                <span className="text-[11px] text-ink-muted">{Math.round(Number(focus.progressPct ?? 0))}%</span>
              </div>
            )}
          </section>

          {/* Shift alerts */}
          <Link href="/app/notifications" className={`${tile} flex min-h-[180px] flex-col ${alertsOn ? "!border-transparent !bg-gradient-to-br !from-[#67e8f9] !to-[#22d3ee] text-[#082f3a]" : ""}`} style={delay(0.14)}>
            <span className="flex items-start justify-between gap-2">
              <span><span className="block font-display text-base font-semibold">Shift alerts</span><span className={`block text-xs ${alertsOn ? "opacity-80" : "text-ink-muted"}`}>WhatsApp · {pref ? `daily ${String(pref.briefingTime ?? "21:00")}` : "not set up"}</span></span>
              <Toggle on={alertsOn} />
            </span>
            <span aria-hidden className="flex flex-1 items-center justify-center py-2"><span className="relative block h-12 w-16 rounded-[10px] bg-white/90 shadow-lg"><svg viewBox="0 0 64 48" className="h-full w-full"><path d="M4 6l28 20L60 6" fill="none" stroke="#0891b2" strokeWidth="3" /></svg></span></span>
            <span className="text-xs font-semibold">{prefs.isLoading ? "Loading…" : alertsOn ? (lastSent ? `On · last sent ${timeOf(String(lastSent.createdAt))}` : "On · nothing sent yet") : "Off · tap to finish setup"}</span>
          </Link>

          {/* AWS spend */}
          <Link href="/app/finops" className={`${tile} flex min-h-[180px] flex-col`} style={delay(0.2)}>
            <span className="flex justify-between"><span><span className="block font-display text-base font-semibold">AWS spend</span><span className="block text-xs text-ink-muted">{s?.isSampleData ? "Sample until connected" : s ? `${s.monthLabel}` : "FinOps"}</span></span>{!!s?.spikes.length && <span className="pulse mt-1.5 h-2 w-2 rounded-full bg-pink" />}</span>
            {finops.isLoading ? <Skeleton h="h-16" /> : (
              <span className="flex flex-1 items-center gap-4">
                <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden><circle cx="32" cy="32" r="26" fill="var(--color-tint)" stroke="var(--color-line-strong)" /><path d="M14 42a20 20 0 0 1 36 0" fill="none" stroke="var(--color-tint-strong)" strokeWidth="4" strokeLinecap="round" /><path d="M14 42a20 20 0 0 1 36 0" fill="none" stroke="url(#arc)" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${57 * dialAngle} 57`} /><path d="M32 38l10-11" stroke="currentColor" strokeWidth="3" strokeLinecap="round" transform={`rotate(${-90 + dialAngle * 180 - 48} 32 38)`} /></svg>
                <span><span className="block font-display text-[28px] font-semibold leading-none tabular-nums">${spend.toFixed(2)}</span><span className="mt-1 block text-xs text-ink-muted">this month{s?.spikes[0] && <> · <span className="text-violet">{shortServiceName(s.spikes[0].service)} spike</span></>}</span></span>
              </span>
            )}
            <span className="text-xs font-semibold text-signal">Open FinOps →</span>
          </Link>
        </div>

        {/* Next shift */}
        <section className={`${tile} flex flex-wrap items-center gap-4 lg:col-span-5`} style={delay(0.26)} aria-labelledby="ns-h">
          <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden>{night ? <><path d="M30 8a16 16 0 1 0 10 28A14 14 0 0 1 30 8z" fill="#e9d5ff" /><circle cx="36" cy="12" r="2" fill="currentColor" /><circle cx="42" cy="22" r="1.4" fill="currentColor" /></> : <><circle cx="24" cy="24" r="9" fill="#fbcfe8" /><path d="M24 6v5M24 37v5M6 24h5M37 24h5M11 11l3.5 3.5M33.5 33.5L37 37M11 37l3.5-3.5M33.5 14.5L37 11" stroke="#f9a8d4" strokeWidth="2.5" strokeLinecap="round" /></>}</svg>
          <div className="min-w-0 flex-[1_1_160px]">
            <h2 id="ns-h" className="sr-only">Next shift</h2>
            {roster.isLoading ? <Skeleton h="h-10" /> : up ? (
              <>
                <p className="font-display text-[30px] font-semibold leading-none tabular-nums">{up.shift.startTime} <span className="font-sans text-[15px] font-medium text-ink-muted">/ {up.shift.endTime}</span></p>
                <p className="mt-1 text-xs text-ink-muted">{up.inProgress ? "On shift now" : `${night ? "Night" : "Day"} shift ${up.shift.date === today ? "today" : new Date(`${up.shift.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" })} · starts in ${fmtIn(minsToStart)}`}</p>
              </>
            ) : <p className="text-sm text-ink-muted">No shift coming up. <Link href="/app/roster" className="text-signal hover:underline">Add your roster</Link></p>}
          </div>
          <Link href="/app/roster" className="flex items-end gap-1.5" aria-label={`This week: ${week.filter((w) => w.on).length} shifts, ${weekShiftHours} hours`}>
            {week.map((w) => (
              <span key={w.date} className="flex flex-col items-center gap-1">
                <span className={`block w-2.5 rounded-full ${w.on ? "bg-[#a855f7]" : "bg-tint-strong"} ${w.date === today ? "ring-2 ring-ink/50" : ""}`} style={{ height: w.on ? 28 : 10 }} />
                <span className="text-[10px] text-ink-muted">{w.d}</span>
              </span>
            ))}
          </Link>
        </section>

        <div className="grid grid-cols-2 gap-3.5 lg:col-span-7 lg:grid-cols-[1fr_1fr_2fr]">
          {/* Interview cards due */}
          <Link href="/app/interviews" className={`${tile} flex min-h-[130px] flex-col justify-between ${due ? "!border-transparent !bg-accent-fill text-white" : ""}`} style={delay(0.32)}>
            <span className="flex items-center justify-between text-[13px] font-semibold">Cards due <Icon name="/app/interviews" size={16} /></span>
            <span><span className="block font-display text-[30px] font-semibold leading-none tabular-nums">{questions.isLoading ? "–" : Math.round(dueShown)}</span><span className={`text-xs ${due ? "text-white/85" : "text-ink-muted"}`}>{questions.isLoading ? "Loading" : due ? "Practise now" : "All reviewed"}</span></span>
          </Link>
          {/* Goals */}
          <Link href="/app/goals" className={`${tile} flex min-h-[130px] flex-col justify-between`} style={delay(0.36)}>
            <span className="flex items-center justify-between text-[13px] font-semibold">Goals <Icon name="/app/goals" size={16} /></span>
            <span><span className="block font-display text-[30px] font-semibold leading-none tabular-nums">{goals.isLoading ? "–" : activeGoals.length}</span><span className="text-xs text-ink-muted">{goals.isLoading ? "Loading" : `active · ${Math.round(avgGoal)}% avg`}</span></span>
          </Link>
          {/* Content this week */}
          <Link href="/app/social" className="glass-card lift rise relative col-span-2 min-h-[130px] overflow-hidden rounded-[26px] !border-transparent bg-[radial-gradient(120%_120%_at_80%_100%,#3b1a5e,#140d1a)] p-4 text-white lg:col-span-1" style={delay(0.4)}>
            <span className="text-[11px] font-semibold text-[#f9a8d4]">{liveToday ? <><span className="pulse">●</span> LIVE TODAY</> : "THIS WEEK"}</span>
            <span aria-hidden className="absolute left-[38%] top-[30%] h-2.5 w-2.5 rounded-full bg-[#22d3ee] shadow-[0_0_16px_#22d3ee]" />
            <span aria-hidden className="absolute left-[62%] top-[58%] h-2 w-2 rounded-full bg-[#ec4899] shadow-[0_0_14px_#ec4899]" />
            <span aria-hidden className="absolute left-[24%] top-[70%] h-[7px] w-[7px] rounded-full bg-[#f9a8d4] shadow-[0_0_12px_#f9a8d4]" />
            <span className="absolute bottom-3.5 right-4 max-w-[70%] text-right">
              <span className="block font-display text-[30px] font-semibold leading-none">{posts.isLoading ? "–" : String(scheduled.length).padStart(2, "0")}</span>
              <span className="block truncate text-[11px] text-[#d8cbe4]">{scheduled[0] ? `Next: ${String(scheduled[0].caption ?? "").split("\n")[0]}` : "posts scheduled"}</span>
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
