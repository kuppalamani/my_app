"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";
import { ProgressRing, StreakHeatmap, WeekBars } from "@/components/learning/Charts";
import { TrackDetail } from "./TrackDetail";

export const TRACK_STATUSES = ["not_started", "planned", "in_progress", "paused", "completed", "archived"] as const;
export const label = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const STATUS_ORDER: Record<string, number> = { in_progress: 0, planned: 1, not_started: 2, paused: 3, completed: 4, archived: 5 };

export function useTracks() {
  return useQuery({ queryKey: ["learning-tracks"], queryFn: () => api.list("learning-tracks", { limit: "200" }) });
}
export function useStats(trackId?: string) {
  return useQuery({ queryKey: ["learning-stats", trackId ?? "all"], queryFn: () => api.learning.stats(trackId) });
}

const trackSchema = z.object({
  name: z.string().trim().min(1, "Give the track a name.").max(200),
  category: z.string().trim().min(1, "Pick or type a category.").max(200),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.").or(z.literal("")),
  priority: z.enum(["low", "medium", "high", "critical"]),
  estimatedHours: z.coerce.number().min(0, "Hours can't be negative.").max(2000),
  sequenced: z.boolean(),
});
type TrackForm = z.infer<typeof trackSchema>;

function AddTrack({ open, onClose, categories }: { open: boolean; onClose: () => void; categories: string[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const router = useRouter();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<TrackForm>({
    resolver: zodResolver(trackSchema),
    defaultValues: { name: "", category: categories[0] ?? "DevOps", targetDate: "", priority: "medium", estimatedHours: 20, sequenced: true },
  });
  const close = () => { reset(); onClose(); };
  const onSubmit = async (v: TrackForm) => {
    try {
      const t = await api.create("learning-tracks", { ...v, targetDate: v.targetDate || undefined, status: "planned" });
      await qc.invalidateQueries({ queryKey: ["learning-tracks"] });
      toast({ kind: "ok", text: `Track “${t.name}” added. Add its first video or course.` });
      close();
      router.push(`/app/learning?track=${t.id}`);
    } catch (e) {
      toast({ kind: "error", text: (e as Error).message });
    }
  };
  return (
    <Dialog open={open} onClose={close} title="Add a learning track">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
        <div>
          <label htmlFor="lt-name" className="mb-1 block text-sm text-ink-muted">Track name</label>
          <input id="lt-name" className="field" placeholder="For example, AWS Networking" aria-invalid={!!errors.name} aria-describedby="lt-name-err" {...register("name")} />
          <p id="lt-name-err" className="mt-1 text-sm text-danger-ink">{errors.name?.message}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="lt-cat" className="mb-1 block text-sm text-ink-muted">Category</label>
            <input id="lt-cat" className="field" list="lt-cats" aria-invalid={!!errors.category} {...register("category")} />
            <datalist id="lt-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            <p className="mt-1 text-sm text-danger-ink">{errors.category?.message}</p>
          </div>
          <div>
            <label htmlFor="lt-date" className="mb-1 block text-sm text-ink-muted">Target date</label>
            <input id="lt-date" type="date" className="field" {...register("targetDate")} />
          </div>
          <div>
            <label htmlFor="lt-pri" className="mb-1 block text-sm text-ink-muted">Priority</label>
            <select id="lt-pri" className="field" {...register("priority")}>{["low", "medium", "high", "critical"].map((p) => <option key={p} value={p}>{label(p)}</option>)}</select>
          </div>
          <div>
            <label htmlFor="lt-hrs" className="mb-1 block text-sm text-ink-muted">Estimated hours</label>
            <input id="lt-hrs" type="number" min={0} className="field" aria-invalid={!!errors.estimatedHours} {...register("estimatedHours")} />
            <p className="mt-1 text-sm text-danger-ink">{errors.estimatedHours?.message}</p>
          </div>
        </div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-signal" {...register("sequenced")} />
          <span><span className="font-medium">Go in order</span><span className="block text-ink-muted">Each video or lesson unlocks when you finish the one before it.</span></span>
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-quiet" onClick={close}>Cancel</button>
          <button className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? "Adding…" : "Add track"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function TrackCard({ t }: { t: Rec }) {
  const pct = Number(t.progressPct ?? 0);
  const total = Number(t.totalResources ?? 0);
  const active = t.status === "in_progress";
  return (
    <Link href={`/app/learning?track=${t.id}`}
      className={`glass-card flex items-center gap-4 p-4 transition-colors hover:border-line-hover ${active ? "border-danger-line" : ""} ${t.archived ? "opacity-60" : ""}`}>
      <ProgressRing pct={pct} label={t.name} />
      <div className="min-w-0">
        <h3 className="truncate font-display text-base font-semibold">{t.name}</h3>
        <p className="text-sm text-ink-muted">{total ? `${t.completedResources ?? 0} of ${total} items · ${t.completedHours ?? 0} h` : "No items yet"}</p>
        <p className="text-xs text-ink-faint">{label(String(t.status))}{t.targetDate ? ` · target ${t.targetDate}` : ""}</p>
      </div>
    </Link>
  );
}

function Overview() {
  const tracks = useTracks();
  const stats = useStats();
  const [adding, setAdding] = useState(false);
  const [status, setStatus] = useState("active");
  const [category, setCategory] = useState("all");
  const [q, setQ] = useState("");

  const all = useMemo(() => tracks.data?.items ?? [], [tracks.data]);
  const categories = useMemo(() => [...new Set(all.map((t) => String(t.category)))].sort(), [all]);
  const shown = useMemo(() => all
    .filter((t) => (status === "all" ? true : status === "active" ? !["completed", "archived"].includes(String(t.status)) : t.status === status))
    .filter((t) => category === "all" || t.category === category)
    .filter((t) => !q || String(t.name).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || Number(b.progressPct ?? 0) - Number(a.progressPct ?? 0)), [all, status, category, q]);
  const inProgress = all.filter((t) => t.status === "in_progress").length;
  const weeklyTarget = 8 * 60;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">{tracks.data ? `${all.length} tracks · ${inProgress} in progress${stats.data ? ` · ${stats.data.streak}-day streak` : ""}` : "Loading…"}</p>
          <h1 className="text-4xl font-semibold">Learning</h1>
        </div>
        <button className="btn btn-primary" onClick={() => setAdding(true)}>Add track</button>
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <div className="glass-card flex flex-wrap items-center gap-3 p-3">
            <label className="sr-only" htmlFor="lf-q">Search tracks</label>
            <input id="lf-q" className="field w-full sm:w-auto sm:max-w-xs sm:flex-1" placeholder="Search tracks" value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="sr-only" htmlFor="lf-status">Status</label>
            <select id="lf-status" className="field flex-1 sm:w-auto sm:flex-none" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="active">Active</option><option value="all">All statuses</option>
              {TRACK_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </select>
            <label className="sr-only" htmlFor="lf-cat">Category</label>
            <select id="lf-cat" className="field flex-1 sm:w-auto sm:flex-none" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">All categories</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          {tracks.isError && <p role="alert" className="glass-card mt-4 p-4 text-danger-ink">Tracks could not load: {(tracks.error as Error).message} <button className="ml-2 underline" onClick={() => tracks.refetch()}>Retry</button></p>}
          {tracks.isLoading && <div className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-24" />)}</div>}
          {tracks.data && shown.length === 0 && (
            <div className="glass-card mt-4 p-8 text-center">
              <p className="text-ink-muted">{all.length === 0 ? "No tracks yet. Add one for what you're learning now, like Terraform." : "No tracks match these filters."}</p>
              {all.length === 0 && <button className="btn btn-primary mt-4" onClick={() => setAdding(true)}>Add track</button>}
            </div>
          )}
          <div className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">{shown.map((t) => <TrackCard key={t.id} t={t} />)}</div>
        </div>

        <aside className="grid content-start gap-4">
          <section className="glass-panel p-5">{stats.data ? <WeekBars stats={stats.data} targetMinutes={weeklyTarget} /> : <div className="skeleton h-40" />}</section>
          <section className="glass-panel p-5">{stats.data ? <StreakHeatmap stats={stats.data} /> : <div className="skeleton h-40" />}</section>
        </aside>
      </div>
      <AddTrack open={adding} onClose={() => setAdding(false)} categories={categories} />
    </div>
  );
}

export function Learning() {
  const params = useSearchParams();
  const trackId = params.get("track");
  return trackId ? <TrackDetail trackId={trackId} /> : <Overview />;
}
