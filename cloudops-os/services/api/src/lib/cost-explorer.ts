import { CostExplorerClient, GetCostAndUsageCommand, GetCostForecastCommand, type Expression, type ResultByTime } from "@aws-sdk/client-cost-explorer";
import type { AwsCredentialIdentityProvider } from "@smithy/types";
import type { CostSource } from "./finops.js";
import type { CostDay, CostMonth } from "@cloudops/core";

/** Usage cost before credits and refunds, so each service shows what it actually consumed. */
const USAGE_ONLY: Expression = { Not: { Dimensions: { Key: "RECORD_TYPE", Values: ["Credit", "Refund"] } } };

const addDays = (d: string, n: number) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const firstOfMonth = (d: string, back = 0) => { const x = new Date(`${d.slice(0, 7)}-01T00:00:00Z`); x.setUTCMonth(x.getUTCMonth() - back); return x.toISOString().slice(0, 10); };

function byService(r: ResultByTime): Record<string, number> {
  const out: Record<string, number> = {};
  for (const g of r.Groups ?? []) {
    const amount = Number(g.Metrics?.UnblendedCost?.Amount ?? 0);
    if (Math.abs(amount) >= 0.0001) out[g.Keys?.[0] ?? "Other"] = Math.round(amount * 10000) / 10000;
  }
  return out;
}

/**
 * Cost Explorer reader. Three paid requests per pull (about $0.03): daily by service since the
 * start of last month, monthly by service for six months, and the forecast for the rest of this month.
 */
export function createCostExplorerSource(credentials: AwsCredentialIdentityProvider): CostSource {
  const ce = new CostExplorerClient({ region: "us-east-1", credentials });

  async function all(input: ConstructorParameters<typeof GetCostAndUsageCommand>[0]) {
    const results: ResultByTime[] = [];
    let token: string | undefined;
    let currency = "USD";
    do {
      const r = await ce.send(new GetCostAndUsageCommand({ ...input, NextPageToken: token }));
      results.push(...(r.ResultsByTime ?? []));
      for (const rt of r.ResultsByTime ?? []) for (const g of rt.Groups ?? []) currency = g.Metrics?.UnblendedCost?.Unit ?? currency;
      token = r.NextPageToken;
    } while (token && results.length < 400);
    return { results, currency };
  }

  return {
    async pull(todayUtc) {
      const common = { Metrics: ["UnblendedCost"], GroupBy: [{ Type: "DIMENSION" as const, Key: "SERVICE" }], Filter: USAGE_ONLY };
      const startDaily = firstOfMonth(todayUtc, 1);
      const daily = startDaily < todayUtc ? await all({ ...common, Granularity: "DAILY", TimePeriod: { Start: startDaily, End: todayUtc } }) : { results: [], currency: "USD" };
      const startMonthly = firstOfMonth(todayUtc, 5);
      const monthly = await all({ ...common, Granularity: "MONTHLY", TimePeriod: { Start: startMonthly, End: addDays(todayUtc, 1) } });
      let forecast: number | null = null;
      try {
        const f = await ce.send(new GetCostForecastCommand({
          TimePeriod: { Start: todayUtc, End: firstOfMonth(addDays(firstOfMonth(todayUtc), 32)) },
          Metric: "UNBLENDED_COST", Granularity: "MONTHLY", Filter: USAGE_ONLY,
        }));
        forecast = Number(f.Total?.Amount ?? NaN);
        if (!Number.isFinite(forecast)) forecast = null;
      } catch {
        forecast = null; // new accounts have too little history to forecast; the screen projects from the trend
      }
      return {
        currency: daily.currency || monthly.currency,
        daily: daily.results.map((r): CostDay => ({ date: r.TimePeriod!.Start!, services: byService(r) })),
        monthly: monthly.results.map((r): CostMonth => ({ month: r.TimePeriod!.Start!.slice(0, 7), services: byService(r) })),
        forecast,
      };
    },
  };
}
