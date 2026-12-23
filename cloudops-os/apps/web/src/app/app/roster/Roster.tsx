"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { dayInTz, nextShift, rosterMonthSummary, shiftHours, SHIFT_DEFAULTS, ROSTER_CSV_TEMPLATE } from "@cloudops/core";
import { api, type Rec, type RosterImport } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";

type ShiftRec = Rec & { date: string; status: string; shift?: string; startTime?: string; endTime?: string };

const SHIFTS = ["morning", "afternoon", "evening", "night", "general"] as const;
const STATUSES = ["working", "on_call", "week_off", "leave", "holiday"] as const;
const STATUS_LABEL: Record<string, string> = { working: "Working", on_call: "On call", week_off: "Week off", leave: "Leave", holiday: "Holiday" };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const CODE: Record<string, string> = { morning: "M", afternoon: "A", evening: "E", night: "N", general: "G", on_call: "OC", week_off: "WO", leave: "L", holiday: "H" };
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

function dayLabel(s: Rec) {
  if (s.status === "working") return s.shift ? cap(s.shift) : "Working";
  return STATUS_LABEL[s.status] ?? s.status;
}
function cellStyle(s: Rec | undefined) {
  if (!s) return "border-line";
  if (s.status === "working") return s.shift === "night" ? "border-[color-mix(in_srgb,var(--color-signal)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-signal)_14%,transparent)]" : "border-line-strong bg-sunken";
  if (s.status === "on_call") return "border-warn-line bg-warn-bg";
  return "border-dashed border-line-strong";
}
const timedDay = (s: Rec) => s.status === "working" || s.status === "on_call";
const fmtDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
function until(ms: number) {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return d ? `${d} d ${h} h` : h ? `${h} h ${mm} min` : `${mm} min`;
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);
  return now;
}

function NextShiftCard({ shifts, loading }: { shifts: ShiftRec[]; loading?: boolean }) {
  const now = useNow();
  if (loading) return <section className="glass-panel p-5"><div className="skeleton h-28" /></section>;
  const next = nextShift(shifts, now);
  if (!next) return (
    <section className="glass-panel p-5">
      <h2 className="text-sm text-ink-muted">Next shift</h2>
      <p className="mt-2 font-display text-2xl font-semibold">No upcoming shifts</p>
      <p className="mt-1 text-sm text-ink-muted">Import your roster or add a day to see it here.</p>
    </section>
  );
  const s = next.shift;
  return (
    <section className={`glass-panel p-5 ${next.inProgress ? "border-signal" : ""}`}>
      <h2 className="text-sm text-ink-muted">{next.inProgress ? "On shift now" : "Next shift"}</h2>
      <p className="mt-2 font-display text-3xl font-semibold">{dayLabel(s)}<span className="ml-3 text-lg font-normal text-ink-muted">{fmtDay(s.date)}</span></p>
      <p className="mt-1 tabular-nums text-ink-muted">{s.startTime}–{s.endTime ?? "?"} IST</p>
      <p className="mt-3 text-lg"><span className="text-signal font-semibold">{next.inProgress ? `Ends in ${until(next.end.getTime() - now.getTime())}` : `Starts in ${until(next.start.getTime() - now.getTime())}`}</span></p>
    </section>
  );
}

