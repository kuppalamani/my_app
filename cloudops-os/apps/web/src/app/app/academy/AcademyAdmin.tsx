"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ACADEMY_DOMAINS, CERTS, CERT_LABEL, DOMAIN_LABEL, KIND_LABEL, LESSON_SECTIONS, LEVELS, LEVEL_LABEL, QUESTION_KINDS,
  ALL_STARTER_LESSONS, ALL_STARTER_QUESTIONS, STARTER_SCENARIOS, questionIssues, slugify, starterQuestionRecord,
} from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const TABS = [["lessons", "Lessons"], ["lab", "Scenario Lab"], ["questions", "Questions"], ["starter", "Starter pack"]] as const;
type Kind = "academy-lessons" | "lab-scenarios" | "quiz-questions";
const isPublic = (r: Rec) => r.visibility === "public" && !!r.visibilityApprovedAt;
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const csv = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
const lab = "mb-1 block text-sm text-ink-muted";

/** Save helper: re-reads the record so the version is current, and keeps the server's message on failure. */
async function saveRec(entity: Kind, rec: Rec | null, data: Record<string, unknown>) {
  if (!rec) return api.create(entity, data);
  const fresh = await api.get(entity, rec.id);
  return api.update(entity, fresh, data);
}

function Field({ id, label, children, hint }: { id: string; label: string; children: React.ReactNode; hint?: string }) {
  return <div><label htmlFor={id} className={lab}>{label}</label>{children}{hint && <p className="mt-1 text-xs text-ink-faint">{hint}</p>}</div>;
}

function Certs({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset><legend className={lab}>Certifications</legend>
      <div className="flex flex-wrap gap-2">{CERTS.map((c) => (
        <label key={c} className="flex items-center gap-2 rounded-full border border-line-strong px-3 py-1.5 text-sm">
          <input type="checkbox" className="accent-signal" checked={value.includes(c)} onChange={(e) => onChange(e.target.checked ? [...value, c] : value.filter((x) => x !== c))} />{CERT_LABEL[c]}
        </label>
      ))}</div>
    </fieldset>
  );
}

