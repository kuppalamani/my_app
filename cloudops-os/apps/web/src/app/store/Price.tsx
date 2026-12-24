import { effectivePrice } from "@cloudops/core";

/** Planned price, with any running discount. Purely informational until the store opens. */
export function Price({ b, compact = false }: { b: Record<string, any>; compact?: boolean }) {
  if (b.priceInr == null && b.priceUsd == null) return <span className="text-ink-muted">Price to be announced</span>;
  const inr = effectivePrice(b.priceInr, b.discountPercent, b.discountEnds), usd = effectivePrice(b.priceUsd, b.discountPercent, b.discountEnds);
  const on = inr !== b.priceInr || usd !== b.priceUsd;
  const fmt = (v?: number, cur?: "inr" | "usd") => (v == null ? null : cur === "inr" ? `₹${v.toLocaleString("en-IN")}` : `$${(v / 100).toFixed(2)}`);
  return (
    <span>
      <span className="text-ink-muted">{compact ? "Planned: " : "Planned price: "}</span>
      <b>{[fmt(inr, "inr"), fmt(usd, "usd")].filter(Boolean).join(" · ")}</b>
      {on && <span className="ml-2 text-ink-muted line-through">{[fmt(b.priceInr, "inr"), fmt(b.priceUsd, "usd")].filter(Boolean).join(" · ")}</span>}
      {on && !compact && <span className="ml-2 text-xs" style={{ color: "var(--bp-accent)" }}>{b.discountPercent}% off{b.discountEnds ? ` until ${b.discountEnds}` : ""}</span>}
    </span>
  );
}
