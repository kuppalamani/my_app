"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { projectReadiness, slugify } from "@cloudops/core";
import { api } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";
import { ProjectEditor } from "./ProjectEditor";
import { STATUS_LABEL, errText, useProjects } from "./shared";


function NewProject({ open, onClose, taken }: { open: boolean; onClose: () => void; taken: Set<string> }) {
  const qc = useQueryClient();
  const toast = useToast();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const close = () => { setTitle(""); setErr(null); onClose(); };
  let slug = slugify(title);
  for (let i = 2; taken.has(slug); i++) slug = `${slugify(title)}-${i}`;

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setErr("Give the project a name.");
    setBusy(true); setErr(null);
    try {
      const p = await api.create("projects", { title: title.trim(), slug, tagline: "", status: "in_progress", order: taken.size });
      await qc.invalidateQueries({ queryKey: ["projects"] });
      toast({ kind: "ok", text: "Project created. It stays private until you publish it." });
      close();
      router.push(`/app/projects?id=${p.id}`);
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={close} title="New project">
      <form onSubmit={create} noValidate className="grid gap-3">
        <div>
          <label htmlFor="np-title" className="mb-1 block text-sm text-ink-muted">Project name</label>
          <input id="np-title" className="field" placeholder="For example, Daily error summary automation" value={title} onChange={(e) => setTitle(e.target.value)} />
          {title.trim() && <p className="mt-1 text-xs text-ink-faint">Its page will be at /projects/{slug}. You can change this before publishing.</p>}
        </div>
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-quiet" onClick={close}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Creating…" : "Create and edit"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function ProjectList() {
  const qc = useQueryClient();
  const toast = useToast();
  const projects = useProjects();
  const milestones = useQuery({ queryKey: ["project-milestones"], queryFn: () => api.listAll("project-milestones") });
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [moving, setMoving] = useState(false);

  const all = useMemo(() => [...(projects.data ?? [])].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0) || String(a.title).localeCompare(String(b.title))), [projects.data]);
  const list = all.filter((p) => showArchived || !p.archived);
  const published = all.filter((p) => p.visibility === "public" && !p.archived).length;
  const ms = (id: string) => (milestones.data ?? []).filter((m) => m.projectId === id);

  // Order is what the portfolio uses. Swap with the neighbour, renumbering everything so ties can't stick.
  const move = async (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= list.length || moving) return;
    setMoving(true);
    const next = [...list];
    [next[idx], next[j]] = [next[j]!, next[idx]!];
    try {
      for (const [i, p] of next.entries()) if (Number(p.order ?? -1) !== i) await api.update("projects", p, { order: i });
      await qc.invalidateQueries({ queryKey: ["projects"] });
    } catch (x) { toast({ kind: "error", text: errText(x) }); await qc.invalidateQueries({ queryKey: ["projects"] }); }
    finally { setMoving(false); }
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">{projects.data ? `${all.filter((p) => !p.archived).length} projects · ${published} on your portfolio` : "Loading…"}</p>
          <h1 className="text-2xl font-semibold">Projects</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-ink-muted"><input type="checkbox" className="h-4 w-4 accent-signal" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />Show archived</label>
          <button className="btn btn-primary" onClick={() => setCreating(true)}>New project</button>
        </div>
      </div>
      <p className="mt-2 max-w-[65ch] text-ink-muted">Published projects appear on your portfolio in this order, each with its own case study page.</p>

      {projects.isError && <p role="alert" className="glass-card mt-4 p-4 text-danger-ink">Projects could not load: {errText(projects.error)} <button className="ml-2 underline" onClick={() => projects.refetch()}>Retry</button></p>}
      {projects.isLoading && <div className="mt-6 grid gap-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-32" />)}</div>}
      {projects.data && list.length === 0 && (
        <div className="glass-card mt-6 p-8 text-center">
          <p className="text-ink-muted">No projects yet. Start with a tool you built for your team.</p>
          <button className="btn btn-primary mt-4" onClick={() => setCreating(true)}>New project</button>
        </div>
      )}

      <ol className="mt-6 grid gap-3">{list.map((p, i) => {
        const r = projectReadiness(p as { tagline?: string; caseStudy?: Record<string, unknown> });
        const m = ms(p.id);
        const done = m.filter((x) => x.status === "done").length;
        return (
          <li key={p.id} className={`glass-card grid gap-4 p-5 sm:grid-cols-[minmax(0,1fr)_auto] ${p.archived ? "opacity-60" : ""}`}>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full border border-line-strong px-2 py-0.5 text-ink-muted">{STATUS_LABEL[p.status] ?? p.status}</span>
                {p.visibility === "public"
                  ? <span className="rounded-full border border-danger-line px-2 py-0.5 text-signal">On portfolio</span>
                  : <span className="rounded-full border border-line-strong px-2 py-0.5 text-ink-muted">Private</span>}
                {p.archived && <span className="text-ink-faint">Archived</span>}
              </div>
              <Link href={`/app/projects?id=${p.id}`} className="mt-2 block font-display text-xl font-semibold hover:text-signal">{p.title}</Link>
              <p className="mt-1 text-sm text-ink-muted">{p.tagline || <span className="text-warn">No tagline yet</span>}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                <span className="flex items-center gap-2">
                  <span className="h-1.5 w-24 overflow-hidden rounded-full bg-indigo"><span className="block h-full rounded-full bg-signal" style={{ width: `${(r.filled / r.total) * 100}%` }} /></span>
                  <span className="text-ink-muted">Case study {r.filled} of {r.total}</span>
                </span>
                {m.length > 0 && <span className="text-ink-muted">Milestones {done} of {m.length}</span>}
                {!r.ready && <span className="text-warn">Needs {r.missing.length} more to publish</span>}
              </div>
            </div>
            <div className="flex items-center gap-2 sm:flex-col sm:items-end">
              <div className="flex gap-1">
                <button className="btn btn-quiet px-3" disabled={i === 0 || moving} onClick={() => move(i, -1)} aria-label={`Move ${p.title} up`}>↑</button>
                <button className="btn btn-quiet px-3" disabled={i === list.length - 1 || moving} onClick={() => move(i, 1)} aria-label={`Move ${p.title} down`}>↓</button>
              </div>
              <Link href={`/app/projects?id=${p.id}`} className="btn btn-quiet">Edit</Link>
              {p.visibility === "public" && !p.archived && <a href={`/projects/${p.slug}`} target="_blank" rel="noopener" className="text-sm text-ink-muted underline">View public page</a>}
            </div>
          </li>
        );
      })}</ol>
      <NewProject open={creating} onClose={() => setCreating(false)} taken={new Set(all.map((p) => String(p.slug)))} />
    </div>
  );
}

export function Projects() {
  const id = useSearchParams().get("id");
  return id ? <ProjectEditor id={id} /> : <ProjectList />;
}
