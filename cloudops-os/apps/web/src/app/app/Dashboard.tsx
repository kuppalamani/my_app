"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { nextShift, sampleFinOps } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";

const ORDER_KEY = "cos.dashboard.order";
const DEFAULT_ORDER = ["goals", "overdue", "learning", "shifts", "finops", "interviews", "portfolio"];
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

function Widget({ title, children, wide, arranging, onMove, onDragStart, onDrop }: {
  title: string; children: React.ReactNode; wide?: boolean; arranging: boolean;
  onMove: (d: -1 | 1) => void; onDragStart: () => void; onDrop: () => void;
}) {
  return (
    <section aria-label={title} draggable={arranging} onDragStart={onDragStart} onDragOver={(e) => arranging && e.preventDefault()} onDrop={onDrop}
      className={`glass-card p-5 ${wide ? "md:col-span-2" : ""} ${arranging ? "cursor-grab outline-1 outline-dashed outline-signal/40" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {arranging && (
          <div className="flex gap-1">
            <button className="btn btn-quiet min-h-8 px-2 text-xs" onClick={() => onMove(-1)} aria-label={`Move ${title} earlier`}>Earlier</button>
            <button className="btn btn-quiet min-h-8 px-2 text-xs" onClick={() => onMove(1)} aria-label={`Move ${title} later`}>Later</button>
          </div>
        )}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

const Empty = ({ text, href, cta }: { text: string; href: string; cta: string }) => (
  <p className="text-sm text-ink-muted">{text} <Link href={href} className="text-signal hover:underline">{cta}</Link></p>
);
const Loading = () => <div className="grid gap-2"><div className="skeleton h-4 w-3/4" /><div className="skeleton h-4 w-1/2" /></div>;

export function Dashboard() {
  const [order, setOrder] = useState(DEFAULT_ORDER);
  const [arranging, setArranging] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem(ORDER_KEY) ?? "null"); if (Array.isArray(saved) && saved.length === DEFAULT_ORDER.length) setOrder(saved); } catch { /* keep default */ }
  }, []);
  const save = (o: string[]) => { setOrder(o); try { localStorage.setItem(ORDER_KEY, JSON.stringify(o)); } catch { /* storage unavailable */ } };
  const move = (id: string, d: -1 | 1) => { const i = order.indexOf(id), j = i + d; if (j < 0 || j >= order.length) return; const o = [...order]; [o[i], o[j]] = [o[j]!, o[i]!]; save(o); };
  const dropOn = (target: string) => { if (!dragging || dragging === target) return; const o = order.filter((x) => x !== dragging); o.splice(o.indexOf(target), 0, dragging); save(o); setDragging(null); };

  const goals = useQuery({ queryKey: ["goals"], queryFn: () => api.list("goals", { limit: "200" }) });
  const tracks = useQuery({ queryKey: ["learning-tracks"], queryFn: () => api.list("learning-tracks", { limit: "200" }) });
  const roster = useQuery({ queryKey: ["roster"], queryFn: async () => (await api.listAll("roster")) as Array<Rec & { date: string; status: string }> });
  const questions = useQuery({ queryKey: ["interview-questions"], queryFn: () => api.list("interview-questions", { limit: "200" }) });
  const preview = useQuery({ queryKey: ["preview"], queryFn: api.preview });

  const t = today();
  const active = (goals.data?.items ?? []).filter((g) => g.status === "in_progress");
  const overdue = (goals.data?.items ?? []).filter((g) => g.targetDate && g.targetDate < t && g.status !== "completed");
  const learning = (tracks.data?.items ?? []).filter((x) => x.status === "in_progress");
  const nextShifts = (roster.data ?? []).filter((s) => s.date >= t).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const upNext = nextShift(roster.data ?? [], new Date());
  const f = sampleFinOps;
  const finopsPct = Math.round((f.forecastUsd / f.budgetUsd) * 100);

  const widgets: Record<string, { title: string; wide?: boolean; body: React.ReactNode }> = {
    goals: { title: "Goals in progress", body: goals.isLoading ? <Loading /> : active.length === 0 ? <Empty text="No goals in progress." href="/app/goals?new=1" cta="Add a goal" /> : (
      <ul className="grid gap-2">{active.slice(0, 4).map((g: Rec) => <li key={g.id} className="flex justify-between gap-3 text-sm"><Link href={`/app/goals?focus=${g.id}`} className="truncate hover:text-signal">{g.title}</Link><span className="shrink-0 text-ink-faint">{g.targetDate ?? "No date"}</span></li>)}</ul>
    ) },
    overdue: { title: "Overdue", body: goals.isLoading ? <Loading /> : overdue.length === 0 ? <p className="text-sm text-ok">Nothing overdue.</p> : (
      <ul className="grid gap-2">{overdue.map((g: Rec) => <li key={g.id} className="flex justify-between text-sm"><span className="truncate">{g.title}</span><span className="text-warn">{g.targetDate}</span></li>)}</ul>
    ) },
    learning: { title: "Learning", body: tracks.isLoading ? <Loading /> : (
      <><p className="font-display text-3xl font-semibold">{learning.length}<span className="ml-2 text-base font-normal text-ink-muted">tracks in progress of {tracks.data?.items.length ?? 0}</span></p>
        {learning.length === 0 ? <p className="mt-2 text-sm text-ink-muted">Start a track to see it here.</p> : (
          <ul className="mt-3 grid gap-2">{learning.slice(0, 3).map((l) => (
            <li key={l.id}><Link href={`/app/learning?track=${l.id}`} className="block text-sm hover:text-signal">
              <span className="flex justify-between gap-2"><span className="truncate">{l.name}</span><span className="tabular-nums text-ink-muted">{Math.round(Number(l.progressPct ?? 0))}%</span></span>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-indigo"><span className="block h-full rounded-full bg-signal" style={{ width: `${Number(l.progressPct ?? 0)}%` }} /></span>
            </Link></li>))}</ul>)}</>
    ) },
    shifts: { title: "Next shifts", body: roster.isLoading ? <Loading /> : nextShifts.length === 0 ? <Empty text="No upcoming shifts." href="/app/roster" cta="Add your roster" /> : (
      <>{upNext && <p className="mb-3 text-sm"><span className="font-semibold text-signal">{upNext.inProgress ? "On shift now" : `Next: ${upNext.shift.status === "on_call" ? "on call" : upNext.shift.shift ?? "shift"} in ${((m) => (m >= 60 ? `${Math.round(m / 60)} h` : `${m} min`))(Math.max(0, Math.round((upNext.start.getTime() - Date.now()) / 60000)))}`}</span></p>}
      <ul className="grid gap-1.5 text-sm">{nextShifts.map((s) => <li key={s.id} className="flex justify-between"><span>{new Date(`${s.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</span><span className="capitalize text-ink-muted">{s.status === "working" ? s.shift ?? "working" : s.status.replace("_", " ")}{s.startTime && (s.status === "working" || s.status === "on_call") ? ` ${s.startTime}–${s.endTime}` : ""}</span></li>)}</ul></>
    ) },
    finops: { title: "AWS spend (sample data)", wide: true, body: (
      <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
        <div>
          <p className="font-display text-3xl font-semibold">${f.monthToDateUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}</p>
          <p className="text-sm text-ink-muted">month to date</p>
          <p className={`mt-2 text-sm ${finopsPct > 100 ? "text-warn" : "text-ok"}`}>Forecast {finopsPct}% of the ${f.budgetUsd.toLocaleString()} budget</p>
        </div>
        <div className="h-28" aria-label="Daily cost, sample data" role="img">
          <ResponsiveContainer><BarChart data={f.dailyUsd.map((usd, i) => ({ day: i + 1, usd }))}>
            <XAxis dataKey="day" hide /><Tooltip cursor={{ fill: "rgb(255 255 255 / 0.04)" }} contentStyle={{ background: "#141414", border: "1px solid #2c2c2c", borderRadius: 10 }} formatter={(v) => [`$${String(v)}`, "Cost"]} labelFormatter={(d) => `Day ${d}`} />
            <Bar dataKey="usd" fill="#f04a44" radius={[3, 3, 0, 0]} />
          </BarChart></ResponsiveContainer>
        </div>
      </div>
    ) },
    interviews: { title: "Interview prep", body: questions.isLoading ? <Loading /> : <p className="font-display text-3xl font-semibold">{questions.data?.items.length ?? 0}<span className="ml-2 text-base font-normal text-ink-muted">questions in your bank</span></p> },
    portfolio: { title: "Public portfolio", body: preview.isLoading ? <Loading /> : (
      <><p className="text-sm text-ink-muted">{preview.data?.items.length ?? 0} records are visible to recruiters.</p><Link href="/app/preview" className="btn btn-quiet mt-3 text-sm">Preview as recruiter</Link></>
    ) },
  };

  const failed = [goals, tracks, roster, questions].find((q) => q.isError);
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Today</h1>
          <p className="text-ink-muted">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" })}</p>
        </div>
        <button className="btn btn-quiet text-sm" aria-pressed={arranging} onClick={() => setArranging((a) => !a)}>{arranging ? "Done arranging" : "Rearrange widgets"}</button>
      </div>
      {failed && <p role="alert" className="glass-card mt-4 p-3 text-sm text-[#ff9aa0]">Some widgets could not load: {(failed.error as Error).message}</p>}
      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {order.map((id) => {
          const w = widgets[id]!;
          return <Widget key={id} title={w.title} wide={w.wide} arranging={arranging} onMove={(d) => move(id, d)} onDragStart={() => setDragging(id)} onDrop={() => dropOn(id)}>{w.body}</Widget>;
        })}
      </div>
    </div>
  );
}
