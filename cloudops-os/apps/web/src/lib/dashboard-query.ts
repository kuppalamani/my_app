"use client";

import type { Dashboard } from "@cloudops/core";

export type DashboardPayload = { data: Dashboard; finops: { daily: Array<{ date: string; total: number }>; monthLabel: string; forecast: number | null } | null; layout: { order?: string[]; hidden?: string[] } | null; failed: string[] };

/** One query for the dashboard and the assistant, so opening both costs a single request. */
export const dashboardQuery = {
  queryKey: ["dashboard"] as const,
  queryFn: async () => {
    const r = await fetch("/api/dashboard", { cache: "no-store" });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error(body?.error?.message ?? `Could not load the dashboard (${r.status}).`);
    return body as DashboardPayload;
  },
  staleTime: 60_000,
};