function Footer({ busy, err, onClose, onDelete }: { busy: boolean; err: string | null; onClose: () => void; onDelete?: () => void }) {
  return (
    <>
      {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
      <div className="flex flex-wrap justify-between gap-2">
        {onDelete ? <button type="button" className="btn btn-quiet text-danger-ink" onClick={onDelete}>Delete</button> : <span />}
        <div className="flex gap-2"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
      </div>
    </>
  );
}

function useSaver(entity: Kind, rec: Rec | null, onClose: () => void) {
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (data: Record<string, unknown>) => {
    setBusy(true); setErr(null);
    try { await saveRec(entity, rec, data); await qc.invalidateQueries({ queryKey: [entity] }); toast({ kind: "ok", text: "Saved." }); onClose(); }
    catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const remove = rec ? async () => {
    try { await api.remove(entity, rec.id); await qc.invalidateQueries({ queryKey: [entity] }); toast({ kind: "info", text: "Deleted." }); onClose(); }
    catch (x) { setErr(errText(x)); }
  } : undefined;
  return { busy, err, setErr, run, remove };
}

/* ------------------------------------------------------------------ */
/* Lesson editor                                                       */
/* ------------------------------------------------------------------ */

function LessonForm({ rec, onClose }: { rec: Rec | null; onClose: () => void }) {
  const [f, setF] = useState({ title: rec?.title ?? "", slug: rec?.slug ?? "", domain: rec?.domain ?? "aws", service: rec?.service ?? "", level: rec?.level ?? "beginner", order: String(rec?.order ?? 100), summary: rec?.summary ?? "", videoUrl: rec?.videoUrl ?? "" });
  const [certs, setCerts] = useState<string[]>(rec?.certifications ?? []);
  const [sections, setSections] = useState<Array<{ title: string; body: string }>>(rec?.sections ?? []);
  const { busy, err, setErr, run, remove } = useSaver("academy-lessons", rec, onClose);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const sec = (i: number, k: "title" | "body", v: string) => setSections((s) => s.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const moveSec = (i: number, d: -1 | 1) => setSections((s) => { const t = [...s]; const j = i + d; if (j < 0 || j >= t.length) return s; [t[i], t[j]] = [t[j]!, t[i]!]; return t; });
  const addStandard = () => setSections((s) => [...s, ...LESSON_SECTIONS.filter((t) => !s.some((x) => x.title === t)).map((title) => ({ title, body: "" }))]);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.title.trim() || !f.service.trim()) return setErr("Add a title and the service.");
    run({ ...f, slug: f.slug.trim() || slugify(f.title), order: Number(f.order) || 100, summary: f.summary || undefined, videoUrl: f.videoUrl || undefined, certifications: certs, sections: sections.filter((x) => x.title.trim() && x.body.trim()) });
  };
  return (
    <form onSubmit={submit} noValidate className="grid gap-3">
      <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <Field id="l-title" label="Title"><input id="l-title" className="field" value={f.title} onChange={set("title")} /></Field>
        <Field id="l-service" label="Service or topic"><input id="l-service" className="field" value={f.service} onChange={set("service")} placeholder="EC2" /></Field>
        <Field id="l-slug" label="Web address" hint={`/academy/${f.slug || slugify(f.title) || "…"}`}><input id="l-slug" className="field" value={f.slug} onChange={set("slug")} placeholder="auto" /></Field>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <Field id="l-domain" label="Domain"><select id="l-domain" className="field" value={f.domain} onChange={set("domain")}>{ACADEMY_DOMAINS.map((d) => <option key={d} value={d}>{DOMAIN_LABEL[d]}</option>)}</select></Field>
        <Field id="l-level" label="Level"><select id="l-level" className="field" value={f.level} onChange={set("level")}>{LEVELS.map((d) => <option key={d} value={d}>{LEVEL_LABEL[d]}</option>)}</select></Field>
        <Field id="l-order" label="Order"><input id="l-order" type="number" className="field" value={f.order} onChange={set("order")} /></Field>
        <Field id="l-video" label="YouTube link"><input id="l-video" type="url" className="field" value={f.videoUrl} onChange={set("videoUrl")} placeholder="https://youtube.com/watch?v=…" /></Field>
      </div>
      <Field id="l-sum" label="Summary"><textarea id="l-sum" rows={2} className="field" value={f.summary} onChange={set("summary")} maxLength={400} /></Field>
      <Certs value={certs} onChange={setCerts} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Sections <span className="text-sm font-normal text-ink-muted">{sections.length}</span></h3>
        <div className="flex gap-2"><button type="button" className="btn btn-quiet" onClick={addStandard}>Add the 17 standard sections</button><button type="button" className="btn btn-quiet" onClick={() => setSections((s) => [...s, { title: "", body: "" }])}>Add section</button></div>
      </div>
      <p className="text-xs text-ink-faint">Text formatting: blank line for a new paragraph, "- " for bullets, "1. " for steps, **bold**, `code`, and ``` on its own line around code blocks. Empty sections are left out.</p>
      <ol className="grid gap-3">{sections.map((x, i) => (
        <li key={i} className="grid gap-2 rounded-[10px] border border-line p-3">
          <div className="flex gap-2">
            <label className="sr-only" htmlFor={`s-t-${i}`}>Section title</label>
            <input id={`s-t-${i}`} className="field" value={x.title} onChange={(e) => sec(i, "title", e.target.value)} placeholder="Section title" />
            <button type="button" className="btn btn-quiet px-2" aria-label="Move up" onClick={() => moveSec(i, -1)}>↑</button>
            <button type="button" className="btn btn-quiet px-2" aria-label="Move down" onClick={() => moveSec(i, 1)}>↓</button>
            <button type="button" className="btn btn-quiet px-2 text-danger-ink" aria-label="Remove section" onClick={() => setSections((s) => s.filter((_, j) => j !== i))}>×</button>
          </div>
          <label className="sr-only" htmlFor={`s-b-${i}`}>Section text</label>
          <textarea id={`s-b-${i}`} rows={5} className="field font-mono text-[13px]" value={x.body} onChange={(e) => sec(i, "body", e.target.value)} />
        </li>
      ))}</ol>
      <Footer busy={busy} err={err} onClose={onClose} onDelete={remove} />
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Scenario editor                                                     */
/* ------------------------------------------------------------------ */

const LAB_TEXT: Array<[string, string, number]> = [
  ["businessImpact", "Business impact", 2], ["architecture", "Infrastructure architecture", 3], ["alert", "Alert", 2], ["logs", "Sample logs", 6],
  ["commands", "Troubleshooting commands", 5], ["rca", "Root cause analysis", 3], ["mitigation", "Immediate mitigation", 2], ["resolution", "Permanent resolution", 3],
  ["verification", "Verification steps", 2], ["prevention", "Preventive measures", 2], ["securityCost", "Security and cost considerations", 2],
];

function ScenarioForm({ rec, onClose }: { rec: Rec | null; onClose: () => void }) {
  const init: Record<string, string> = { title: rec?.title ?? "", slug: rec?.slug ?? "", level: rec?.level ?? "intermediate", order: String(rec?.order ?? 100), summary: rec?.summary ?? "", services: (rec?.services ?? []).join(", "), symptoms: (rec?.symptoms ?? []).join("\n"), questions: (rec?.questions ?? []).join("\n") };
  for (const [k] of LAB_TEXT) init[k] = rec?.[k] ?? "";
  const [f, setF] = useState(init);
  const [causes, setCauses] = useState<Array<{ cause: string; correct: boolean; why: string }>>(rec?.rootCauses ?? [{ cause: "", correct: true, why: "" }, { cause: "", correct: false, why: "" }]);
  const [metrics, setMetrics] = useState<Array<{ name: string; unit: string; points: string; threshold: string }>>((rec?.metrics ?? []).map((m: Rec) => ({ name: m.name, unit: m.unit ?? "", points: (m.points ?? []).join(", "), threshold: m.threshold != null ? String(m.threshold) : "" })));
  const { busy, err, setErr, run, remove } = useSaver("lab-scenarios", rec, onClose);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.title!.trim()) return setErr("Add a title.");
    const ms = metrics.filter((m) => m.name.trim()).map((m) => ({ name: m.name.trim(), unit: m.unit.trim(), points: csv(m.points).map(Number).filter(Number.isFinite), ...(m.threshold.trim() ? { threshold: Number(m.threshold) } : {}) }));
    if (ms.some((m) => m.points.length < 2)) return setErr("Each metric needs at least two numbers, separated by commas.");
    const data: Record<string, unknown> = { title: f.title!.trim(), slug: f.slug!.trim() || slugify(f.title!), level: f.level, order: Number(f.order) || 100, summary: f.summary || undefined, services: csv(f.services!), symptoms: lines(f.symptoms!), questions: lines(f.questions!), metrics: ms, rootCauses: causes.filter((c) => c.cause.trim()) };
    for (const [k] of LAB_TEXT) data[k] = f[k]?.trim() || undefined;
    run(data);
  };
  const ta = (k: string, label: string, rows: number, mono = false) => <Field key={k} id={`sc-${k}`} label={label}><textarea id={`sc-${k}`} rows={rows} className={`field ${mono ? "font-mono text-[13px]" : ""}`} value={f[k] ?? ""} onChange={set(k)} /></Field>;
  return (
    <form onSubmit={submit} noValidate className="grid gap-3">
      <p className="rounded-[8px] border border-warn-line bg-warn-bg px-3 py-2 text-sm">Synthetic data only: no employer or customer names, real account IDs, hostnames or logs. Use placeholders such as &lt;ACCOUNT_ID&gt;.</p>
      <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr]">
        <Field id="sc-title" label="Incident title"><input id="sc-title" className="field" value={f.title} onChange={set("title")} /></Field>
        <Field id="sc-level" label="Level"><select id="sc-level" className="field" value={f.level} onChange={set("level")}>{LEVELS.map((d) => <option key={d} value={d}>{LEVEL_LABEL[d]}</option>)}</select></Field>
        <Field id="sc-services" label="Services (commas)"><input id="sc-services" className="field" value={f.services} onChange={set("services")} /></Field>
        <Field id="sc-slug" label="Web address"><input id="sc-slug" className="field" value={f.slug} onChange={set("slug")} placeholder="auto" /></Field>
      </div>
      <Field id="sc-summary" label="One-line summary"><input id="sc-summary" className="field" value={f.summary} onChange={set("summary")} maxLength={400} /></Field>
      <h3 className="mt-2 font-semibold">What the learner sees first</h3>
      <div className="grid gap-3 md:grid-cols-2">{ta("businessImpact", "Business impact", 2)}{ta("architecture", "Infrastructure architecture", 2)}</div>
      <div className="grid gap-3 md:grid-cols-2">{ta("symptoms", "Symptoms (one per line)", 4)}{ta("questions", "Investigation questions (one per line)", 4)}</div>
      {ta("alert", "Alert", 2, true)}
      {ta("logs", "Sample logs", 6, true)}
      <fieldset className="grid gap-2"><legend className={lab}>Metrics (shown as small graphs)</legend>
        {metrics.map((m, i) => (
          <div key={i} className="grid gap-2 md:grid-cols-[2fr_1fr_3fr_1fr_auto]">
            {(["name", "unit", "points", "threshold"] as const).map((k) => <input key={k} aria-label={`Metric ${k}`} className="field" placeholder={k === "points" ? "numbers, comma separated" : k} value={m[k]} onChange={(e) => setMetrics((x) => x.map((y, j) => (j === i ? { ...y, [k]: e.target.value } : y)))} />)}
            <button type="button" className="btn btn-quiet px-2 text-danger-ink" aria-label="Remove metric" onClick={() => setMetrics((x) => x.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button type="button" className="btn btn-quiet justify-self-start" onClick={() => setMetrics((x) => [...x, { name: "", unit: "", points: "", threshold: "" }])} disabled={metrics.length >= 6}>Add metric</button>
      </fieldset>
      <h3 className="mt-2 font-semibold">Revealed after the learner submits</h3>
      <fieldset className="grid gap-2"><legend className={lab}>Possible root causes (tick the real one)</legend>
        {causes.map((c, i) => (
          <div key={i} className="grid gap-2 rounded-[10px] border border-line p-2 md:grid-cols-[auto_2fr_3fr_auto]">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-signal" checked={c.correct} onChange={(e) => setCauses((x) => x.map((y, j) => (j === i ? { ...y, correct: e.target.checked } : y)))} />Real cause</label>
            <input aria-label="Cause" className="field" placeholder="Cause" value={c.cause} onChange={(e) => setCauses((x) => x.map((y, j) => (j === i ? { ...y, cause: e.target.value } : y)))} />
            <input aria-label="Why" className="field" placeholder="Why it is or isn't the cause" value={c.why} onChange={(e) => setCauses((x) => x.map((y, j) => (j === i ? { ...y, why: e.target.value } : y)))} />
            <button type="button" className="btn btn-quiet px-2 text-danger-ink" aria-label="Remove cause" onClick={() => setCauses((x) => x.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button type="button" className="btn btn-quiet justify-self-start" onClick={() => setCauses((x) => [...x, { cause: "", correct: false, why: "" }])} disabled={causes.length >= 8}>Add cause</button>
      </fieldset>
      {LAB_TEXT.slice(4).map(([k, l, r]) => ta(k, l, r, k === "commands"))}
      <Footer busy={busy} err={err} onClose={onClose} onDelete={remove} />
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Question editor                                                     */
/* ------------------------------------------------------------------ */

function QuestionForm({ rec, onClose }: { rec: Rec | null; onClose: () => void }) {
  const [f, setF] = useState({ kind: rec?.kind ?? "single", difficulty: rec?.difficulty ?? "beginner", domain: rec?.domain ?? "aws", service: rec?.service ?? "", tags: (rec?.tags ?? []).join(", "), prompt: rec?.prompt ?? "", context: rec?.context ?? "", explanation: rec?.explanation ?? "", reference: rec?.reference ?? "" });
  const [certs, setCerts] = useState<string[]>(rec?.certifications ?? []);
  const [opts, setOpts] = useState<Array<{ id: string; text: string; correct: boolean; why: string }>>(rec?.options ?? [{ id: "a", text: "", correct: true, why: "" }, { id: "b", text: "", correct: false, why: "" }]);
  const { busy, err, setErr, run, remove } = useSaver("quiz-questions", rec, onClose);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const v = e.target.value;
    setF((x) => ({ ...x, [k]: v }));
    if (k === "kind" && v === "truefalse") setOpts([{ id: "a", text: "True", correct: true, why: "" }, { id: "b", text: "False", correct: false, why: "" }]);
  };
  const setOpt = (i: number, patch: Partial<(typeof opts)[number]>) => setOpts((o) => o.map((x, j) => (j === i ? { ...x, ...patch } : f.kind !== "multi" && patch.correct ? { ...x, correct: false } : x)));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const options = opts.filter((o) => o.text.trim()).map((o, i) => ({ ...o, id: "abcdefgh"[i]! }));
    const issues = questionIssues({ kind: f.kind, options });
    if (!f.prompt.trim() || !f.service.trim()) issues.unshift("Add the question and the service.");
    if (issues.length) return setErr(issues.join(" "));
    run({ ...f, context: f.context || undefined, reference: f.reference || undefined, tags: csv(f.tags), certifications: certs, options });
  };
  return (
    <form onSubmit={submit} noValidate className="grid gap-3">
      <div className="grid gap-3 md:grid-cols-4">
        <Field id="q-kind" label="Type"><select id="q-kind" className="field" value={f.kind} onChange={set("kind")}>{QUESTION_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></Field>
        <Field id="q-diff" label="Difficulty"><select id="q-diff" className="field" value={f.difficulty} onChange={set("difficulty")}>{LEVELS.map((d) => <option key={d} value={d}>{LEVEL_LABEL[d]}</option>)}</select></Field>
        <Field id="q-domain" label="Domain"><select id="q-domain" className="field" value={f.domain} onChange={set("domain")}>{ACADEMY_DOMAINS.map((d) => <option key={d} value={d}>{DOMAIN_LABEL[d]}</option>)}</select></Field>
        <Field id="q-service" label="Service or topic"><input id="q-service" className="field" value={f.service} onChange={set("service")} /></Field>
      </div>
      {["scenario", "architecture", "troubleshooting"].includes(f.kind) && <Field id="q-context" label="Scenario, logs or architecture"><textarea id="q-context" rows={4} className="field font-mono text-[13px]" value={f.context} onChange={set("context")} /></Field>}
      <Field id="q-prompt" label="Question"><textarea id="q-prompt" rows={2} className="field" value={f.prompt} onChange={set("prompt")} /></Field>
      <fieldset className="grid gap-2"><legend className={lab}>Options ({f.kind === "multi" ? "tick every correct one" : "tick the correct one"})</legend>
        {opts.map((o, i) => (
          <div key={i} className="grid gap-2 rounded-[10px] border border-line p-2 md:grid-cols-[auto_2fr_3fr_auto]">
            <label className="flex items-center gap-2 text-sm"><input type={f.kind === "multi" ? "checkbox" : "radio"} name="q-correct" className="h-4 w-4 accent-signal" checked={o.correct} onChange={(e) => setOpt(i, { correct: e.target.checked })} />Correct</label>
            <input aria-label={`Option ${i + 1}`} className="field" value={o.text} onChange={(e) => setOpt(i, { text: e.target.value })} disabled={f.kind === "truefalse"} />
            <input aria-label={`Why option ${i + 1}`} className="field" placeholder="Why it is right or wrong" value={o.why} onChange={(e) => setOpt(i, { why: e.target.value })} />
            {f.kind !== "truefalse" ? <button type="button" className="btn btn-quiet px-2 text-danger-ink" aria-label="Remove option" onClick={() => setOpts((x) => x.filter((_, j) => j !== i))} disabled={opts.length <= 2}>×</button> : <span />}
          </div>
        ))}
        {f.kind !== "truefalse" && <button type="button" className="btn btn-quiet justify-self-start" onClick={() => setOpts((x) => [...x, { id: "z", text: "", correct: false, why: "" }])} disabled={opts.length >= 8}>Add option</button>}
      </fieldset>
      <Field id="q-exp" label="Explanation"><textarea id="q-exp" rows={2} className="field" value={f.explanation} onChange={set("explanation")} /></Field>
      <div className="grid gap-3 md:grid-cols-2">
        <Field id="q-ref" label="Reference documentation"><input id="q-ref" type="url" className="field" value={f.reference} onChange={set("reference")} placeholder="https://docs.aws.amazon.com/…" /></Field>
        <Field id="q-tags" label="Tags (commas)"><input id="q-tags" className="field" value={f.tags} onChange={set("tags")} /></Field>
      </div>
      <Certs value={certs} onChange={setCerts} />
      <Footer busy={busy} err={err} onClose={onClose} onDelete={remove} />
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Lists                                                               */
/* ------------------------------------------------------------------ */

function PublishAll({ entity, drafts, label }: { entity: Kind; drafts: Rec[]; label: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    let ok = 0; const failed: string[] = [];
    for (const r of drafts) {
      try { await api.setVisibility(entity, r.id, "public"); ok++; } catch (x) { failed.push(`${r.title ?? r.prompt?.slice(0, 40)}: ${errText(x)}`); }
    }
    await qc.invalidateQueries({ queryKey: [entity] });
    setBusy(false); setOpen(false);
    toast({ kind: failed.length ? "error" : "ok", text: failed.length ? `Published ${ok}. ${failed.length} refused: ${failed[0]}` : `Published ${ok} ${label}.` });
  };
  if (!drafts.length) return null;
  return (
    <>
      <button className="btn btn-quiet" onClick={() => setOpen(true)}>Publish all {drafts.length} drafts</button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Publish ${drafts.length} ${label}?`}>
        <p className="text-sm">They will appear on the public Academy straight away. Make sure you have read them. You can hide any of them again at any time.</p>
        <div className="mt-4 flex justify-end gap-2"><button className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button><button className="btn btn-primary" disabled={busy} onClick={go}>{busy ? "Publishing…" : "Publish"}</button></div>
      </Dialog>
    </>
  );
}

