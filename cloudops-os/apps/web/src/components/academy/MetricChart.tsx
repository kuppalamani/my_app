/** A small line chart for a lab metric, drawn on the server. The threshold is a dashed line. */
export function MetricChart({ name, unit, points, threshold }: { name: string; unit?: string; points: number[]; threshold?: number }) {
  const W = 480, H = 150, L = 44, R = 12, T = 12, B = 22;
  const vals = [...points, ...(threshold != null ? [threshold] : [])];
  const hi = Math.max(...vals, 1), lo = Math.min(0, ...vals);
  const top = hi + (hi - lo) * 0.08;
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, points.length - 1);
  const y = (v: number) => T + (1 - (v - lo) / (top - lo || 1)) * (H - T - B);
  const path = points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const fmt = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : String(Math.round(v * 10) / 10));
  const breach = threshold != null ? points.findIndex((v) => v >= threshold) : -1;
  return (
    <figure className="ac-panel p-4">
      <figcaption className="flex items-baseline justify-between gap-2 text-sm"><span className="font-semibold">{name}</span><span className="text-xs opacity-70">last {fmt(points.at(-1)!)}{unit ? ` ${unit}` : ""}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={`${name}: from ${fmt(points[0]!)} to ${fmt(points.at(-1)!)}${threshold != null ? `, threshold ${fmt(threshold)}` : ""}`}>
        {[lo, (lo + top) / 2, top].map((v, i) => (
          <g key={i}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity=".12" /><text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="currentColor" fillOpacity=".6">{fmt(v)}</text></g>
        ))}
        {threshold != null && <><line x1={L} x2={W - R} y1={y(threshold)} y2={y(threshold)} stroke="var(--color-critical)" strokeDasharray="5 4" strokeWidth="1.5" /><text x={L + 6} y={y(threshold) - 5} fontSize="11" fill="var(--color-critical)" paintOrder="stroke" stroke="var(--color-midnight)" strokeWidth="4">threshold {fmt(threshold)}</text></>}
        <path d={path} fill="none" stroke="var(--bp-accent)" strokeWidth="2" strokeLinejoin="round" />
        {breach >= 0 && <circle cx={x(breach)} cy={y(points[breach]!)} r="4" fill="var(--color-critical)" />}
        <text x={L} y={H - 4} fontSize="11" fill="currentColor" fillOpacity=".6">−{points.length - 1} min</text>
        <text x={W - R} y={H - 4} textAnchor="end" fontSize="11" fill="currentColor" fillOpacity=".6">now</text>
      </svg>
    </figure>
  );
}
