"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { shortServiceName, type CostSummary, type ServiceRow } from "@cloudops/core";
import { api, type FinOpsSummary } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const money = (n: number, cur = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency: cur, minimumFractionDigits: n !== 0 && Math.abs(n) < 1 ? 2 : 2, maximumFractionDigits: 2 }).format(n);
const pct = (f: number) => `${Math.round(f * 100)}%`;
const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "just now"; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
};
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const monthShort = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });

function Change({ f, invert = true }: { f: number | null; invert?: boolean }) {
  if (f === null) return <span className="text-ink-faint">new</span>;
  if (Math.abs(f) < 0.005) return <span className="text-ink-muted">no change</span>;
  const up = f > 0;
  // For costs, up is bad (red) and down is good.
  const bad = invert ? up : !up;
  return <span className={bad ? "text-[#ff8a85]" : "text-ok"}>{up ? "▲" : "▼"} {pct(Math.abs(f))}</span>;
}

/** Daily cost this month as bars, with the same day last month as a small marker. */
function DailyChart({ s }: { s: CostSummary }) {
  const [hover, setHover] = useState<number | null>(null);
  const days = Array.from({ length: s.daysInMonth }, (_, i) => s.daily.find((d) => Number(d.date.slice(8, 10)) === i + 1) ?? null);
  const max = Math.max(0.01, ...s.daily.map((d) => Math.max(d.total, d.prev ?? 0)));
  const h = hover !== null ? days[hover] : null;
  return (
    <section className="glass-panel p-5" aria-labelledby="dc-h">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="dc-h" className="font-display text-lg font-semibold">Cost per day, {s.monthLabel}</h2>
        <p className="flex items-center gap-4 text-xs text-ink-muted">
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-signal" />This month</span>
          <span className="flex items-center gap-1.5"><i className="h-0.5 w-3 bg-[#8a8a8a]" />Same day last month</span>
        </p>
      </div>
      <div className="relative mt-5">
        <div className="pointer-events-none absolute right-0 top-0 text-xs text-ink-faint">{money(max, s.currency)}</div>
        <div role="img" aria-label={`Daily cost: ${s.daily.map((d) => `${dayLabel(d.date)} ${money(d.total, s.currency)}`).join(", ")}`}
          className="flex h-44 items-end gap-[3px] border-b border-[#2a2a2a] pt-5" onMouseLeave={() => setHover(null)}>
          {days.map((d, i) => (
            <div key={i} className="relative flex h-full flex-1 items-end justify-center" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={d ? 0 : -1}>
              {d ? <div className={`w-full max-w-4 rounded-t-[4px] ${hover === i ? "bg-[#ff6f6a]" : "bg-signal"}`} style={{ height: `${Math.max(2, (d.total / max) * 100)}%` }} />
                : <div className="w-full max-w-4 rounded-t-[4px] border border-dashed border-white/10" style={{ height: 6 }} />}
              {d?.prev != null && <i className="absolute left-0 right-0 mx-auto h-0.5 max-w-4 bg-[#8a8a8a]" style={{ bottom: `${(d.prev / max) * 100}%` }} />}
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-xs text-ink-faint"><span>1</span><span>{Math.ceil(s.daysInMonth / 2)}</span><span>{s.daysInMonth}</span></div>
        {h && (
          <div role="status" className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-lg border border-[#2c2c2c] bg-[#0d0d0d] px-3 py-1.5 text-sm shadow">
            <b>{dayLabel(h.date)}</b> · {money(h.total, s.currency)}{h.prev != null ? <span className="text-ink-muted"> · last month {money(h.prev, s.currency)}</span> : null}
          </div>
        )}
      </div>
    </section>
  );
}

function Months({ s }: { s: CostSummary }) {
  const max = Math.max(0.01, ...s.months.map((m) => m.total));
  return (
    <section className="glass-panel p-5" aria-labelledby="mo-h">
      <h2 id="mo-h" className="font-display text-lg font-semibold">Six months</h2>
      <ul className="mt-4 grid gap-2.5">
        {s.months.map((m, i) => (
          <li key={m.month} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
            <span className={i === s.months.length - 1 ? "font-semibold" : "text-ink-muted"}>{monthShort(m.month)}</span>
            <span className="h-3 overflow-hidden rounded-sm bg-[#151515]"><i className={`block h-full rounded-sm ${i === s.months.length - 1 ? "bg-signal" : "bg-[#5a5a5a]"}`} style={{ width: `${(m.total / max) * 100}%` }} /></span>
            <span className="tabular-nums">{money(m.total, s.currency)}{i === s.months.length - 1 ? <span className="text-ink-faint"> so far</span> : null}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Mini({ values, cur }: { values: number[]; cur: string }) {
  const max = Math.max(0.0001, ...values);
  return (
    <span className="flex h-6 items-end gap-[2px]" role="img" aria-label={`Last six months: ${values.map((v) => money(v, cur)).join(", ")}`}>
      {values.map((v, i) => <i key={i} className={`w-1.5 rounded-t-[2px] ${i === values.length - 1 ? "bg-signal" : "bg-[#555]"}`} style={{ height: `${Math.max(8, (v / max) * 100)}%` }} />)}
    </span>
  );
}

function Services({ s }: { s: CostSummary }) {
  const [q, setQ] = useState("");
  const rows = s.services.filter((r) => !q || r.service.toLowerCase().includes(q.toLowerCase()) || shortServiceName(r.service).toLowerCase().includes(q.toLowerCase()));
  const maxShare = Math.max(0.01, ...s.services.map((r) => r.share));
  const row = (r: ServiceRow) => (
    <tr key={r.service} className="border-t border-[#1c1c1c]">
      <td data-l="Service" className="py-3 pr-3"><span className="font-medium">{shortServiceName(r.service)}</span>{shortServiceName(r.service) !== r.service && <span className="block text-xs text-ink-faint">{r.service}</span>}</td>
      <td data-l="This month" className="py-3 pr-3 text-right tabular-nums font-semibold">{money(r.mtd, s.currency)}</td>
      <td data-l="Same days last month" className="py-3 pr-3 text-right tabular-nums text-ink-muted">{money(r.prevSamePeriod, s.currency)}</td>
      <td data-l="Change" className="py-3 pr-3 text-right"><Change f={r.change} /></td>
      <td data-l="Last month" className="py-3 pr-3 text-right tabular-nums text-ink-muted">{money(r.lastMonth, s.currency)}</td>
      <td data-l="Share" className="py-3 pr-3"><span className="flex items-center gap-2"><span className="h-2 w-20 overflow-hidden rounded-sm bg-[#151515]"><i className="block h-full bg-signal" style={{ width: `${(r.share / maxShare) * 100}%` }} /></span><span className="w-9 text-right text-xs text-ink-muted">{pct(r.share)}</span></span></td>
      <td data-l="6 months" className="py-3"><Mini values={r.months} cur={s.currency} /></td>
    </tr>
  );
  return (
    <section className="glass-panel p-5" aria-labelledby="sv-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sv-h" className="font-display text-lg font-semibold">Every service <span className="text-sm font-normal text-ink-muted">· {s.services.length}</span></h2>
        <label className="sr-only" htmlFor="sv-q">Find a service</label>
        <input id="sv-q" className="field w-full sm:w-64" placeholder="Find a service" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="stack w-full min-w-[720px] text-sm max-sm:min-w-0">
          <thead><tr className="text-left text-xs text-ink-faint">
            <th className="py-2 pr-3 font-normal">Service</th><th className="py-2 pr-3 text-right font-normal">This month</th>
            <th className="py-2 pr-3 text-right font-normal">Same days last month</th><th className="py-2 pr-3 text-right font-normal">Change</th>
            <th className="py-2 pr-3 text-right font-normal">Last month</th><th className="py-2 pr-3 font-normal">Share</th><th className="py-2 font-normal">6 months</th>
          </tr></thead>
          <tbody>{rows.map(row)}</tbody>
        </table>
        {!rows.length && <p className="py-6 text-center text-ink-muted">{q ? "No service matches that." : "No costs recorded yet."}</p>}
      </div>
      <p className="mt-3 text-xs text-ink-faint">Usage cost before credits and refunds, from AWS Cost Explorer. Data runs to yesterday.</p>
    </section>
  );
}

function BudgetDialog({ open, onClose, data }: { open: boolean; onClose: () => void; data: FinOpsSummary }) {
  const qc = useQueryClient();
  const toast = useToast();
  const b = data.budget;
  const [limit, setLimit] = useState(String(b?.monthlyLimitUsd ?? 5));
  const [alerts, setAlerts] = useState((b?.alertThresholdsPct ?? [50, 80, 100]).join(", "));
  const [auto, setAuto] = useState(Boolean(b?.autoRefreshDaily));
  const [err, setErr] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(limit);
    if (!Number.isFinite(n) || n <= 0) return setErr("Enter a monthly budget above 0.");
    const th = alerts.split(/[,\s]+/).filter(Boolean).map(Number);
    if (th.some((t) => !Number.isFinite(t) || t < 1 || t > 200)) return setErr("Alert levels are percentages between 1 and 200, like 50, 80, 100.");
    const body = { monthlyLimitUsd: n, alertThresholdsPct: [...new Set(th)].sort((a, c) => a - c), autoRefreshDaily: auto };
    try {
      if (b) await api.update("budgets", b, body); else await api.create("budgets", { name: "AWS monthly", ...body });
      await qc.invalidateQueries({ queryKey: ["finops"] });
      toast({ kind: "ok", text: "Budget saved." }); onClose();
    } catch (x) { setErr(errText(x)); }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Budget and refresh">
      <form onSubmit={save} noValidate className="grid gap-4">
        <div><label htmlFor="bd-l" className="mb-1 block text-sm text-ink-muted">Monthly budget (USD)</label><input id="bd-l" className="field" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} /></div>
        <div><label htmlFor="bd-a" className="mb-1 block text-sm text-ink-muted">Warn me at (% of budget)</label><input id="bd-a" className="field" value={alerts} onChange={(e) => setAlerts(e.target.value)} /></div>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-[#f04a44]" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
          <span>Refresh automatically every morning<span className="block text-xs text-ink-faint">Each refresh makes three Cost Explorer requests, about $0.03. Daily refresh is roughly $0.90 a month; refreshing by hand now and then costs cents.</span></span></label>
        {err && <p role="alert" className="text-sm text-[#ff9aa0]">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary">Save</button></div>
      </form>
    </Dialog>
  );
}

function Connect() {
  return (
    <section className="glass-card border-[#5c1a17] p-5" aria-labelledby="cn-h">
      <h2 id="cn-h" className="font-semibold">Showing sample data. Connect your AWS account to see your real costs.</h2>
      <ol className="mt-3 grid list-decimal gap-1.5 pl-5 text-sm text-ink-muted">
        <li>In AWS, open Cost Explorer once so AWS starts collecting cost data.</li>
        <li>Create the read-only role with <code className="text-ink">infra/finops-readonly</code> (Terraform) or the steps in DEPLOY.md. It can only read costs.</li>
        <li>In Vercel, turn on OIDC for this project and add <code className="text-ink">AWS_ROLE_ARN</code>, then redeploy and press Refresh.</li>
      </ol>
      <p className="mt-3 text-xs text-ink-faint">No AWS access keys are stored: Vercel gets short-lived credentials for each request.</p>
    </section>
  );
}

export function FinOps() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["finops"], queryFn: api.finops.summary });
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const d = q.data;
  const s = d?.summary ?? null;
  const waitUntil = d?.nextRefreshAt ? Date.parse(d.nextRefreshAt) : 0;
  const canRefresh = Boolean(d?.connected) && Date.now() >= waitUntil;
  const refresh = async () => {
    setBusy(true);
    try { qc.setQueryData(["finops"], await api.finops.refresh()); toast({ kind: "ok", text: "Costs updated from AWS." }); }
    catch (e) { toast({ kind: "error", text: errText(e) }); } finally { setBusy(false); }
  };
  const budget = s?.budget ?? null;
  const top = useMemo(() => s?.services.slice(0, 3) ?? [], [s]);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">{s ? `${s.monthLabel} · ${s.isSampleData ? "sample data" : `updated ${ago(s.takenAt)}`}` : q.isLoading ? "Loading…" : "AWS costs"}</p>
          <h1 className="text-4xl font-semibold">FinOps</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-quiet" onClick={() => setBudgetOpen(true)}>Budget</button>
          {d?.connected && <button className="btn btn-primary" onClick={refresh} disabled={busy || !canRefresh}
            title={!canRefresh && waitUntil ? `Next refresh after ${new Date(waitUntil).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : undefined}>
            {busy ? "Refreshing…" : d.hasData ? "Refresh" : "Load my costs"}</button>}
        </div>
      </div>
      {!canRefresh && d?.connected && waitUntil > Date.now() && <p className="mt-2 text-xs text-ink-faint">Refresh is available again at {new Date(waitUntil).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}. Cost Explorer charges per request.</p>}

      {q.isError && <p role="alert" className="glass-card mt-4 p-4 text-[#ff9aa0]">Costs could not load: {errText(q.error)} <button className="ml-2 underline" onClick={() => q.refetch()}>Retry</button></p>}
      {q.isLoading && <div className="skeleton mt-6 h-72" />}
      {d && !d.connected && <div className="mt-5"><Connect /></div>}
      {d?.connected && !s && <p className="glass-card mt-6 p-8 text-center text-ink-muted">Connected. Press “Load my costs” to read your costs from AWS.</p>}

      {s && (
        <>
          {s.spikes.length > 0 && (
            <div role="alert" className="glass-card mt-5 border-[#5c1a17] p-4 text-sm">
              <p className="font-semibold text-signal">Cost spike {dayLabel(s.spikes[0]!.date)}</p>
              <ul className="mt-1 text-ink-muted">{s.spikes.map((x) => <li key={x.service}>{shortServiceName(x.service)}: {money(x.amount, s.currency)} against a usual {money(x.usual, s.currency)} a day.</li>)}</ul>
            </div>
          )}
          {budget && budget.crossed.length > 0 && (
            <p role="status" className="glass-card mt-3 p-4 text-sm"><b className={budget.usedPct >= 1 ? "text-signal" : "text-warn"}>{pct(budget.usedPct)} of your {money(budget.limit, s.currency)} budget used</b> <span className="text-ink-muted">with {s.daysInMonth - s.daysSoFar} days to go.</span></p>
          )}

          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="glass-card p-5"><p className="text-sm text-ink-muted">Month to date</p><p className="mt-1 font-display text-3xl font-semibold tabular-nums">{money(s.mtd, s.currency)}</p><p className="mt-1 text-sm"><Change f={s.change} /> <span className="text-ink-faint">vs same {s.daysSoFar} days last month</span></p></div>
            <div className="glass-card p-5"><p className="text-sm text-ink-muted">Forecast for {s.monthLabel.split(" ")[0]}</p><p className="mt-1 font-display text-3xl font-semibold tabular-nums">{money(s.forecast, s.currency)}</p><p className="mt-1 text-sm text-ink-faint">{s.forecastSource === "aws" ? "AWS forecast" : "Projected from this month's pace"}</p></div>
            <div className="glass-card p-5"><p className="text-sm text-ink-muted">Budget</p>
              {budget ? <>
                <p className="mt-1 font-display text-3xl font-semibold tabular-nums">{pct(budget.usedPct)}</p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#1a1a1a]"><i className={`block h-full rounded-full ${budget.usedPct >= 1 ? "bg-signal" : budget.usedPct >= 0.8 ? "bg-warn" : "bg-ok"}`} style={{ width: `${Math.min(100, budget.usedPct * 100)}%` }} /></div>
                <p className="mt-1.5 text-sm text-ink-faint">of {money(budget.limit, s.currency)} · forecast {pct(budget.forecastPct)}</p>
              </> : <><p className="mt-2 text-sm text-ink-muted">No budget set.</p><button className="mt-2 text-sm text-signal underline" onClick={() => setBudgetOpen(true)}>Set a monthly budget</button></>}
            </div>
            <div className="glass-card p-5"><p className="text-sm text-ink-muted">Last month</p><p className="mt-1 font-display text-3xl font-semibold tabular-nums">{money(s.lastMonthTotal, s.currency)}</p><p className="mt-1 text-sm text-ink-faint">{top.length ? `Most: ${top.map((t) => shortServiceName(t.service)).join(", ")}` : "No spend"}</p></div>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
            <DailyChart s={s} />
            <Months s={s} />
          </div>
          <div className="mt-4"><Services s={s} /></div>
        </>
      )}
      {d && <BudgetDialog key={`${d.budget?.version ?? 0}-${budgetOpen}`} open={budgetOpen} onClose={() => setBudgetOpen(false)} data={d} />}
    </div>
  );
}