function DayDialog({ date, rec, plans, onClose }: { date: string | null; rec?: Rec; plans: Rec[]; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState("working");
  const [shift, setShift] = useState<string>("morning");
  const [start, setStart] = useState("06:00");
  const [end, setEnd] = useState("15:00");
  const [remind, setRemind] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!date) return;
    setErr(null);
    setStatus(rec?.status ?? "working");
    setShift(rec?.shift ?? "morning");
    setStart(rec?.startTime ?? "06:00");
    setEnd(rec?.endTime ?? "15:00");
    setRemind(rec?.remindBeforeMinutes != null ? String(rec.remindBeforeMinutes) : "");
  }, [date, rec]);
  const timed = status === "working" || status === "on_call";
  const pickShift = (v: string) => { setShift(v); const d = SHIFT_DEFAULTS[v as keyof typeof SHIFT_DEFAULTS]; if (d) { setStart(d.startTime); setEnd(d.endTime); } };
  const refresh = () => qc.invalidateQueries({ queryKey: ["roster"] });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (timed && status === "working" && !start) return setErr("Add a start time.");
    setBusy(true); setErr(null);
    const data: Record<string, unknown> = { status };
    if (status === "working") data.shift = shift;
    if (timed) { if (start) data.startTime = start; if (end) data.endTime = end; }
    if (remind !== "") data.remindBeforeMinutes = Number(remind);
    try {
      // Times left on a day off are ignored everywhere, so an in-place update is enough.
      if (rec) await api.update("roster", rec, data);
      else await api.create("roster", { date, ...data, source: "manual" });
      await refresh();
      toast({ kind: "ok", text: `Saved ${fmtDay(date!)}.` });
      onClose();
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const clear = async () => {
    if (!rec) return;
    setBusy(true);
    try { await api.remove("roster", rec.id); await refresh(); toast({ kind: "info", text: `Cleared ${fmtDay(rec.date)}.` }); onClose(); }
    catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={!!date} onClose={onClose} title={date ? fmtDay(date) : ""}>
      <h3 className="mb-3 font-display text-base font-semibold">Shift</h3>
      <form onSubmit={save} className="grid gap-4" noValidate>
        <div>
          <span className="mb-2 block text-sm text-ink-muted">Day type</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Day type">
            {STATUSES.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={status === s} onClick={() => setStatus(s)}
                className={`rounded-lg border px-3 py-2 text-sm ${status === s ? "border-ink bg-ink text-on-ink font-semibold" : "border-line-strong text-ink-muted"}`}>{STATUS_LABEL[s]}</button>
            ))}
          </div>
        </div>
        {status === "working" && (
          <div>
            <label htmlFor="rd-shift" className="mb-1 block text-sm text-ink-muted">Shift</label>
            <select id="rd-shift" className="field" value={shift} onChange={(e) => pickShift(e.target.value)}>{SHIFTS.map((s) => <option key={s} value={s}>{cap(s)}</option>)}</select>
          </div>
        )}
        {timed && (
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="rd-start" className="mb-1 block text-sm text-ink-muted">Start</label><input id="rd-start" type="time" className="field" value={start} onChange={(e) => setStart(e.target.value)} /></div>
            <div><label htmlFor="rd-end" className="mb-1 block text-sm text-ink-muted">End</label><input id="rd-end" type="time" className="field" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
            <p className="col-span-2 -mt-1 text-xs text-ink-faint">An end time before the start means the shift runs past midnight.</p>
          </div>
        )}
        {timed && (
          <div>
            <label htmlFor="rd-remind" className="mb-1 block text-sm text-ink-muted">Remind me before it starts</label>
            <select id="rd-remind" className="field" value={remind} onChange={(e) => setRemind(e.target.value)}>
              <option value="">Default (from WhatsApp alerts)</option><option value="0">No reminder</option><option value="30">30 minutes</option><option value="60">1 hour</option><option value="120">2 hours</option><option value="720">12 hours</option>
            </select>
            <p className="mt-1 text-xs text-ink-faint">Sent to your WhatsApp. <Link className="underline" href="/app/notifications">Alert settings</Link></p>
          </div>
        )}
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        <div className="flex flex-wrap justify-between gap-2">
          {rec ? <button type="button" className="btn btn-danger" disabled={busy} onClick={clear}>Clear day</button> : <span />}
          <div className="flex gap-2">
            <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save shift"}</button>
          </div>
        </div>
      </form>
      {date && <DayPlans date={date} plans={plans} />}
    </Dialog>
  );
}

const remindText = (p: Rec) => {
  if (!p.dueTime) return "In the daily message";
  if (p.remindBeforeMinutes === 0) return "No reminder";
  const m = p.remindBeforeMinutes as number | undefined;
  return m == null ? "Default reminder" : `Reminder ${m >= 60 ? `${m / 60} h` : `${m} min`} before`;
};

