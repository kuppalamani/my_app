"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { dayInTz } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";

/* Labels avoid "monitoring": the stored values stay as they are, the wording says what the work is. */
const WORK_CATS: Record<string, string> = {
  daily: "Daily operations", monitoring: "Operations and maintenance", incident: "Incident", alert: "Alert", deployment: "Deployment",
  investigation: "Investigation", proactive_ticket: "Proactive ticket", customer_issue: "Customer issue", infrastructure: "Infrastructure",
  change: "Change", escalation: "Escalation", automation: "Automation", collaboration: "Collaboration", learning: "Learning",
};
const ACH_CATS: Record<string, string> = {
  detection: "Early detection", automation: "Automation", monitoring: "Observability", cost: "Cost saving", reliability: "Reliability",
  mttd: "Faster detection (MTTD)", mttr: "Faster recovery (MTTR)", toil: "Toil reduction", dashboard: "Dashboard", proactive: "Proactive fix", other: "Other",
};
const PRIORITIES = ["low", "medium", "high", "critical"] as const;
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const fmtDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthOf = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const techList = (s: string) => [...new Set(s.split(",").map((x) => x.trim()).filter(Boolean))].slice(0, 30);

function VisBadge({ v }: { v?: string }) {
  if (v === "public_sanitized") return <span className="rounded-full border border-[#5c1a17] px-2 py-0.5 text-xs text-signal">On portfolio · summary</span>;
  if (v === "public") return <span className="rounded-full border border-[#5c1a17] px-2 py-0.5 text-xs text-signal">On portfolio</span>;
  return <span className="rounded-full border border-[#2c2c2c] px-2 py-0.5 text-xs text-ink-muted">Private</span>;
}

function Field({ id, label, children, hint }: { id: string; label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm text-ink-muted">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-faint">{hint}</p>}
    </div>
  );
}

function useRefresh() {
  const qc = useQueryClient();
  return () => Promise.all([
    qc.invalidateQueries({ queryKey: ["work-records"] }),
    qc.invalidateQueries({ queryKey: ["achievements"] }),
    qc.invalidateQueries({ queryKey: ["preview"] }),
  ]);
}

/* ------------------------------ Work log ------------------------------ */

const blankWork = () => ({ title: "", date: dayInTz(new Date()), category: "incident", priority: "medium", description: "", rootCause: "", actionsTaken: "", resolution: "", impact: "", technologies: "", achievementValue: "" });

