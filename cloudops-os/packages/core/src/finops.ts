/**
 * FinOps maths over a Cost Explorer snapshot: month-to-date versus the same days last month,
 * forecast, budget, cost per service and day-level spikes. Pure functions, no I/O.
 */
export interface CostDay { date: string; services: Record<string, number> }
export interface CostMonth { month: string; services: Record<string, number> }
export interface SnapshotLike { takenAt: string; currency?: string; daily: CostDay[]; monthly: CostMonth[]; forecast?: number | null; isSampleData?: boolean }
export interface BudgetLike { monthlyLimitUsd: number; alertThresholdsPct?: number[] }

export interface ServiceRow {
  service: string;
  mtd: number;
  prevSamePeriod: number;
  change: number | null; // fraction, null when last month was 0
  lastMonth: number;
  share: number; // of month-to-date
  months: number[]; // oldest → newest, same order as summary.months
  daily: number[]; // this month, one per day so far
}
export interface Spike { service: string; date: string; amount: number; usual: number }

export interface CostSummary {
  currency: string;
  takenAt: string;
  isSampleData: boolean;
  today: string;
  monthLabel: string;
  daysSoFar: number;
  daysInMonth: number;
  mtd: number;
  prevSamePeriod: number;
  change: number | null;
  lastMonthTotal: number;
  forecast: number;
  forecastSource: "aws" | "trend";
  budget: { limit: number; usedPct: number; forecastPct: number; crossed: number[] } | null;
  daily: Array<{ date: string; total: number; prev: number | null }>;
  months: Array<{ month: string; total: number }>;
  services: ServiceRow[];
  spikes: Spike[];
}

const round = (n: number) => Math.round(n * 100) / 100;
const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-based
const monthKey = (d: string) => d.slice(0, 7);
const prevMonthKey = (key: string) => {
  const [y, m] = key.split("-").map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

/** today is the YYYY-MM-DD the summary is for (the owner's local date). */
export function summarizeCosts(snap: SnapshotLike, budget: BudgetLike | null, today: string): CostSummary {
  const cur = monthKey(today);
  const prev = prevMonthKey(cur);
  const [y, m] = cur.split("-").map(Number) as [number, number];
  const dim = daysIn(y, m);
  // Cost Explorer data stops at yesterday; count only days that have data, up to today.
  const curDays = snap.daily.filter((d) => monthKey(d.date) === cur && d.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const prevDays = snap.daily.filter((d) => monthKey(d.date) === prev).sort((a, b) => a.date.localeCompare(b.date));
  const daysSoFar = curDays.length ? Number(curDays.at(-1)!.date.slice(8, 10)) : 0;
  const prevByDay = new Map(prevDays.map((d) => [Number(d.date.slice(8, 10)), d]));
  const prevWindow = prevDays.filter((d) => Number(d.date.slice(8, 10)) <= daysSoFar);

  const serviceNames = new Set<string>();
  for (const d of [...curDays, ...prevDays]) for (const s of Object.keys(d.services)) serviceNames.add(s);
  const monthsSorted = [...snap.monthly].sort((a, b) => a.month.localeCompare(b.month)).slice(-6);
  for (const mo of monthsSorted) for (const s of Object.keys(mo.services)) serviceNames.add(s);

  const mtd = round(curDays.reduce((a, d) => a + sum(d.services), 0));
  const prevSamePeriod = round(prevWindow.reduce((a, d) => a + sum(d.services), 0));
  const lastMonthFromDaily = prevDays.reduce((a, d) => a + sum(d.services), 0);
  const lastMonthRow = snap.monthly.find((mo) => mo.month === prev);
  const lastMonthTotal = round(lastMonthRow ? sum(lastMonthRow.services) : lastMonthFromDaily);

  const trend = daysSoFar ? (mtd / daysSoFar) * dim : 0;
  const awsForecast = typeof snap.forecast === "number" && snap.forecast >= 0 ? mtd + snap.forecast : null;
  const forecast = round(awsForecast ?? trend);

  const services: ServiceRow[] = [...serviceNames].map((service) => {
    const daily = Array.from({ length: daysSoFar }, (_, i) => curDays.find((d) => Number(d.date.slice(8, 10)) === i + 1)?.services[service] ?? 0);
    const s = round(daily.reduce((a, b) => a + b, 0));
    const p = round(prevWindow.reduce((a, d) => a + (d.services[service] ?? 0), 0));
    const lm = round(lastMonthRow ? lastMonthRow.services[service] ?? 0 : prevDays.reduce((a, d) => a + (d.services[service] ?? 0), 0));
    return {
      service, mtd: s, prevSamePeriod: p, change: p > 0 ? (s - p) / p : null, lastMonth: lm,
      share: mtd > 0 ? s / mtd : 0,
      months: monthsSorted.map((mo) => round(mo.month === cur ? s : mo.services[service] ?? 0)),
      daily: daily.map(round),
    };
  }).filter((r) => r.mtd > 0.004 || r.lastMonth > 0.004 || r.months.some((v) => v > 0.004))
    .sort((a, b) => b.mtd - a.mtd || b.lastMonth - a.lastMonth);

  // A spike: the latest day is at least twice the service's average over the 7 days before it,
  // and at least 0.50 above it, so pennies don't raise alarms.
  const spikes: Spike[] = [];
  const all = [...prevDays, ...curDays];
  const last = all.at(-1);
  if (last) {
    const before = all.slice(-8, -1);
    for (const service of serviceNames) {
      const amount = last.services[service] ?? 0;
      const usual = before.length ? before.reduce((a, d) => a + (d.services[service] ?? 0), 0) / before.length : 0;
      if (amount >= 2 * usual && amount - usual >= 0.5) spikes.push({ service, date: last.date, amount: round(amount), usual: round(usual) });
    }
    spikes.sort((a, b) => b.amount - b.usual - (a.amount - a.usual));
  }

  const limit = budget?.monthlyLimitUsd ?? 0;
  return {
    currency: snap.currency ?? "USD",
    takenAt: snap.takenAt,
    isSampleData: Boolean(snap.isSampleData),
    today,
    monthLabel: new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }),
    daysSoFar, daysInMonth: dim,
    mtd, prevSamePeriod, change: prevSamePeriod > 0 ? (mtd - prevSamePeriod) / prevSamePeriod : null,
    lastMonthTotal, forecast, forecastSource: awsForecast !== null ? "aws" : "trend",
    budget: limit > 0 ? {
      limit, usedPct: mtd / limit, forecastPct: forecast / limit,
      crossed: (budget?.alertThresholdsPct ?? [50, 80, 100]).filter((t) => mtd / limit >= t / 100).sort((a, b) => a - b),
    } : null,
    daily: curDays.map((d) => {
      const day = Number(d.date.slice(8, 10));
      const p = prevByDay.get(day);
      return { date: d.date, total: round(sum(d.services)), prev: p ? round(sum(p.services)) : null };
    }),
    months: monthsSorted.map((mo) => ({ month: mo.month, total: round(mo.month === cur ? mtd : sum(mo.services)) })),
    services,
    spikes,
  };
}