function DayPlans({ date, plans }: { date: string; plans: Rec[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [remind, setRemind] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["tasks"] });
  const sorted = [...plans].sort((a, b) => String(a.dueTime ?? "99").localeCompare(String(b.dueTime ?? "99")));

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setErr("What's the plan?");
    setBusy(true); setErr(null);
    const data: Record<string, unknown> = { title: title.trim(), dueDate: date };
    if (time) data.dueTime = time;
    if (time && remind !== "") data.remindBeforeMinutes = Number(remind);
    try {
      await api.create("tasks", data);
      await refresh();
      setTitle(""); setTime(""); setRemind("");
      toast({ kind: "ok", text: time ? `Plan added. You'll get a WhatsApp reminder before ${time}.` : "Plan added to that day's WhatsApp message." });
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const toggle = async (p: Rec) => {
    try { await api.update("tasks", p, { status: p.status === "done" ? "todo" : "done", completedAt: p.status === "done" ? null : new Date().toISOString() }); await refresh(); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const remove = async (p: Rec) => {
    try { await api.remove("tasks", p.id); await refresh(); toast({ kind: "info", text: `Removed “${p.title}”.` }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };

  return (
    <section className="mt-6 border-t border-line pt-5" aria-labelledby="plans-h">
      <h3 id="plans-h" className="font-display text-base font-semibold">Plans</h3>
      {sorted.length > 0 ? (
        <ul className="mt-3 grid gap-2">{sorted.map((p) => (
          <li key={p.id} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2">
            <input type="checkbox" className="h-4 w-4 shrink-0 accent-signal" checked={p.status === "done"} onChange={() => toggle(p)} aria-label={`Mark ${p.title} done`} />
            <div className="min-w-0 flex-1">
              <p className={`text-sm ${p.status === "done" ? "text-ink-faint line-through" : ""}`}>{p.dueTime && <span className="mr-2 tabular-nums text-ink-muted">{p.dueTime}</span>}{p.title}</p>
              <p className="text-xs text-ink-faint">{remindText(p)}</p>
            </div>
            <button className="text-sm text-ink-muted hover:text-danger-ink" onClick={() => remove(p)} aria-label={`Remove ${p.title}`}>Remove</button>
          </li>))}</ul>
      ) : <p className="mt-2 text-sm text-ink-muted">No plans for this day.</p>}
      <form onSubmit={add} noValidate className="mt-4 grid gap-3">
        <div>
          <label htmlFor="dp-title" className="mb-1 block text-sm text-ink-muted">Add a plan</label>
          <input id="dp-title" className="field" placeholder="For example, Pay electricity bill" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="dp-time" className="mb-1 block text-sm text-ink-muted">Time (optional)</label>
            <input id="dp-time" type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <div>
            <label htmlFor="dp-remind" className="mb-1 block text-sm text-ink-muted">WhatsApp reminder</label>
            <select id="dp-remind" className="field" value={remind} onChange={(e) => setRemind(e.target.value)} disabled={!time}>
              <option value="">{time ? "Default" : "Needs a time"}</option><option value="0">None</option><option value="15">15 min before</option><option value="30">30 min before</option><option value="60">1 hour before</option><option value="120">2 hours before</option>
            </select>
          </div>
        </div>
        <p className="text-xs text-ink-faint">Every plan appears in that day&apos;s WhatsApp schedule message. Plans with a time also get their own reminder.</p>
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        <div className="flex justify-end"><button className="btn btn-quiet" disabled={busy}>{busy ? "Adding…" : "Add plan"}</button></div>
      </form>
    </section>
  );
}

function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<RosterImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const close = () => { setCsv(""); setPreview(null); setErr(null); onClose(); };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 200_000) return setErr("That file is over 200 KB. Split it into smaller files.");
    setCsv(await f.text()); setPreview(null); setErr(null);
  };
  const run = async (apply: boolean) => {
    setBusy(true); setErr(null);
    try {
      const r = await api.roster.importCsv(csv, apply);
      if (!apply) { setPreview(r); return; }
      await qc.invalidateQueries({ queryKey: ["roster"] });
      toast({ kind: "ok", text: `Roster imported: ${r.summary.create} added, ${r.summary.update} updated.` });
      close();
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(ROSTER_CSV_TEMPLATE)}`;
  return (
    <Dialog open={open} onClose={close} title="Import your roster">
      <div className="grid gap-4">
        <p className="text-sm text-ink-muted">Use a CSV with a header row: <strong className="text-ink">Date, Shift, Start, End</strong>. Shift can be Morning, Afternoon, Evening, Night or General, or a code such as WO, L, H or OC. Missing times are filled from the usual shift hours. <a className="text-signal underline" href={template} download="roster-template.csv">Download a template</a></p>
        <div>
          <label htmlFor="ri-file" className="mb-1 block text-sm text-ink-muted">CSV file</label>
          <input id="ri-file" type="file" accept=".csv,text/csv,text/plain" className="field" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        <div>
          <label htmlFor="ri-text" className="mb-1 block text-sm text-ink-muted">Or paste it</label>
          <textarea id="ri-text" rows={5} className="field font-mono text-sm" placeholder={"Date,Shift,Start,End\n14-12-2026,Morning,06:00,15:00"} value={csv} onChange={(e) => { setCsv(e.target.value); setPreview(null); }} />
        </div>
        {preview && (
          <div className="grid gap-3">
            <p className="text-sm"><strong>{preview.summary.create}</strong> new · <strong>{preview.summary.update}</strong> changed · <span className="text-ink-muted">{preview.summary.unchanged} unchanged</span>{preview.errors.length ? <span className="text-danger-ink"> · {preview.errors.length} to fix</span> : null}</p>
            {preview.errors.length > 0 && (
              <ul role="alert" className="grid gap-1 rounded-xl border border-danger-line p-3 text-sm text-danger-ink">
                {preview.errors.slice(0, 8).map((e) => <li key={e.line}>Row {e.line}: {e.message}</li>)}
                {preview.errors.length > 8 && <li>…and {preview.errors.length - 8} more</li>}
              </ul>
            )}
            {preview.rows.length > 0 && (
              <div className="max-h-56 overflow-auto rounded-xl border border-line">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-midnight text-left text-ink-muted"><tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Day</th><th className="px-3 py-2">Time</th><th className="px-3 py-2">Change</th></tr></thead>
                  <tbody>{preview.rows.map((r) => (
                    <tr key={r.date} className="border-t border-line">
                      <td className="whitespace-nowrap px-3 py-1.5">{fmtDay(r.date)}</td>
                      <td className="px-3 py-1.5">{r.status === "working" ? cap(r.shift ?? "working") : STATUS_LABEL[r.status]}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 tabular-nums text-ink-muted">{r.startTime ? `${r.startTime}–${r.endTime ?? ""}` : "—"}</td>
                      <td className={`px-3 py-1.5 ${r.action === "create" ? "text-ok" : r.action === "update" ? "text-warn" : "text-ink-faint"}`}>{r.action === "create" ? "New" : r.action === "update" ? "Changed" : "Same"}</td>
                    </tr>))}</tbody>
                </table>
              </div>
            )}
          </div>
        )}
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        <div className="flex justify-end gap-2">
          <button className="btn btn-quiet" onClick={close}>Cancel</button>
          {!preview
            ? <button className="btn btn-primary" disabled={busy || !csv.trim()} onClick={() => run(false)}>{busy ? "Checking…" : "Check file"}</button>
            : <button className="btn btn-accent" disabled={busy || preview.errors.length > 0 || preview.summary.create + preview.summary.update === 0} onClick={() => run(true)}>{busy ? "Importing…" : "Import roster"}</button>}
        </div>
      </div>
    </Dialog>
  );
}

export function Roster() {
  const roster = useQuery({ queryKey: ["roster"], queryFn: async () => (await api.listAll("roster")) as ShiftRec[] });
  const today = dayInTz(new Date());
  const [month, setMonth] = useState(today.slice(0, 7));
  const [editing, setEditing] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const byDate = useMemo(() => new Map((roster.data ?? []).map((s) => [String(s.date), s])), [roster.data]);
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => api.listAll("tasks") });
  const plansByDate = useMemo(() => {
    const m = new Map<string, Rec[]>();
    for (const t of tasks.data ?? []) if (t.dueDate) m.set(String(t.dueDate), [...(m.get(String(t.dueDate)) ?? []), t]);
    return m;
  }, [tasks.data]);
  const summary = rosterMonthSummary(roster.data ?? [], month);
  const [y, m] = month.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  const shiftMonth = (d: number) => { const t = new Date(Date.UTC(y, m - 1 + d, 1)); setMonth(`${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`); };
  const monthName = first.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const upcoming = (roster.data ?? []).filter((s) => s.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 7);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">Times in IST</p>
          <h1 className="text-4xl font-semibold">Shift roster</h1>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-quiet" onClick={() => setEditing(today)}>Add a plan</button>
          <button className="btn btn-primary" onClick={() => setImporting(true)}>Import CSV</button>
        </div>
      </div>

      {roster.isError && <p role="alert" className="glass-card mt-4 p-4 text-danger-ink">The roster could not load: {errText(roster.error)} <button className="ml-2 underline" onClick={() => roster.refetch()}>Retry</button></p>}

      <div className="mt-6 xl:hidden"><NextShiftCard shifts={roster.data ?? []} loading={roster.isLoading} /></div>
      <div className="mt-4 grid gap-4 xl:mt-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="glass-panel min-w-0 p-4 sm:p-5" aria-labelledby="cal-h">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="cal-h" className="font-display text-xl font-semibold">{monthName}</h2>
            <div className="flex gap-2">
              <button className="btn btn-quiet" onClick={() => shiftMonth(-1)} aria-label="Previous month">‹</button>
              <button className="btn btn-quiet" onClick={() => setMonth(today.slice(0, 7))}>Today</button>
              <button className="btn btn-quiet" onClick={() => shiftMonth(1)} aria-label="Next month">›</button>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs text-ink-muted sm:gap-2">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d}>{d}</div>)}</div>
          {roster.isLoading ? <div className="skeleton mt-2 h-80" /> : (
            <div className="mt-2 grid grid-cols-7 gap-1 sm:gap-2">
              {cells.map((d, i) => {
                if (!d) return <div key={`x${i}`} />;
                const s = byDate.get(d);
                const open = (plansByDate.get(d) ?? []).filter((p) => p.status !== "done").length;
                const isToday = d === today;
                return (
                  <button key={d} onClick={() => setEditing(d)} aria-label={`${fmtDay(d)}: ${s ? dayLabel(s) : "nothing set"}${open ? `, ${open} plan${open > 1 ? "s" : ""}` : ""}`}
                    className={`flex min-h-16 flex-col items-start rounded-lg border p-1.5 text-left transition-colors hover:border-line-hover sm:min-h-24 sm:p-2 ${cellStyle(s)} ${isToday ? "outline outline-2 outline-[var(--color-signal)]" : ""}`}>
                    <span className="flex w-full items-center justify-between gap-1">
                      <span className={`text-xs tabular-nums ${isToday ? "font-semibold text-signal" : "text-ink-muted"}`}>{Number(d.slice(8))}</span>
                      {open > 0 && <span aria-hidden className="rounded-full bg-[#db2777] px-1.5 text-[10px] font-semibold leading-4 text-white">{open}</span>}
                    </span>
                    {s && <>
                      <span className="mt-auto text-xs font-semibold sm:hidden">{CODE[s.status === "working" ? s.shift ?? "" : s.status] ?? ""}</span>
                      <span className="mt-auto hidden text-sm font-medium sm:block">{dayLabel(s)}</span>
                      {s.startTime && timedDay(s) && <span className="hidden text-xs tabular-nums text-ink-muted sm:block">{s.startTime}–{s.endTime}</span>}
                    </>}
                  </button>
                );
              })}
            </div>
          )}
          <p className="mt-3 text-xs text-ink-faint">Tap a day to change its shift or add plans. Night shifts are tinted purple, on-call days amber, days off dashed. The pink number is how many plans that day has.</p>
        </section>

        <aside className="grid content-start gap-4">
          <div className="hidden xl:block"><NextShiftCard shifts={roster.data ?? []} loading={roster.isLoading} /></div>
          <section className="glass-panel p-5" aria-labelledby="sum-h">
            <h2 id="sum-h" className="font-display text-lg font-semibold">This month</h2>
            <dl className="mt-3 grid grid-cols-3 gap-3 text-center">
              {[["Shifts", summary.working], ["Nights", summary.nights], ["Hours", summary.hours], ["On call", summary.onCall], ["Leave", summary.leave + summary.holiday], ["Off", summary.weekOff]].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-sunken p-2"><dt className="text-xs text-ink-muted">{k}</dt><dd className="font-display text-xl font-semibold tabular-nums">{v}</dd></div>
              ))}
            </dl>
          </section>
          <section className="glass-panel p-5" aria-labelledby="up-h">
            <h2 id="up-h" className="font-display text-lg font-semibold">Coming up</h2>
            {upcoming.length === 0 ? <p className="mt-2 text-sm text-ink-muted">Nothing scheduled.</p> : (
              <ul className="mt-2 grid gap-1 text-sm">{upcoming.map((s) => {
                const dayPlans = (plansByDate.get(s.date) ?? []).filter((p) => p.status !== "done").sort((a, b) => String(a.dueTime ?? "99").localeCompare(String(b.dueTime ?? "99")));
                return (
                  <li key={s.id} className="border-b border-line py-1.5 last:border-0">
                    <div className="flex justify-between gap-2">
                      <span>{fmtDay(s.date)}</span>
                      <span className="text-right text-ink-muted">{dayLabel(s)}{s.startTime && timedDay(s) ? ` · ${s.startTime}–${s.endTime}` : ""}{s.status === "working" ? ` · ${shiftHours(s)} h` : ""}</span>
                    </div>
                    {dayPlans.map((p) => <p key={p.id} className="mt-0.5 truncate text-xs text-ink-muted"><span className="text-signal">•</span> {p.dueTime ? `${p.dueTime} ` : ""}{p.title}</p>)}
                  </li>
                );
              })}</ul>
            )}
          </section>
        </aside>
      </div>

      <DayDialog date={editing} rec={editing ? byDate.get(editing) : undefined} plans={editing ? plansByDate.get(editing) ?? [] : []} onClose={() => setEditing(null)} />
      <ImportDialog open={importing} onClose={() => setImporting(false)} />
    </div>
  );
}
