"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { STAGES, STAGE_LABEL, characterRightsIssue, stageIndex, type Stage } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";
import { errText } from "./Channel";
import { useCharacters } from "./Characters";

const STATUS = [["todo", "To do"], ["doing", "In progress"], ["blocked", "Blocked"], ["done", "Done"]] as const;
const fmt = (iso?: string) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : "");

function NewProject({ open, onClose, channelId, onCreated }: { open: boolean; onClose: () => void; channelId: string; onCreated: (id: string) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const chars = useCharacters(channelId);
  const [title, setTitle] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [due, setDue] = useState("");
  const [kids, setKids] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setErr("Give the video a working title.");
    try {
      const p = await api.create("content-projects", { channelId, title: title.trim(), characterIds: picked, madeForKids: kids, ...(due ? { dueDate: due } : {}) });
      await qc.invalidateQueries({ queryKey: ["content-projects", channelId] });
      toast({ kind: "ok", text: "Video project created with all 19 stages." });
      setTitle(""); setPicked([]); setDue(""); onCreated(p.id); onClose();
    } catch (x) { setErr(errText(x)); }
  };
  return (
    <Dialog open={open} onClose={onClose} title="New video">
      <form onSubmit={create} noValidate className="grid gap-3">
        <div><label htmlFor="np-t" className="mb-1 block text-sm text-ink-muted">Working title</label><input id="np-t" className="field" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <fieldset><legend className="mb-1 text-sm text-ink-muted">Characters</legend>
          {(chars.data ?? []).length ? <div className="flex flex-wrap gap-2">{(chars.data ?? []).map((c) => (
            <label key={c.id} className="flex items-center gap-2 rounded-full border border-line-strong px-3 py-1.5 text-sm"><input type="checkbox" className="accent-signal" checked={picked.includes(c.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))} />{c.name}</label>
          ))}</div> : <p className="text-sm text-ink-faint">Add characters in the Characters tab first, or leave this empty.</p>}
        </fieldset>
        <div><label htmlFor="np-d" className="mb-1 block text-sm text-ink-muted">Due date</label><input id="np-d" type="date" className="field" value={due} onChange={(e) => setDue(e.target.value)} /></div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-signal" checked={kids} onChange={(e) => setKids(e.target.checked)} />Made for kids (adds the kids-content compliance review before approval)</label>
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary">Create video</button></div>
      </form>
    </Dialog>
  );
}

