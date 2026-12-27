"use client";

import type { CostSummary } from "@cloudops/core";

export interface FinOpsSummary {
  connected: boolean;
  hasData: boolean;
  nextRefreshAt: string | null;
  budget: { id: string; version: number; monthlyLimitUsd: number; alertThresholdsPct: number[]; autoRefreshDaily: boolean } | null;
  summary: CostSummary | null;
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: Array<{ field: string; message: string }>) { super(message); }
}

export interface Rec { id: string; version: number; createdAt: string; updatedAt: string; archived?: boolean; visibility?: string; [k: string]: any }
export interface Page<T = Rec> { items: T[]; nextCursor: string | null }

async function call<T>(path: string, init: RequestInit & { version?: number } = {}): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (init.version !== undefined) headers["if-match"] = String(init.version);
  const res = await fetch(`/api/v1/${path}`, { ...init, headers, credentials: "same-origin" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) window.location.assign(`/auth/login?next=${encodeURIComponent(location.pathname)}`);
    throw new ApiError(res.status, body?.error?.code ?? "error", body?.error?.message ?? `Request failed (${res.status}).`, body?.error?.details);
  }
  return body as T;
}

export const api = {
  list: (entity: string, q: Record<string, string> = {}) => call<Page>(`${entity}?${new URLSearchParams(q)}`),
  /** Follows cursors up to a cap, for screens that need a whole collection (roster, work log). */
  listAll: async (entity: string, q: Record<string, string> = {}, cap = 2000) => {
    const items: Rec[] = [];
    let cursor: string | null = null;
    do {
      const page: Page = await call<Page>(`${entity}?${new URLSearchParams({ ...q, limit: "200", ...(cursor ? { cursor } : {}) })}`);
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor && items.length < cap);
    return items;
  },
  get: (entity: string, id: string) => call<Rec>(`${entity}/${id}`),
  create: (entity: string, data: unknown) => call<Rec>(entity, { method: "POST", body: JSON.stringify(data) }),
  update: (entity: string, rec: Pick<Rec, "id" | "version">, patch: unknown) =>
    call<Rec>(`${entity}/${rec.id}`, { method: "PATCH", body: JSON.stringify(patch), version: rec.version }),
  remove: (entity: string, id: string) => call<{ deleted: true }>(`${entity}/${id}`, { method: "DELETE" }),
  archive: (entity: string, id: string, archived: boolean) => call<Rec>(`${entity}/${id}/${archived ? "archive" : "unarchive"}`, { method: "POST" }),
  setVisibility: (entity: string, id: string, visibility: string) =>
    call<Rec>(`${entity}/${id}/visibility`, { method: "POST", body: JSON.stringify({ visibility, confirm: visibility !== "private" }) }),
  preview: () => call<{ items: Array<{ id: string; entity: string; [k: string]: unknown }> }>("preview/portfolio"),
  notifications: {
    status: () => call<{ connected: boolean; number: string | null; optedIn: boolean; paused: boolean; hasSettings: boolean }>("notifications/status"),
    upcoming: (hours = 48) => call<{ items: Array<{ key: string; type: string; fireAt: string; text: string }> }>(`notifications/upcoming?hours=${hours}`),
    test: () => call<{ result: string; text: string; status: string; failureReason: string | null }>("notifications/test", { method: "POST" }),
  },
  finops: {
    summary: () => call<FinOpsSummary>("finops/summary"),
    refresh: () => call<FinOpsSummary>("finops/refresh", { method: "POST" }),
  },
  interviews: {
    review: (id: string, grade: "again" | "hard" | "good" | "easy") => call<Rec>(`interview-questions/${id}/review`, { method: "POST", body: JSON.stringify({ grade }) }),
  },
  roster: {
    importCsv: (csv: string, apply: boolean) => call<RosterImport>("roster/import", { method: "POST", body: JSON.stringify({ csv, apply }) }),
  },
  learning: {
    complete: (id: string) => call<{ resource: Rec; track: Rec; unlocked: Rec | null; alreadyCompleted: boolean }>(`learning-resources/${id}/complete`, { method: "POST" }),
    progress: (id: string, body: { completedItems?: number; watchedMinutes?: number; minutes?: number; currentItem?: string }) =>
      call<{ resource: Rec; track: Rec; unlocked: Rec | null }>(`learning-resources/${id}/progress`, { method: "POST", body: JSON.stringify(body) }),
    importPlaylist: (trackId: string, url: string, max?: number) =>
      call<{ imported: number; skipped: number; source: string | null; track: Rec }>(`learning-tracks/${trackId}/import-playlist`, { method: "POST", body: JSON.stringify(max ? { url, max } : { url }) }),
    /** Uploads a file (up to 4 MB) to private storage and adds it to the track. */
    async upload(trackId: string, file: File, title: string, opts: { order: number; locked: boolean }) {
      const form = new FormData();
      form.set("file", file); form.set("trackId", trackId); form.set("title", title);
      form.set("order", String(opts.order)); form.set("locked", opts.locked ? "1" : "0");
      const res = await fetch("/api/files/upload", { method: "POST", body: form, credentials: "same-origin" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(res.status, body?.error?.code ?? "upload_failed", body?.error?.message ?? "The upload failed. Try again.");
      return body as { resource: Rec };
    },
    /** Reports what the embedded player actually played; the server decides completion. */
    playback: (id: string, body: { ranges: Array<[number, number]>; position?: number; duration?: number; seconds: number; threshold?: number }) =>
      call<{ resource: Rec; track: Rec | null; completedNow: boolean }>(`learning-resources/${id}/playback`, { method: "POST", body: JSON.stringify(body) }),
    reopen: (id: string) => call<{ resource: Rec; track: Rec }>(`learning-resources/${id}/reopen`, { method: "POST" }),
    stats: (trackId?: string) => call<LearningStats>(`learning/stats${trackId ? `?trackId=${encodeURIComponent(trackId)}` : ""}`),
  },
};

export interface LearningStats {
  today: string;
  week: Array<{ date: string; label: string; minutes: number; future: boolean }>;
  weekMinutes: number;
  streak: number;
  heatmap: Array<{ date: string; minutes: number; level: number }>;
}

export interface RosterImport {
  applied: boolean;
  rows: Array<{ line: number; date: string; status: string; shift?: string; startTime?: string; endTime?: string; action: "create" | "update" | "unchanged" }>;
  errors: Array<{ line: number; message: string }>;
  summary: { create: number; update: number; unchanged: number };
}