function Rows({ entity, items, title, meta, onEdit, href }: { entity: Kind; items: Rec[]; title: (r: Rec) => string; meta: (r: Rec) => string; onEdit: (r: Rec) => void; href?: (r: Rec) => string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const toggle = async (r: Rec) => {
    try { await api.setVisibility(entity, r.id, isPublic(r) ? "private" : "public"); await qc.invalidateQueries({ queryKey: [entity] }); toast({ kind: "ok", text: isPublic(r) ? "Hidden from the Academy." : "Published to the Academy." }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  if (!items.length) return <p className="glass-card p-6 text-center text-ink-muted">Nothing yet. Add your own, or load the starter pack.</p>;
  return (
    <ul className="glass-card divide-y divide-line">{items.map((r) => (
      <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
        <button className="min-w-0 flex-1 text-left" onClick={() => onEdit(r)}>
          <span className="block truncate font-semibold">{title(r)}</span>
          <span className="block truncate text-xs text-ink-muted">{meta(r)}</span>
        </button>
        <span className={`text-xs ${isPublic(r) ? "text-ok" : "text-ink-faint"}`}>{isPublic(r) ? "Public" : "Draft"}</span>
        {isPublic(r) && href && <a className="btn btn-quiet px-3 text-xs" href={href(r)} target="_blank" rel="noopener noreferrer">View</a>}
        <button className="btn btn-quiet px-3 text-xs" onClick={() => toggle(r)}>{isPublic(r) ? "Hide" : "Publish"}</button>
      </li>
    ))}</ul>
  );
}

function Starter({ lessons, scenarios, questions }: { lessons: Rec[]; scenarios: Rec[]; questions: Rec[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const newL = ALL_STARTER_LESSONS.filter((l) => !lessons.some((r) => r.slug === l.slug));
  const newS = STARTER_SCENARIOS.filter((x) => !scenarios.some((r) => r.slug === x.slug));
  const newQ = ALL_STARTER_QUESTIONS.filter((q) => !questions.some((r) => r.starterKey === q.key));
  const total = newL.length + newS.length + newQ.length;
  const load = async () => {
    setBusy(true); setDone(0);
    const jobs: Array<() => Promise<unknown>> = [
      ...newL.map((l) => () => api.create("academy-lessons", l)),
      ...newS.map((x) => () => api.create("lab-scenarios", x)),
      ...newQ.map((q) => () => api.create("quiz-questions", starterQuestionRecord(q))),
    ];
    let failed = 0;
    for (const j of jobs) { try { await j(); } catch { failed++; } setDone((d) => d + 1); }
    await Promise.all((["academy-lessons", "lab-scenarios", "quiz-questions"] as const).map((k) => qc.invalidateQueries({ queryKey: [k] })));
    setBusy(false);
    toast({ kind: failed ? "error" : "ok", text: failed ? `${total - failed} added, ${failed} failed. Try again to add the rest.` : `${total} drafts added. Review them, then publish.` });
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <section className="glass-card p-5">
        <h2 className="font-semibold">Starter pack</h2>
        <p className="mt-2 text-sm text-ink-muted">Ready-made content to get the Academy going. It is added as <b>private drafts</b>: nothing appears publicly until you read it and press Publish.</p>
        <ul className="mt-4 grid gap-2 text-sm">
          <li>• {ALL_STARTER_LESSONS.length} lessons ({ALL_STARTER_LESSONS.map((l) => l.service).join(", ")}), each with an animated explanation and a quiz</li>
          <li>• {STARTER_SCENARIOS.length} Scenario Lab incidents (ALB 502, Lambda throttling, RDS connections, retry storm, API Gateway 429, CrashLoopBackOff)</li>
          <li>• {ALL_STARTER_QUESTIONS.length} quiz questions across AWS, DevOps, SRE, platform and AI</li>
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button className="btn btn-primary" disabled={busy || !total} onClick={load}>{busy ? `Adding… ${done} of ${total}` : total ? `Add ${total} drafts` : "All starter items added"}</button>
          {!total && <span className="text-sm text-ink-muted">Delete an item to re-add its starter version.</span>}
        </div>
      </section>
      <section className="glass-card p-5 text-sm">
        <h2 className="font-semibold">Before you publish</h2>
        <ul className="mt-2 grid gap-2 text-ink-muted">
          <li>• All lab data is made up: documentation IP ranges, placeholder account IDs, invented service names.</li>
          <li>• Public saves are checked for keys, passwords and ARNs with real account IDs, and refused if found.</li>
          <li>• Check facts against the AWS documentation; services change.</li>
          <li>• Learners answer before seeing solutions; answers are checked on the server.</li>
        </ul>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function AcademyAdmin() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = TABS.find(([k]) => k === params.get("tab"))?.[0] ?? "lessons";
  const lessons = useQuery({ queryKey: ["academy-lessons"], queryFn: () => api.listAll("academy-lessons") });
  const scenarios = useQuery({ queryKey: ["lab-scenarios"], queryFn: () => api.listAll("lab-scenarios") });
  const questions = useQuery({ queryKey: ["quiz-questions"], queryFn: () => api.listAll("quiz-questions") });
  const [edit, setEdit] = useState<{ kind: Kind; rec: Rec | null } | null>(null);
  const [filter, setFilter] = useState("");
  const L = useMemo(() => [...(lessons.data ?? [])].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title)), [lessons.data]);
  const S = useMemo(() => [...(scenarios.data ?? [])].sort((a, b) => a.order - b.order), [scenarios.data]);
  const Q = useMemo(() => (questions.data ?? []).filter((q) => !filter || `${q.service} ${q.prompt} ${(q.tags ?? []).join(" ")}`.toLowerCase().includes(filter.toLowerCase())), [questions.data, filter]);
  const pubCount = (xs: Rec[] | undefined) => (xs ?? []).filter(isPublic).length;
  const loading = lessons.isLoading || scenarios.isLoading || questions.isLoading;
  const error = lessons.error ?? scenarios.error ?? questions.error;
  const newKind: Kind = tab === "lab" ? "lab-scenarios" : tab === "questions" ? "quiz-questions" : "academy-lessons";

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">{loading ? "Loading…" : `${pubCount(lessons.data)} of ${L.length} lessons · ${pubCount(scenarios.data)} of ${S.length} scenarios · ${pubCount(questions.data)} of ${(questions.data ?? []).length} questions public`}</p>
          <h1 className="text-2xl font-semibold">Academy</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <a className="btn btn-quiet" href="/academy" target="_blank" rel="noopener noreferrer">Open /academy</a>
          {tab !== "starter" && <button className="btn btn-primary" onClick={() => setEdit({ kind: newKind, rec: null })}>{tab === "lab" ? "New scenario" : tab === "questions" ? "New question" : "New lesson"}</button>}
        </div>
      </div>
      <div role="tablist" aria-label="Academy" className="mt-5 flex overflow-x-auto border-b border-line">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => router.push(k === "lessons" ? "/app/academy" : `/app/academy?tab=${k}`)} className={`shrink-0 border-b-2 px-4 py-2 text-sm ${tab === k ? "border-signal font-semibold text-ink" : "border-transparent text-ink-muted"}`}>{l}</button>)}
      </div>
      <div className="mt-5" role="tabpanel">
        {error ? <p role="alert" className="glass-card p-4 text-danger-ink">Could not load: {errText(error)}</p>
          : loading ? <div className="skeleton h-72" />
          : tab === "starter" ? <Starter lessons={lessons.data!} scenarios={scenarios.data!} questions={questions.data!} />
          : tab === "lab" ? <div className="grid gap-3"><div className="flex justify-end"><PublishAll entity="lab-scenarios" drafts={S.filter((r) => !isPublic(r))} label="scenarios" /></div>
              <Rows entity="lab-scenarios" items={S} title={(r) => r.title} meta={(r) => `${LEVEL_LABEL[r.level as keyof typeof LEVEL_LABEL]} · ${(r.services ?? []).join(", ")} · ${(r.rootCauses ?? []).length} causes`} onEdit={(r) => setEdit({ kind: "lab-scenarios", rec: r })} href={(r) => `/academy/lab/${r.slug}`} /></div>
          : tab === "questions" ? <div className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><label className="sr-only" htmlFor="q-filter">Filter</label><input id="q-filter" className="field max-w-xs" placeholder="Filter by service, tag or text" value={filter} onChange={(e) => setFilter(e.target.value)} /><PublishAll entity="quiz-questions" drafts={Q.filter((r) => !isPublic(r))} label="questions" /></div>
              <Rows entity="quiz-questions" items={Q} title={(r) => r.prompt} meta={(r) => `${KIND_LABEL[r.kind as keyof typeof KIND_LABEL]} · ${r.service} · ${LEVEL_LABEL[r.difficulty as keyof typeof LEVEL_LABEL]}${(r.certifications ?? []).length ? ` · ${(r.certifications as string[]).map((c) => c.toUpperCase()).join(", ")}` : ""}`} onEdit={(r) => setEdit({ kind: "quiz-questions", rec: r })} /></div>
          : <div className="grid gap-3"><div className="flex justify-end"><PublishAll entity="academy-lessons" drafts={L.filter((r) => !isPublic(r))} label="lessons" /></div>
              <Rows entity="academy-lessons" items={L} title={(r) => r.title} meta={(r) => `${DOMAIN_LABEL[r.domain as keyof typeof DOMAIN_LABEL]} · ${LEVEL_LABEL[r.level as keyof typeof LEVEL_LABEL]} · ${(r.sections ?? []).length} sections`} onEdit={(r) => setEdit({ kind: "academy-lessons", rec: r })} href={(r) => `/academy/${r.slug}`} /></div>}
      </div>
      <p className="mt-6 text-xs text-ink-faint">Everything starts private. Public items are checked for secrets on every save. Learners&apos; progress stays in their own browser until learner accounts arrive.</p>
      <Dialog open={!!edit} onClose={() => setEdit(null)} wide title={edit ? `${edit.rec ? "Edit" : "New"} ${edit.kind === "academy-lessons" ? "lesson" : edit.kind === "lab-scenarios" ? "scenario" : "question"}` : ""}>
        {edit?.kind === "academy-lessons" && <LessonForm key={edit.rec?.id ?? "new"} rec={edit.rec} onClose={() => setEdit(null)} />}
        {edit?.kind === "lab-scenarios" && <ScenarioForm key={edit.rec?.id ?? "new"} rec={edit.rec} onClose={() => setEdit(null)} />}
        {edit?.kind === "quiz-questions" && <QuestionForm key={edit.rec?.id ?? "new"} rec={edit.rec} onClose={() => setEdit(null)} />}
      </Dialog>
    </div>
  );
}