function StepCard({ step, onSaved }: { step: Rec; onSaved: () => void }) {
  const toast = useToast();
  const [checklist, setChecklist] = useState<Array<{ label: string; done: boolean }>>(step.checklist ?? []);
  const [notes, setNotes] = useState(step.notes ?? "");
  const [owner, setOwner] = useState(step.owner ?? "owner");
  const [due, setDue] = useState(step.dueDate ?? "");
  const [newItem, setNewItem] = useState("");
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setChecklist(step.checklist ?? []); setNotes(step.notes ?? ""); setOwner(step.owner ?? "owner"); setDue(step.dueDate ?? ""); setErr(null); }, [step]);
  const save = async (extra: Record<string, unknown> = {}) => {
    try {
      await api.update("pipeline-steps", step, { checklist, owner: owner.trim() || "owner", ...(notes.trim() ? { notes: notes.trim() } : {}), ...(due ? { dueDate: due } : {}), ...extra });
      setErr(null); onSaved();
      if (extra.status === "done") toast({ kind: "ok", text: `${STAGE_LABEL[step.stage as Stage]} done.` });
    } catch (x) { setErr(errText(x)); }
  };
  const compliance = step.stage === "compliance_review";
  return (
    <section className={`glass-panel p-5 ${compliance ? "border-danger-line" : ""}`} aria-labelledby={`st-${step.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 id={`st-${step.id}`} className="font-display text-xl font-semibold">{STAGE_LABEL[step.stage as Stage]}</h3>
          {compliance && <p className="mt-1 text-sm text-ink-muted">Every item must be ticked before this video can be approved, scheduled or published.</p>}</div>
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor={`ss-${step.id}`}>Status</label>
          <select id={`ss-${step.id}`} className="field w-auto" value={step.status} onChange={(e) => save({ status: e.target.value })}>{STATUS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <label className="sr-only" htmlFor={`sa-${step.id}`}>Approval</label>
          <select id={`sa-${step.id}`} className="field w-auto" value={step.approval} onChange={(e) => save({ approval: e.target.value })}><option value="pending">Awaiting approval</option><option value="approved">Approved</option><option value="changes_requested">Changes requested</option></select>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div><label htmlFor={`so-${step.id}`} className="mb-1 block text-sm text-ink-muted">Owner</label><input id={`so-${step.id}`} className="field" value={owner} onChange={(e) => setOwner(e.target.value)} onBlur={() => save()} /></div>
        <div><label htmlFor={`sd-${step.id}`} className="mb-1 block text-sm text-ink-muted">Due</label><input id={`sd-${step.id}`} type="date" className="field" value={due} onChange={(e) => setDue(e.target.value)} onBlur={() => save()} /></div>
      </div>
      <div className="mt-4">
        <p className="text-sm text-ink-muted">Checklist {checklist.length ? `· ${checklist.filter((c) => c.done).length} of ${checklist.length}` : ""}</p>
        <ul className="mt-2 grid gap-1.5">{checklist.map((c, i) => (
          <li key={i}><label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-signal" checked={c.done} onChange={(e) => { const next = checklist.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)); setChecklist(next); void api.update("pipeline-steps", step, { checklist: next }).then(onSaved).catch((x) => setErr(errText(x))); }} /><span className={c.done ? "text-ink-faint line-through" : ""}>{c.label}</span></label></li>
        ))}</ul>
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!newItem.trim()) return; const next = [...checklist, { label: newItem.trim(), done: false }]; setChecklist(next); setNewItem(""); void api.update("pipeline-steps", step, { checklist: next }).then(onSaved).catch((x) => setErr(errText(x))); }}>
          <label className="sr-only" htmlFor={`sn-${step.id}`}>New checklist item</label><input id={`sn-${step.id}`} className="field" placeholder="Add a checklist item" value={newItem} onChange={(e) => setNewItem(e.target.value)} /><button className="btn btn-quiet">Add</button>
        </form>
      </div>
      <div className="mt-4"><label htmlFor={`sno-${step.id}`} className="mb-1 block text-sm text-ink-muted">Notes</label><textarea id={`sno-${step.id}`} rows={3} className="field" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => save()} /></div>
      {err && <p role="alert" className="mt-3 text-sm text-danger-ink">{err}</p>}
      {step.status !== "done" && <button className="btn btn-accent mt-4" onClick={() => save({ status: "done" })}>Mark {STAGE_LABEL[step.stage as Stage].toLowerCase()} done</button>}
    </section>
  );
}

function ProjectView({ project, onBack }: { project: Rec; onBack: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const steps = useQuery({ queryKey: ["pipeline-steps", project.id], queryFn: () => api.listAll("pipeline-steps", { parentId: project.id }) });
  const chars = useCharacters(project.channelId);
  const [viewing, setViewing] = useState<string>(project.stage);
  const [blocked, setBlocked] = useState<string | null>(null);
  useEffect(() => setViewing(project.stage), [project.stage]);
  const byStage = new Map((steps.data ?? []).map((s) => [s.stage, s]));
  const cur = stageIndex(project.stage);
  const next = STAGES[cur + 1]?.[0];
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["pipeline-steps", project.id] }), qc.invalidateQueries({ queryKey: ["content-projects", project.channelId] })]);
  const move = async (stage: string) => {
    try { await api.update("content-projects", project, { stage }); setBlocked(null); await refresh(); toast({ kind: "ok", text: `Moved to ${STAGE_LABEL[stage as Stage]}.` }); }
    catch (x) { setBlocked(errText(x)); }
  };
  const used = (chars.data ?? []).filter((c) => (project.characterIds ?? []).includes(c.id));
  const step = byStage.get(viewing);

  return (
    <div>
      <button className="text-sm text-ink-muted hover:text-ink" onClick={onBack}>← All videos</button>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">Stage {cur + 1} of {STAGES.length} · {STAGE_LABEL[project.stage as Stage]}{project.dueDate ? ` · due ${fmt(project.dueDate)}` : ""}{project.madeForKids ? " · made for kids" : ""}</p>
          <h2 className="font-display text-3xl font-semibold">{project.title}</h2>
          {used.length > 0 && <p className="mt-1 text-sm text-ink-muted">With {used.map((c) => `${c.name}${characterRightsIssue(c as never) ? " (rights not clear)" : ""}`).join(", ")}</p>}
        </div>
        {next && <button className="btn btn-primary" onClick={() => move(next)}>Move to {STAGE_LABEL[next as Stage]}</button>}
      </div>
      {blocked && <p role="alert" className="glass-card mt-3 border-danger-line p-4 text-sm text-danger-ink">{blocked}</p>}
      <ol className="mt-5 flex gap-1.5 overflow-x-auto pb-2" aria-label="Stages">{STAGES.map(([k, l], i) => {
        const s = byStage.get(k);
        const state = s?.status === "done" ? "done" : k === project.stage ? "current" : i < cur ? "past" : "todo";
        return (
          <li key={k} className="shrink-0">
            <button onClick={() => setViewing(k)} aria-current={k === project.stage ? "step" : undefined} title={l}
              className={`flex h-10 min-w-10 items-center justify-center rounded-lg border px-2 text-xs ${viewing === k ? "border-ink" : "border-transparent"} ${state === "done" ? "bg-[var(--mastery-1)] text-white" : state === "current" ? "bg-accent-fill font-semibold text-white" : "bg-sunken text-ink-muted"} ${k === "compliance_review" ? "outline outline-1 outline-danger-line" : ""}`}>
              {i + 1}<span className="ml-1.5 hidden xl:inline">{l.split(" ")[0]}</span>
            </button>
          </li>
        );
      })}</ol>
      <div className="mt-4">{steps.isLoading ? <div className="skeleton h-60" /> : step ? <StepCard step={step} onSaved={refresh} /> : <p className="text-ink-muted">This stage has no record yet.</p>}</div>
    </div>
  );
}

export function Production({ channelId }: { channelId: string }) {
  const q = useQuery({ queryKey: ["content-projects", channelId], queryFn: () => api.listAll("content-projects", { parentId: channelId }) });
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const list = [...(q.data ?? [])].sort((a, b) => stageIndex(b.stage) - stageIndex(a.stage));
  const open = list.find((p) => p.id === openId);
  if (open) return <ProjectView project={open} onBack={() => setOpenId(null)} />;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[65ch] text-ink-muted">Every video moves through 19 stages, each with an owner, due date, checklist, notes and approval.</p>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>New video</button>
      </div>
      {q.isLoading && <div className="skeleton mt-4 h-40" />}
      {q.data && !list.length && <p className="glass-card mt-4 p-8 text-center text-ink-muted">No videos yet. Start one from your first story idea.</p>}
      <ul className="mt-4 grid gap-3">{list.map((p) => {
        const i = stageIndex(p.stage);
        return (
          <li key={p.id}><button className="glass-card grid w-full gap-3 p-5 text-left transition-colors hover:border-line-hover sm:grid-cols-[minmax(0,1fr)_260px] sm:items-center" onClick={() => setOpenId(p.id)}>
            <span><span className="block font-display text-lg font-semibold">{p.title}</span><span className="text-sm text-ink-muted">{STAGE_LABEL[p.stage as Stage]}{p.dueDate ? ` · due ${fmt(p.dueDate)}` : ""}</span></span>
            <span><span className="flex h-2 gap-0.5">{STAGES.map(([k], j) => <i key={k} className={`flex-1 rounded-sm ${j < i ? "bg-[var(--mastery-1)]" : j === i ? "bg-signal" : "bg-line"}`} />)}</span><span className="mt-1 block text-right text-xs text-ink-faint">Stage {i + 1} of {STAGES.length}</span></span>
          </button></li>
        );
      })}</ul>
      <NewProject open={creating} onClose={() => setCreating(false)} channelId={channelId} onCreated={setOpenId} />
    </div>
  );
}