/** Short service names for charts ("Amazon Elastic Compute Cloud - Compute" → "EC2 - Compute"). */
export function shortServiceName(name: string): string {
  const map: Array<[RegExp, string]> = [
    [/^Amazon Elastic Compute Cloud - Compute$/, "EC2 - Compute"], [/^EC2 - Other$/, "EC2 - Other"],
    [/^Amazon Simple Storage Service$/, "S3"], [/^Amazon Relational Database Service$/, "RDS"],
    [/^Amazon DynamoDB$/, "DynamoDB"], [/^AWS Lambda$/, "Lambda"], [/^Amazon CloudFront$/, "CloudFront"],
    [/^Amazon Virtual Private Cloud$/, "VPC"], [/^AmazonCloudWatch$/, "CloudWatch"], [/^Amazon CloudWatch$/, "CloudWatch"],
    [/^Amazon API Gateway$/, "API Gateway"], [/^Amazon Route 53$/, "Route 53"], [/^AWS Key Management Service$/, "KMS"],
    [/^Amazon Elastic Load Balancing$/, "Load Balancing"], [/^Amazon Elastic Container Service$/, "ECS"],
    [/^Amazon Elastic Container Registry.*$/, "ECR"], [/^Amazon Elastic Kubernetes Service$/, "EKS"],
    [/^AWS Secrets Manager$/, "Secrets Manager"], [/^Amazon Simple Notification Service$/, "SNS"],
    [/^Amazon Simple Queue Service$/, "SQS"], [/^AWS Cost Explorer$/, "Cost Explorer"], [/^Tax$/, "Tax"],
  ];
  for (const [re, short] of map) if (re.test(name)) return short;
  return name.replace(/^(Amazon|AWS)\s+/, "");
}

/** Realistic small-account sample, for local development and the "not connected" preview. */
export function sampleCostSnapshot(today: string): SnapshotLike {
  const [y, m] = today.split("-").map(Number) as [number, number];
  const start = new Date(Date.UTC(y, m - 2, 1));
  const end = new Date(`${today}T00:00:00Z`);
  const base: Record<string, number> = {
    "Amazon Virtual Private Cloud": 0.12, "AWS Lambda": 0.01, "Amazon DynamoDB": 0.02, "Amazon Simple Storage Service": 0.03,
    "Amazon API Gateway": 0.01, "AmazonCloudWatch": 0.04, "AWS Key Management Service": 0.03, "Amazon Route 53": 0.017,
    "AWS Cost Explorer": 0.03, "Amazon Elastic Compute Cloud - Compute": 0.28,
  };
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const daily: CostDay[] = [];
  for (let d = new Date(start); d < end; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    const services: Record<string, number> = {};
    for (const [k, v] of Object.entries(base)) services[k] = round(v * (0.8 + rnd() * 0.4));
    daily.push({ date, services });
  }
  // A forgotten NAT gateway yesterday, to show what a spike looks like.
  const lastDay = daily.at(-1);
  if (lastDay) lastDay.services["Amazon Virtual Private Cloud"] = 1.18;
  const monthly: CostMonth[] = [];
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - 1 - i, 1));
    const month = dt.toISOString().slice(0, 7);
    const days = daily.filter((dd) => dd.date.startsWith(month));
    const services: Record<string, number> = {};
    if (days.length) for (const dd of days) for (const [k, v] of Object.entries(dd.services)) services[k] = round((services[k] ?? 0) + v);
    else for (const [k, v] of Object.entries(base)) services[k] = round(v * 30 * (0.6 + i * 0.05));
    monthly.push({ month, services });
  }
  return { takenAt: new Date().toISOString(), currency: "USD", daily, monthly, forecast: null, isSampleData: true };
}