function WorkDialog({ open, rec, onClose }: { open: boolean; rec: Rec | null; onClose: () => void }) {
  const toast = useToast();
  const refresh = useRefresh();
  const init = rec ? { ...blankWork(), ...Object.fromEntries(Object.entries(rec).filter(([, v]) => v != null)), technologies: (rec.technologies ?? []).join(", ") } : blankWork();
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.title.trim()) return setErr("Give it a short title.");
    if (!f.description.trim()) return setErr("Describe what happened in a sentence or two.");
    setBusy(true); setErr(null);
    const data: Record<string, unknown> = {
      title: f.title.trim(), date: f.date, category: f.category, priority: f.priority, description: f.description.trim(),
      technologies: techList(f.technologies),
    };
    for (const k of ["rootCause", "actionsTaken", "resolution", "impact", "achievementValue"] as const) if (String(f[k]).trim()) data[k] = String(f[k]).trim();
    try {
      if (rec) await api.update("work-records", rec, data); else await api.create("work-records", data);
      await refresh();
      toast({ kind: "ok", text: rec ? "Work record updated." : "Work logged. It stays private." });
      onClose();
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onClose={onClose} title={rec ? "Edit work record" : "Log work"}>
      <form onSubmit={save} noValidate className="grid gap-3">
        <Field id="w-title" label="What did you do?"><input id="w-title" className="field" placeholder="For example, Restored a failed identity sync" value={f.title} onChange={set("title")} /></Field>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field id="w-date" label="Date"><input id="w-date" type="date" className="field" value={f.date} onChange={set("date")} /></Field>
          <Field id="w-cat" label="Type"><select id="w-cat" className="field" value={f.category} onChange={set("category")}>{Object.entries(WORK_CATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field id="w-pri" label="Priority"><select id="w-pri" className="field" value={f.priority} onChange={set("priority")}>{PRIORITIES.map((p) => <option key={p} value={p}>{p[0]!.toUpperCase() + p.slice(1)}</option>)}</select></Field>
        </div>
        <Field id="w-desc" label="What happened"><textarea id="w-desc" rows={3} className="field" value={f.description} onChange={set("description")} /></Field>
        <details className="rounded-xl border border-[#1f1f1f] p-3" open={!!(f.rootCause || f.actionsTaken || f.resolution || f.impact)}>
          <summary className="cursor-pointer text-sm text-ink-muted">Root cause, actions, resolution and impact</summary>
          <div className="mt-3 grid gap-3">
            <Field id="w-rc" label="Root cause"><textarea id="w-rc" rows={2} className="field" value={f.rootCause} onChange={set("rootCause")} /></Field>
            <Field id="w-act" label="Actions taken"><textarea id="w-act" rows={2} className="field" value={f.actionsTaken} onChange={set("actionsTaken")} /></Field>
            <Field id="w-res" label="Resolution"><textarea id="w-res" rows={2} className="field" value={f.resolution} onChange={set("resolution")} /></Field>
            <Field id="w-imp" label="Impact"><textarea id="w-imp" rows={2} className="field" value={f.impact} onChange={set("impact")} /></Field>
          </div>
        </details>
        <Field id="w-tech" label="Tools and services" hint="Comma separated, for example: EC2, CloudWatch Logs Insights, Python"><input id="w-tech" className="field" value={f.technologies} onChange={set("technologies")} /></Field>
        <Field id="w-val" label="Result in one line" hint="Only this, the title, date, type and tools can ever appear on your portfolio."><input id="w-val" className="field" placeholder="For example, Sync restored within 40 minutes" value={f.achievementValue} onChange={set("achievementValue")} /></Field>
        {err && <p role="alert" className="text-sm text-[#ff9aa0]">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : rec ? "Save changes" : "Log work"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function WorkRow({ r, onEdit, onPublish, onPromote, onDelete }: { r: Rec; onEdit: () => void; onPublish: () => void; onPromote: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const details = [["Root cause", r.rootCause], ["Actions taken", r.actionsTaken], ["Resolution", r.resolution], ["Impact", r.impact]].filter(([, v]) => v);
  return (
    <li className="glass-card p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <button className="text-left font-medium hover:text-signal" onClick={() => setOpen((v) => !v)} aria-expanded={open}>{r.title}</button>
          <p className="mt-0.5 text-sm text-ink-muted">
            {fmtDate(r.date)} · {WORK_CATS[r.category] ?? r.category}
            {(r.priority === "high" || r.priority === "critical") && <span className="text-warn"> · {r.priority}</span>}
          </p>
          {r.achievementValue && <p className="mt-1 text-sm">{r.achievementValue}</p>}
          {r.technologies?.length > 0 && <p className="mt-2 flex flex-wrap gap-1.5">{r.technologies.map((t: string) => <span key={t} className="rounded-md bg-[#1a1a1a] px-2 py-0.5 text-xs text-ink-muted">{t}</span>)}</p>}
        </div>
        <VisBadge v={r.visibility} />
      </div>
      {open && (
        <div className="mt-3 grid gap-3 border-t border-[#1f1f1f] pt-3 text-sm">
          <p className="whitespace-pre-wrap text-ink-muted">{r.description}</p>
          {details.map(([k, v]) => <div key={k}><p className="text-xs text-ink-faint">{k}</p><p className="whitespace-pre-wrap">{v}</p></div>)}
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-quiet" onClick={onEdit}>Edit</button>
            <button className="btn btn-quiet" onClick={onPromote}>Turn into achievement</button>
            <button className="btn btn-quiet" onClick={onPublish}>{r.visibility === "private" || !r.visibility ? "Publish summary" : "Make private"}</button>
            <button className="btn btn-danger" onClick={onDelete}>Delete</button>
          </div>
        </div>
      )}
    </li>
  );
}

function WorkLog({ onPromote }: { onPromote: (r: Rec) => void }) {
  const toast = useToast();
  const refresh = useRefresh();
  const q = useQuery({ queryKey: ["work-records"], queryFn: () => api.listAll("work-records") });
  const [editing, setEditingRaw] = useState<Rec | null | "new">(null);
  const [nonce, setNonce] = useState(0);
  const setEditing = (v: Rec | null | "new") => { if (v) setNonce((n) => n + 1); setEditingRaw(v); };
  const [publishing, setPublishing] = useState<Rec | null>(null);
  const [deleting, setDeleting] = useState<Rec | null>(null);
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("all");
  const [vis, setVis] = useState("all");

  const items = useMemo(() => (q.data ?? [])
    .filter((r) => cat === "all" || r.category === cat)
    .filter((r) => vis === "all" || (vis === "private" ? (r.visibility ?? "private") === "private" : (r.visibility ?? "private") !== "private"))
    .filter((r) => !search || `${r.title} ${r.description} ${(r.technologies ?? []).join(" ")}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => String(b.date).localeCompare(String(a.date))), [q.data, cat, vis, search]);
  const groups = useMemo(() => {
    const m = new Map<string, Rec[]>();
    for (const r of items) { const k = monthOf(r.date); m.set(k, [...(m.get(k) ?? []), r]); }
    return [...m.entries()];
  }, [items]);

  const setVisibility = async (r: Rec, v: string) => {
    try { await api.setVisibility("work-records", r.id, v); await refresh(); toast({ kind: "ok", text: v === "private" ? "Removed from your portfolio." : "Summary published to your portfolio." }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const remove = async (r: Rec) => {
    try { await api.remove("work-records", r.id); await refresh(); toast({ kind: "info", text: "Work record deleted." }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };

  return (
    <div>
      <div className="glass-card flex flex-wrap items-center gap-3 p-3">
        <label className="sr-only" htmlFor="wf-q">Search work</label>
        <input id="wf-q" className="field w-full sm:w-auto sm:max-w-xs sm:flex-1" placeholder="Search title, details or tools" value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="sr-only" htmlFor="wf-cat">Type</label>
        <select id="wf-cat" className="field flex-1 sm:w-auto sm:flex-none" value={cat} onChange={(e) => setCat(e.target.value)}><option value="all">All types</option>{Object.entries(WORK_CATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <label className="sr-only" htmlFor="wf-vis">Visibility</label>
        <select id="wf-vis" className="field flex-1 sm:w-auto sm:flex-none" value={vis} onChange={(e) => setVis(e.target.value)}><option value="all">All visibility</option><option value="private">Private only</option><option value="published">On portfolio</option></select>
        <button className="btn btn-primary sm:ml-auto" onClick={() => setEditing("new")}>Log work</button>
      </div>

      {q.isError && <p role="alert" className="glass-card mt-4 p-4 text-[#ff9aa0]">Your work log could not load: {errText(q.error)} <button className="ml-2 underline" onClick={() => q.refetch()}>Retry</button></p>}
      {q.isLoading && <div className="mt-4 grid gap-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-20" />)}</div>}
      {q.data && items.length === 0 && (
        <div className="glass-card mt-4 p-8 text-center">
          <p className="text-ink-muted">{q.data.length === 0 ? "Nothing logged yet. Add today's incident, fix or automation while it's fresh." : "No work matches these filters."}</p>
          {q.data.length === 0 && <button className="btn btn-primary mt-4" onClick={() => setEditing("new")}>Log work</button>}
        </div>
      )}
      {groups.map(([month, rs]) => (
        <section key={month} className="mt-6" aria-label={month}>
          <h2 className="mb-3 font-display text-lg font-semibold">{month} <span className="text-ink-muted">({rs.length})</span></h2>
          <ul className="grid gap-3">{rs.map((r) => (
            <WorkRow key={r.id} r={r} onEdit={() => setEditing(r)} onPromote={() => onPromote(r)} onDelete={() => setDeleting(r)}
              onPublish={() => ((r.visibility ?? "private") === "private" ? setPublishing(r) : setVisibility(r, "private"))} />
          ))}</ul>
        </section>
      ))}

      <WorkDialog key={`w${nonce}`} open={editing !== null} rec={editing === "new" ? null : editing} onClose={() => setEditing(null)} />

      <Dialog open={!!publishing} onClose={() => setPublishing(null)} title="Publish a summary to your portfolio?">
        {publishing && (
          <div className="grid gap-4">
            <p className="text-sm text-ink-muted">Recruiters will see only this:</p>
            <div className="rounded-xl border border-[#2c2c2c] p-4">
              <p className="font-medium">{publishing.title}</p>
              <p className="text-sm text-ink-muted">{fmtDate(publishing.date)} · {WORK_CATS[publishing.category]}</p>
              {publishing.achievementValue && <p className="mt-1 text-sm">{publishing.achievementValue}</p>}
              {publishing.technologies?.length > 0 && <p className="mt-2 text-xs text-ink-muted">{publishing.technologies.join(" · ")}</p>}
            </div>
            <p className="text-sm text-ink-muted">The description, root cause, actions, resolution and impact stay private. Check the title doesn&apos;t name a customer, tenant or internal system.</p>
            <div className="flex justify-end gap-2">
              <button className="btn btn-quiet" onClick={() => setPublishing(null)}>Keep private</button>
              <button className="btn btn-primary" onClick={() => { void setVisibility(publishing, "public_sanitized"); setPublishing(null); }}>Publish summary</button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete this work record?">
        <p className="text-sm text-ink-muted">“{deleting?.title}” will be removed{deleting && deleting.visibility !== "private" ? ", including from your portfolio" : ""}. This can&apos;t be undone.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn btn-quiet" onClick={() => setDeleting(null)}>Cancel</button>
          <button className="btn btn-danger" onClick={() => { void remove(deleting!); setDeleting(null); }}>Delete</button>
        </div>
      </Dialog>
    </div>
  );
}

/* ---------------------------- Achievements ---------------------------- */

type AchDraft = { title: string; date: string; category: string; description: string; metricLabel: string; metricValue: string; sanitizedValue: string; sourceWorkRecordId?: string };
const blankAch = (): AchDraft => ({ title: "", date: dayInTz(new Date()), category: "automation", description: "", metricLabel: "", metricValue: "", sanitizedValue: "" });

function AchDialog({ draft, rec, onClose }: { draft: AchDraft | null; rec: Rec | null; onClose: () => void }) {
  const toast = useToast();
  const refresh = useRefresh();
  const [f, setF] = useState<AchDraft>(draft ?? blankAch());
  const [seed, setSeed] = useState<AchDraft | null>(draft);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (draft !== seed) { setSeed(draft); if (draft) setF(draft); setErr(null); }
  const set = (k: keyof AchDraft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.title.trim()) return setErr("Give it a title.");
    if (!f.description.trim()) return setErr("Say what you did in a sentence or two.");
    setBusy(true); setErr(null);
    const data: Record<string, unknown> = { title: f.title.trim(), date: f.date, category: f.category, description: f.description.trim() };
    for (const k of ["metricLabel", "metricValue", "sanitizedValue", "sourceWorkRecordId"] as const) if (f[k]?.trim()) data[k] = f[k]!.trim();
    try {
      if (rec) await api.update("achievements", rec, data); else await api.create("achievements", data);
      await refresh();
      toast({ kind: "ok", text: rec ? "Achievement updated." : "Achievement saved. It stays private until you publish it." });
      onClose();
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={!!draft} onClose={onClose} title={rec ? "Edit achievement" : "Add an achievement"}>
      <form onSubmit={save} noValidate className="grid gap-3">
        <Field id="a-title" label="Achievement"><input id="a-title" className="field" placeholder="For example, Automated the daily operations report" value={f.title} onChange={set("title")} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="a-date" label="Date"><input id="a-date" type="date" className="field" value={f.date} onChange={set("date")} /></Field>
          <Field id="a-cat" label="Kind"><select id="a-cat" className="field" value={f.category} onChange={set("category")}>{Object.entries(ACH_CATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        </div>
        <Field id="a-desc" label="What you did"><textarea id="a-desc" rows={3} className="field" value={f.description} onChange={set("description")} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="a-ml" label="Measured as"><input id="a-ml" className="field" placeholder="API calls" value={f.metricLabel} onChange={set("metricLabel")} /></Field>
          <Field id="a-mv" label="Exact figure (private)"><input id="a-mv" className="field" placeholder="41.7% fewer" value={f.metricValue} onChange={set("metricValue")} /></Field>
        </div>
        <Field id="a-sv" label="What recruiters see" hint="A rounded or general version of the figure. Used when you publish as a summary."><input id="a-sv" className="field" placeholder="~40% fewer API calls" value={f.sanitizedValue} onChange={set("sanitizedValue")} /></Field>
        {err && <p role="alert" className="text-sm text-[#ff9aa0]">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function Achievements({ draft, setDraft }: { draft: { d: AchDraft; rec: Rec | null } | null; setDraft: (x: { d: AchDraft; rec: Rec | null } | null) => void }) {
  const toast = useToast();
  const refresh = useRefresh();
  const q = useQuery({ queryKey: ["achievements"], queryFn: () => api.listAll("achievements") });
  const [publishing, setPublishing] = useState<Rec | null>(null);
  const [deleting, setDeleting] = useState<Rec | null>(null);
  const items = [...(q.data ?? [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const setVisibility = async (r: Rec, v: string) => {
    try { await api.setVisibility("achievements", r.id, v); await refresh(); toast({ kind: "ok", text: v === "private" ? "Removed from your portfolio." : "Published to your portfolio." }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const edit = (r: Rec) => setDraft({ rec: r, d: { title: r.title, date: r.date, category: r.category, description: r.description, metricLabel: r.metricLabel ?? "", metricValue: r.metricValue ?? "", sanitizedValue: r.sanitizedValue ?? "", sourceWorkRecordId: r.sourceWorkRecordId } });

  return (
    <div>
      <div className="flex justify-end"><button className="btn btn-primary" onClick={() => setDraft({ d: blankAch(), rec: null })}>Add achievement</button></div>
      {q.isError && <p role="alert" className="glass-card mt-4 p-4 text-[#ff9aa0]">Achievements could not load: {errText(q.error)}</p>}
      {q.isLoading && <div className="mt-4 grid gap-3 md:grid-cols-2">{[0, 1].map((i) => <div key={i} className="skeleton h-40" />)}</div>}
      {q.data && items.length === 0 && <div className="glass-card mt-4 p-8 text-center text-ink-muted">No achievements yet. Turn a work record into one, or add it directly.</div>}
      <ul className="mt-4 grid gap-3 md:grid-cols-2">{items.map((r) => (
        <li key={r.id} className="glass-card flex flex-col p-5">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-ink-muted">{fmtDate(r.date)} · {ACH_CATS[r.category] ?? r.category}</p>
            <VisBadge v={r.visibility} />
          </div>
          <h3 className="mt-2 font-display text-lg font-semibold">{r.title}</h3>
          <p className="mt-1 text-sm text-ink-muted">{r.description}</p>
          {(r.metricValue || r.sanitizedValue) && (
            <dl className="mt-3 grid gap-1 rounded-lg bg-[#141414] p-3 text-sm">
              {r.metricValue && <div className="flex justify-between gap-3"><dt className="text-ink-muted">{r.metricLabel || "Figure"} (private)</dt><dd className="font-semibold">{r.metricValue}</dd></div>}
              {r.sanitizedValue && <div className="flex justify-between gap-3"><dt className="text-ink-muted">Recruiters see</dt><dd className="text-right font-semibold text-signal">{r.sanitizedValue}</dd></div>}
            </dl>
          )}
          <div className="mt-4 flex flex-wrap gap-2 pt-1">
            <button className="btn btn-quiet" onClick={() => edit(r)}>Edit</button>
            {(r.visibility ?? "private") === "private"
              ? <button className="btn btn-quiet" onClick={() => setPublishing(r)}>Publish</button>
              : <button className="btn btn-quiet" onClick={() => setVisibility(r, "private")}>Make private</button>}
            <button className="btn btn-danger" onClick={() => setDeleting(r)}>Delete</button>
          </div>
        </li>))}</ul>

      <AchDialog draft={draft?.d ?? null} rec={draft?.rec ?? null} onClose={() => setDraft(null)} />

      <Dialog open={!!publishing} onClose={() => setPublishing(null)} title="Publish this achievement?">
        {publishing && (
          <div className="grid gap-3">
            <p className="text-sm text-ink-muted">Choose how much recruiters see.</p>
            <button className="rounded-xl border border-[#2c2c2c] p-4 text-left hover:border-ink" onClick={() => { void setVisibility(publishing, "public_sanitized"); setPublishing(null); }}>
              <span className="font-medium">Summary only (recommended)</span>
              <span className="mt-1 block text-sm text-ink-muted">Shows “{publishing.sanitizedValue || "no figure"}”. The exact figure{publishing.metricValue ? ` (${publishing.metricValue})` : ""} stays private.</span>
            </button>
            <button className="rounded-xl border border-[#2c2c2c] p-4 text-left hover:border-ink" onClick={() => { void setVisibility(publishing, "public"); setPublishing(null); }}>
              <span className="font-medium">Everything</span>
              <span className="mt-1 block text-sm text-ink-muted">Also shows the exact figure. Only choose this if your employer allows it.</span>
            </button>
            <div className="flex justify-end"><button className="btn btn-quiet" onClick={() => setPublishing(null)}>Keep private</button></div>
          </div>
        )}
      </Dialog>

      <Dialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete this achievement?">
        <p className="text-sm text-ink-muted">“{deleting?.title}” will be removed{deleting && deleting.visibility !== "private" ? ", including from your portfolio" : ""}. This can&apos;t be undone.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn btn-quiet" onClick={() => setDeleting(null)}>Cancel</button>
          <button className="btn btn-danger" onClick={async () => { const r = deleting!; setDeleting(null); try { await api.remove("achievements", r.id); await refresh(); toast({ kind: "info", text: "Achievement deleted." }); } catch (x) { toast({ kind: "error", text: errText(x) }); } }}>Delete</button>
        </div>
      </Dialog>
    </div>
  );
}

/* -------------------------------- Page -------------------------------- */

export function Work() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") === "achievements" ? "achievements" : "log";
  const [draft, setDraft] = useState<{ d: AchDraft; rec: Rec | null } | null>(null);
  const work = useQuery({ queryKey: ["work-records"], queryFn: () => api.listAll("work-records") });
  const ach = useQuery({ queryKey: ["achievements"], queryFn: () => api.listAll("achievements") });
  const month = dayInTz(new Date()).slice(0, 7);
  const thisMonth = (work.data ?? []).filter((r) => String(r.date).startsWith(month)).length;
  const published = [...(work.data ?? []), ...(ach.data ?? [])].filter((r) => (r.visibility ?? "private") !== "private").length;

  const promote = (r: Rec) => {
    setDraft({ rec: null, d: { ...blankAch(), title: r.title, date: r.date, category: r.category === "automation" ? "automation" : r.category === "incident" ? "mttr" : "proactive", description: r.description, sanitizedValue: r.achievementValue ?? "", sourceWorkRecordId: r.id } });
    router.push("/app/work?tab=achievements");
  };

  return (
    <div>
      <p className="text-sm text-ink-muted">{work.data ? `${thisMonth} logged this month · ${published} on your portfolio` : "Loading…"}</p>
      <h1 className="text-4xl font-semibold">My work</h1>
      <div role="tablist" aria-label="My work" className="mt-5 inline-flex rounded-xl border border-[#1f1f1f] p-1">
        {[["log", "Work log"], ["achievements", "Achievements"]].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => router.push(k === "log" ? "/app/work" : "/app/work?tab=achievements")}
            className={`rounded-lg px-4 py-2 text-sm ${tab === k ? "bg-[#1a1a1a] font-semibold text-ink" : "text-ink-muted"}`}>
            {l} <span className="text-ink-faint">{k === "log" ? work.data?.length ?? "" : ach.data?.length ?? ""}</span>
          </button>
        ))}
      </div>
      <div className="mt-5" role="tabpanel">{tab === "log" ? <WorkLog onPromote={promote} /> : <Achievements draft={draft} setDraft={setDraft} />}</div>
    </div>
  );
}
