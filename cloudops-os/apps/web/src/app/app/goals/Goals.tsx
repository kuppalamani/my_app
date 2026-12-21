"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ENTITIES, goalProgress, seedGoalTemplates } from "@cloudops/core";
import { api, ApiError, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";

const CATEGORIES = ["career", "learning", "certifications", "projects", "financial", "content", "social", "health", "personal"] as const;
const STATUSES = ["not_started", "in_progress", "blocked", "completed"] as const;
const HORIZONS = ["daily", "weekly", "monthly", "quarterly", "annual", "long_term"] as const;
const label = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const formSchema = z.object({
  title: z.string().trim().min(1, "Give the goal a title.").max(200),
  category: z.enum(CATEGORIES),
  horizon: z.enum(HORIZONS),
  priority: z.enum(["low", "medium", "high", "critical"]),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.").or(z.literal("")),
  successCriteria: z.string().max(2000).optional(),
  template: z.string().optional(),
});
type FormValues = z.infer<typeof formSchema>;

function useGoalMutations() {
  const qc = useQueryClient();
  const toast = useToast();
  const onError = (e: Error) => {
    toast({ kind: "error", text: e.message });
    if (e instanceof ApiError && e.status === 409) qc.invalidateQueries({ queryKey: ["goals"] });
  };
  const done = () => qc.invalidateQueries({ queryKey: ["goals"] });
  return {
    update: useMutation({ mutationFn: ({ rec, patch }: { rec: Rec; patch: Record<string, unknown> }) => api.update("goals", rec, patch), onSuccess: done, onError }),
    archive: useMutation({
      mutationFn: ({ id, archived }: { id: string; archived: boolean }) => api.archive("goals", id, archived),
      onSuccess: (_r, v) => { done(); if (v.archived) toast({ kind: "info", text: "Goal archived.", action: { label: "Undo", run: () => api.archive("goals", v.id, false).then(done) } }); },
      onError,
    }),
    remove: useMutation({ mutationFn: (id: string) => api.remove("goals", id), onSuccess: () => { done(); toast({ kind: "ok", text: "Goal deleted." }); }, onError }),
    visibility: useMutation({
      mutationFn: ({ id, visibility }: { id: string; visibility: string }) => api.setVisibility("goals", id, visibility),
      onSuccess: (r) => { done(); qc.invalidateQueries({ queryKey: ["preview"] }); toast({ kind: "ok", text: r.visibility === "private" ? "Removed from the portfolio." : "Published to the portfolio." }); },
      onError,
    }),
  };
}

function Milestones({ goal }: { goal: Rec }) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = ["milestones", goal.id];
  const q = useQuery({ queryKey: key, queryFn: () => api.list("milestones", { parentId: goal.id, limit: "100" }) });
  const [title, setTitle] = useState("");
  const items = [...(q.data?.items ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const add = useMutation({
    mutationFn: () => api.create("milestones", { goalId: goal.id, title: title.trim(), order: items.length }),
    onSuccess: () => { setTitle(""); qc.invalidateQueries({ queryKey: key }); },
    onError: (e: Error) => toast({ kind: "error", text: e.message }),
  });
  const toggle = useMutation({
    mutationFn: (m: Rec) => api.update("milestones", m, { status: m.status === "completed" ? "in_progress" : "completed" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    onError: (e: Error) => toast({ kind: "error", text: e.message }),
  });
  const pct = goalProgress(items.map((i) => ({ status: String(i.status) })));

  return (
    <div className="mt-4 border-t border-white/10 pt-4">
      <div className="flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Milestone progress">
          <div className="h-full rounded-full bg-signal transition-[width]" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-sm text-ink-muted">{pct}%</span>
      </div>
      {q.isLoading ? <div className="skeleton mt-3 h-4 w-1/2" /> : (
        <ol className="mt-3 grid gap-1">
          {items.map((m) => (
            <li key={m.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/5">
                <input type="checkbox" className="h-4 w-4 accent-[#f04a44]" checked={m.status === "completed"} onChange={() => toggle.mutate(m)} disabled={toggle.isPending} />
                <span className={m.status === "completed" ? "text-ink-faint line-through" : ""}>{m.title}</span>
              </label>
            </li>
          ))}
          {items.length === 0 && <li className="px-2 text-sm text-ink-muted">No milestones yet. Break the goal into 3–5 checkpoints.</li>}
        </ol>
      )}
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (title.trim()) add.mutate(); }}>
        <label htmlFor={`ms-${goal.id}`} className="sr-only">New milestone</label>
        <input id={`ms-${goal.id}`} className="field min-h-9 py-1.5 text-sm" placeholder="Add a milestone" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        <button className="btn btn-quiet min-h-9 text-sm" disabled={!title.trim() || add.isPending}>Add</button>
      </form>
    </div>
  );
}

function GoalCard({ goal, expanded, onToggle, onPublish, onDelete }: { goal: Rec; expanded: boolean; onToggle: () => void; onPublish: () => void; onDelete: () => void }) {
  const m = useGoalMutations();
  const overdue = goal.targetDate && goal.targetDate < new Date().toISOString().slice(0, 10) && goal.status !== "completed";
  return (
    <article id={`goal-${goal.id}`} className={`glass-card p-4 ${goal.archived ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button className="min-w-0 flex-1 text-left" onClick={onToggle} aria-expanded={expanded}>
          <h3 className="font-medium">{goal.title}</h3>
          <p className="mt-1 text-sm text-ink-muted">
            {label(goal.category)} · {label(goal.horizon)}{goal.targetDate && <> · <span className={overdue ? "text-warn" : ""}>{overdue ? "Overdue since " : "Due "}{goal.targetDate}</span></>}
            {goal.visibility !== "private" && <> · <span className="text-signal">Public</span></>}
          </p>
        </button>
        <label className="sr-only" htmlFor={`st-${goal.id}`}>Status</label>
        <select id={`st-${goal.id}`} className="field min-h-9 w-auto py-1 text-sm" value={goal.status} disabled={m.update.isPending || goal.archived}
          onChange={(e) => m.update.mutate({ rec: goal, patch: { status: e.target.value } })}>
          {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </div>
      {expanded && (
        <>
          {goal.successCriteria && <p className="mt-3 text-sm text-ink-muted"><span className="text-ink-faint">Done when: </span>{goal.successCriteria}</p>}
          <Milestones goal={goal} />
          <div className="mt-4 flex flex-wrap gap-2">
            {goal.visibility === "private"
              ? <button className="btn btn-quiet min-h-9 text-sm" onClick={onPublish}>Publish to portfolio</button>
              : <button className="btn btn-quiet min-h-9 text-sm" onClick={() => m.visibility.mutate({ id: goal.id, visibility: "private" })}>Make private</button>}
            <button className="btn btn-quiet min-h-9 text-sm" onClick={() => m.archive.mutate({ id: goal.id, archived: !goal.archived })}>{goal.archived ? "Restore" : "Archive"}</button>
            <button className="btn btn-danger min-h-9 text-sm" onClick={onDelete}>Delete</button>
          </div>
        </>
      )}
    </article>
  );
}

export function Goals() {
  const qc = useQueryClient();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const [view, setView] = useState<"list" | "board">("list");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(params.get("focus"));
  const [creating, setCreating] = useState(params.get("new") === "1");
  const [publishing, setPublishing] = useState<Rec | null>(null);
  const [deleting, setDeleting] = useState<Rec | null>(null);
  const m = useGoalMutations();

  const q = useQuery({ queryKey: ["goals", { showArchived }], queryFn: () => api.list("goals", { limit: "200", includeArchived: String(showArchived) }) });
  const goals = useMemo(() => (q.data?.items ?? []).filter((g) =>
    (status === "all" || g.status === status) && (category === "all" || g.category === category) &&
    (!search || g.title.toLowerCase().includes(search.toLowerCase()))), [q.data, status, category, search]);

  useEffect(() => {
    const f = params.get("focus");
    if (f) setTimeout(() => document.getElementById(`goal-${f}`)?.scrollIntoView({ block: "center" }), 300);
  }, [params, q.data]);

  const { register, handleSubmit, reset, setValue, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { category: "learning", horizon: "quarterly", priority: "medium", targetDate: "", template: "" },
  });

  const closeCreate = () => { setCreating(false); reset(); if (params.get("new")) router.replace("/app/goals"); };
  const onCreate = async (v: FormValues) => {
    try {
      const tpl = seedGoalTemplates.find((t) => t.key === v.template);
      const goal = await api.create("goals", {
        title: v.title, category: v.category, horizon: v.horizon, priority: v.priority,
        targetDate: v.targetDate || undefined, successCriteria: v.successCriteria || undefined, templateKey: tpl?.key,
      });
      if (tpl) await Promise.all(tpl.milestones.map((title, order) => api.create("milestones", { goalId: goal.id, title, order })));
      qc.invalidateQueries({ queryKey: ["goals"] });
      toast({ kind: "ok", text: `Goal “${goal.title}” created.` });
      setExpanded(goal.id);
      closeCreate();
    } catch (e) {
      toast({ kind: "error", text: (e as Error).message });
    }
  };

  const card = (g: Rec) => (
    <GoalCard key={g.id} goal={g} expanded={expanded === g.id} onToggle={() => setExpanded((x) => (x === g.id ? null : g.id))}
      onPublish={() => setPublishing(g)} onDelete={() => setDeleting(g)} />
  );

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Goals</h1>
          <p className="text-ink-muted">{q.data ? `${goals.length} of ${q.data.items.length} shown` : "Loading…"}</p>
        </div>
        <div className="flex gap-2">
          <div role="group" aria-label="View" className="flex rounded-[10px] border border-white/15 p-0.5">
            {(["list", "board"] as const).map((v) => (
              <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={`rounded-lg px-3 py-1.5 text-sm ${view === v ? "bg-white/10 text-ink" : "text-ink-muted"}`}>{label(v)}</button>
            ))}
          </div>
          <button className="btn btn-primary" onClick={() => setCreating(true)}>Add a goal</button>
        </div>
      </div>

      <div className="glass-card mt-6 flex flex-wrap items-center gap-3 p-3">
        <label className="sr-only" htmlFor="g-search">Search goals</label>
        <input id="g-search" className="field max-w-xs" placeholder="Search goals" value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="sr-only" htmlFor="g-status">Status</label>
        <select id="g-status" className="field w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
        <label className="sr-only" htmlFor="g-cat">Category</label>
        <select id="g-cat" className="field w-auto" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">All categories</option>{CATEGORIES.map((c) => <option key={c} value={c}>{label(c)}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-ink-muted"><input type="checkbox" className="accent-[#f04a44]" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />Show archived</label>
      </div>

      {q.isError && <p role="alert" className="glass-card mt-4 p-4 text-[#ff9aa0]">Goals could not load: {(q.error as Error).message} <button className="ml-2 text-signal underline" onClick={() => q.refetch()}>Retry</button></p>}
      {q.isLoading && <div className="mt-6 grid gap-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-16" />)}</div>}
      {q.data && goals.length === 0 && (
        <div className="glass-card mt-6 p-8 text-center">
          <p className="text-ink-muted">{q.data.items.length === 0 ? "No goals yet. Start from a template like “Complete Terraform”." : "No goals match these filters."}</p>
          <button className="btn btn-primary mt-4" onClick={() => setCreating(true)}>Add a goal</button>
        </div>
      )}

      {view === "list" ? <div className="mt-6 grid gap-3">{goals.map(card)}</div> : (
        <div className="mt-6 grid gap-4 lg:grid-cols-4">
          {STATUSES.map((s) => (
            <section key={s} aria-label={label(s)} className="glass-panel p-3">
              <h2 className="px-1 pb-3 font-display font-semibold">{label(s)} <span className="text-sm font-normal text-ink-faint">{goals.filter((g) => g.status === s).length}</span></h2>
              <div className="grid gap-2">{goals.filter((g) => g.status === s).map(card)}</div>
            </section>
          ))}
        </div>
      )}

      <Dialog open={creating} onClose={closeCreate} title="Add a goal">
        <form onSubmit={handleSubmit(onCreate)} noValidate className="grid gap-4">
          <div>
            <label htmlFor="tpl" className="mb-1 block text-sm text-ink-muted">Start from a template (optional)</label>
            <select id="tpl" className="field" {...register("template", { onChange: (e) => {
              const t = seedGoalTemplates.find((x) => x.key === e.target.value);
              if (t) { setValue("title", t.title); setValue("category", t.category as FormValues["category"]); }
            } })}>
              <option value="">Blank goal</option>
              {seedGoalTemplates.map((t) => <option key={t.key} value={t.key}>{t.title} ({t.milestones.length} milestones)</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="title" className="mb-1 block text-sm text-ink-muted">Title</label>
            <input id="title" className="field" aria-invalid={!!errors.title} aria-describedby="title-err" {...register("title")} />
            <p id="title-err" className="mt-1 text-sm text-[#ff9aa0]">{errors.title?.message}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="cat" className="mb-1 block text-sm text-ink-muted">Category</label>
              <select id="cat" className="field" {...register("category")}>{CATEGORIES.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select></div>
            <div><label htmlFor="hz" className="mb-1 block text-sm text-ink-muted">Horizon</label>
              <select id="hz" className="field" {...register("horizon")}>{HORIZONS.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select></div>
            <div><label htmlFor="pr" className="mb-1 block text-sm text-ink-muted">Priority</label>
              <select id="pr" className="field" {...register("priority")}>{["low", "medium", "high", "critical"].map((c) => <option key={c} value={c}>{label(c)}</option>)}</select></div>
            <div><label htmlFor="td" className="mb-1 block text-sm text-ink-muted">Target date</label>
              <input id="td" type="date" className="field" aria-invalid={!!errors.targetDate} {...register("targetDate")} />
              <p className="mt-1 text-sm text-[#ff9aa0]">{errors.targetDate?.message}</p></div>
          </div>
          <div>
            <label htmlFor="sc" className="mb-1 block text-sm text-ink-muted">Success criteria</label>
            <textarea id="sc" rows={2} className="field" placeholder="How will you know it’s done?" {...register("successCriteria")} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-quiet" onClick={closeCreate}>Cancel</button>
            <button className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? "Creating…" : "Create goal"}</button>
          </div>
        </form>
      </Dialog>

      <Dialog open={!!publishing} onClose={() => setPublishing(null)} title="Publish this goal to your portfolio?">
        <p className="text-ink-muted">Recruiters will see only these fields: <span className="text-ink">{ENTITIES.Goal.publicFields.join(", ")}</span>. Notes, milestones, evidence and success criteria stay private.</p>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-quiet" onClick={() => setPublishing(null)}>Keep private</button>
          <button className="btn btn-primary" onClick={() => { m.visibility.mutate({ id: publishing!.id, visibility: "public" }); setPublishing(null); }}>Publish</button>
        </div>
      </Dialog>

      <Dialog open={!!deleting} onClose={() => setDeleting(null)} title={`Delete “${deleting?.title ?? ""}”?`}>
        <p className="text-ink-muted">The goal is removed from every view and from the public portfolio. To hide it without deleting, archive it instead.</p>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-quiet" onClick={() => setDeleting(null)}>Cancel</button>
          <button className="btn btn-danger" onClick={() => { m.remove.mutate(deleting!.id); setDeleting(null); }}>Delete goal</button>
        </div>
      </Dialog>
    </div>
  );
}
