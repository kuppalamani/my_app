import type { LearningStats } from "@/lib/api";

/** Progress ring with the percentage in the middle. Decorative stroke, accessible label. */
export function ProgressRing({ pct, size = 64, label }: { pct: number; size?: number; label: string }) {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <svg role="img" aria-label={`${label}: ${p}% complete`} width={size} height={size} viewBox="0 0 36 36" className="shrink-0">
      <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--color-line)" strokeWidth="3.4" />
      {p > 0 && <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--color-signal)" strokeWidth="3.4" strokeDasharray={`${p} 100`}
        strokeLinecap="round" transform="rotate(-90 18 18)" className="transition-[stroke-dasharray] duration-500" />}
      <text x="18" y="21" textAnchor="middle" fontFamily="Poppins, sans-serif" fontWeight={700} fontSize={p === 100 ? 8 : 9} fill="var(--color-ink)">{p}</text>
    </svg>
  );
}

const hrs = (m: number) => (m >= 60 ? `${Math.round((m / 60) * 10) / 10} h` : `${m} min`);

/** Monday–Sunday minutes as bars. Today is the accent; future days are outlined. */
export function WeekBars({ stats, targetMinutes }: { stats: LearningStats; targetMinutes?: number }) {
  const max = Math.max(60, ...stats.week.map((d) => d.minutes));
  const summary = stats.week.map((d) => `${d.label} ${d.minutes} minutes`).join(", ");
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-semibold">Time this week</h2>
        <span className="text-sm text-ink-muted">{hrs(stats.weekMinutes)}{targetMinutes ? ` of ${hrs(targetMinutes)}` : ""}</span>
      </div>
      <div role="img" aria-label={`Learning time this week: ${summary}`} className="mt-4 flex h-32 items-end gap-2">
        {stats.week.map((d) => {
          const today = d.date === stats.today;
          const h = d.minutes === 0 ? 4 : Math.max(8, Math.round((d.minutes / max) * 104));
          return (
            <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
              <span className={`text-[11px] ${d.minutes ? "text-ink-muted" : "text-transparent"}`}>{d.minutes || 0}</span>
              <div className={`w-full max-w-7 rounded-t-md rounded-b-sm ${today ? "bg-signal" : d.future ? "border border-dashed border-line-strong" : "bg-line-hover"}`} style={{ height: h }} />
              <span className={`text-xs ${today ? "font-semibold text-ink" : "text-ink-faint"}`}>{d.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const SHADES = ["var(--heat-0)", "var(--heat-1)", "var(--heat-2)", "var(--heat-3)"];

/** Ten weeks of activity, one column per week, Monday at the top. */
export function StreakHeatmap({ stats }: { stats: LearningStats }) {
  const weeks = Array.from({ length: stats.heatmap.length / 7 }, (_, w) => stats.heatmap.slice(w * 7, w * 7 + 7));
  const active = stats.heatmap.filter((c) => c.minutes > 0).length;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-semibold">Streak</h2>
        <span className="text-sm text-ink-muted">{stats.streak} {stats.streak === 1 ? "day" : "days"}</span>
      </div>
      <div role="img" aria-label={`Learned on ${active} of the last ${stats.heatmap.length} days. Current streak ${stats.streak} days.`} className="mt-4 flex gap-1">
        {weeks.map((w, i) => (
          <div key={i} className="flex flex-1 flex-col gap-1">
            {w.map((c) => (
              <span key={c.date} title={c.level < 0 ? undefined : `${c.date}: ${c.minutes} min`}
                className="aspect-square w-full rounded-[3px]" style={{ background: c.level < 0 ? "transparent" : SHADES[c.level], outline: c.date === stats.today ? "1px solid var(--color-ink)" : undefined }} />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-ink-faint">
        <span>Last 10 weeks</span>
        <span className="flex items-center gap-1" aria-hidden>Less {SHADES.map((s) => <span key={s} className="h-2.5 w-2.5 rounded-[2px]" style={{ background: s }} />)} More</span>
      </div>
    </div>
  );
}
