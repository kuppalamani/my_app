import { ENTITIES, summarizeCosts, sampleCostSnapshot, dayInTz, type CostDay, type CostMonth, type StoredRecord } from "@cloudops/core";
import type { Repo, RepoCtx } from "./repo.js";
import { HttpError } from "./http.js";

/** Reads costs from AWS. The Vercel deployment uses Cost Explorer through a read-only role (OIDC, no keys). */
export interface CostSource {
  pull(todayUtc: string): Promise<{ daily: CostDay[]; monthly: CostMonth[]; forecast: number | null; currency: string; accountId?: string }>;
}

const S = ENTITIES.CostSnapshot;
const B = ENTITIES.Budget;
const SNAPSHOT_ID = "latest";
/** Cost Explorer bills each API request; a pull makes about three, so refreshes are spaced out. */
export const MIN_REFRESH_MS = 6 * 60 * 60 * 1000;

export function createFinOps(repo: Repo, source?: CostSource, now: () => Date = () => new Date()) {
  async function current(ownerId: string): Promise<StoredRecord | null> {
    try { return await repo.get(S, ownerId, SNAPSHOT_ID); } catch (e) { if ((e as HttpError).status === 404) return null; throw e; }
  }
  async function budget(ownerId: string) {
    return (await repo.list(B, ownerId, { limit: 1 })).items[0] ?? null;
  }

  async function summary(ownerId: string) {
    const [snap, bud] = await Promise.all([current(ownerId), budget(ownerId)]);
    const today = dayInTz(now());
    // Not connected and nothing stored: show a clearly marked sample so the screen can be explored.
    const shown = snap ?? (source ? null : { ...sampleCostSnapshot(today) });
    const last = snap ? Date.parse(String(snap.takenAt)) : 0;
    return {
      connected: Boolean(source),
      hasData: Boolean(snap),
      nextRefreshAt: snap ? new Date(last + MIN_REFRESH_MS).toISOString() : null,
      budget: bud ? { id: bud.id, version: bud.version, monthlyLimitUsd: bud.monthlyLimitUsd, alertThresholdsPct: bud.alertThresholdsPct, autoRefreshDaily: bud.autoRefreshDaily } : null,
      summary: shown ? summarizeCosts(shown as never, bud ? { monthlyLimitUsd: Number(bud.monthlyLimitUsd), alertThresholdsPct: bud.alertThresholdsPct as number[] } : null, today) : null,
    };
  }

  async function refresh(ctx: RepoCtx, opts: { scheduled?: boolean } = {}) {
    if (!source) throw new HttpError(501, "finops_not_connected", "AWS isn't connected yet. Add the read-only role (AWS_ROLE_ARN) in Vercel, then refresh.");
    const snap = await current(ctx.ownerId);
    const wait = snap ? Date.parse(String(snap.takenAt)) + MIN_REFRESH_MS - now().getTime() : 0;
    if (wait > 0 && !opts.scheduled) {
      const mins = Math.ceil(wait / 60000);
      throw new HttpError(429, "refresh_too_soon", `Costs were refreshed recently. Try again in ${mins >= 60 ? `${Math.ceil(mins / 60)} h` : `${mins} min`} (each refresh is a paid Cost Explorer call).`);
    }
    const todayUtc = now().toISOString().slice(0, 10);
    let pulled;
    try {
      pulled = await source.pull(todayUtc);
    } catch (e) {
      const name = (e as Error).name;
      if (name === "AccessDeniedException" || name === "AccessDenied")
        throw new HttpError(502, "finops_access_denied", "AWS refused access. Check the role allows ce:GetCostAndUsage and ce:GetCostForecast, and that its trust policy names this Vercel project.");
      if (name === "DataUnavailableException")
        throw new HttpError(502, "finops_no_data", "Cost Explorer has no data yet. Open Cost Explorer once in the AWS console to turn it on; data appears within 24 hours.");
      throw e;
    }
    const fields = { takenAt: now().toISOString(), currency: pulled.currency, daily: pulled.daily, monthly: pulled.monthly, forecast: pulled.forecast, isSampleData: false, ...(pulled.accountId ? { accountId: pulled.accountId } : {}) };
    if (snap) await repo.saveServerFields(S, ctx, snap, fields, "finops:refresh");
    else await repo.create(S, ctx, fields, { id: SNAPSHOT_ID });
    return summary(ctx.ownerId);
  }

  /** Daily job: refreshes only when the owner turned on automatic refresh. */
  async function scheduledRefresh(ownerId: string, requestId: string) {
    if (!source) return { skipped: "not_connected" };
    const bud = await budget(ownerId);
    if (!bud?.autoRefreshDaily) return { skipped: "auto_refresh_off" };
    const s = await refresh({ ownerId, actor: "schedule", requestId }, { scheduled: true });
    return { refreshed: true, mtd: s.summary?.mtd ?? 0 };
  }

  return { summary, refresh, scheduledRefresh };
}
export type FinOps = ReturnType<typeof createFinOps>;
