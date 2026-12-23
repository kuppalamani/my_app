"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CASE_STUDY_SECTIONS, REQUIRED_SECTIONS, projectReadiness, scanPublicText, slugify, type ScanFinding } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";
import { STATUS_LABEL, errText, useProjects } from "./shared";

type Form = {
  title: string; slug: string; tagline: string; status: string;
  awsServices: string; technologies: string; demoUrl: string; githubUrl: string;
  caseStudy: Record<string, string>;
};
const list = (s: string) => [...new Set(s.split(",").map((x) => x.trim()).filter(Boolean))].slice(0, 40);
const toForm = (p: Rec): Form => ({
  title: p.title ?? "", slug: p.slug ?? "", tagline: p.tagline ?? "", status: p.status ?? "planned",
  awsServices: (p.awsServices ?? []).join(", "), technologies: (p.caseStudy?.technologies ?? []).join(", "),
  demoUrl: p.demoUrl ?? "", githubUrl: p.githubUrl ?? "",
  caseStudy: Object.fromEntries(CASE_STUDY_SECTIONS.map((s) => [s.key, String(p.caseStudy?.[s.key] ?? "")])),
});
/** The record as it would be saved, used for saving, scanning and readiness. */
const toRecord = (f: Form) => {
  const cs: Record<string, unknown> = Object.fromEntries(Object.entries(f.caseStudy).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]));
  const tech = list(f.technologies);
  if (tech.length) cs.technologies = tech;
  return {
    title: f.title.trim(), slug: f.slug.trim(), tagline: f.tagline.trim(), status: f.status,
    awsServices: list(f.awsServices), demoUrl: f.demoUrl.trim(), githubUrl: f.githubUrl.trim(), caseStudy: cs,
  };
};
const urlOk = (u: string) => !u || /^https:\/\/\S+\.\S+/.test(u);
const SEV = { block: "text-danger-ink", warn: "text-warn" } as const;

function Findings({ findings }: { findings: ScanFinding[] }) {
  if (!findings.length) return <p className="text-sm text-ok">Nothing sensitive found.</p>;
  return (
    <ul className="grid gap-1.5 text-sm">{findings.map((f, i) => (
      <li key={i}><span className={`font-medium ${SEV[f.severity]}`}>{f.severity === "block" ? "Must remove" : "Check"}: {f.label}</span>
        <span className="block break-all text-xs text-ink-muted">“{f.match}” in {f.field.replace("caseStudy.", "").replace(/^\w/, (c) => c.toUpperCase())}</span></li>
    ))}</ul>
  );
}

function Milestones({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["project-milestones"], queryFn: () => api.listAll("project-milestones") });
  const items = (q.data ?? []).filter((m) => m.projectId === projectId).sort((a, b) => String(a.dueDate ?? "9999").localeCompare(String(b.dueDate ?? "9999")));
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["project-milestones"] });
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try { await api.create("project-milestones", { projectId, title: title.trim(), ...(due ? { dueDate: due } : {}) }); setTitle(""); setDue(""); await refresh(); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const toggle = async (m: Rec) => {
    try { await api.update("project-milestones", m, { status: m.status === "done" ? "open" : "done" }); await refresh(); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const remove = async (m: Rec) => {
    try { await api.remove("project-milestones", m.id); await refresh(); } catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  return (
    <section className="glass-panel p-5" aria-labelledby="ms-h">
      <h2 id="ms-h" className="font-display text-lg font-semibold">Milestones <span className="text-sm font-normal text-ink-muted">(private)</span></h2>
      {items.length === 0 ? <p className="mt-2 text-sm text-ink-muted">No milestones yet.</p> : (
        <ul className="mt-3 grid gap-2">{items.map((m) => (
          <li key={m.id} className="flex items-center gap-3">
            <input type="checkbox" className="h-4 w-4 shrink-0 accent-signal" checked={m.status === "done"} onChange={() => toggle(m)} aria-label={`Mark ${m.title} done`} />
            <span className={`min-w-0 flex-1 text-sm ${m.status === "done" ? "text-ink-faint line-through" : ""}`}>{m.title}{m.dueDate && <span className="ml-2 text-xs text-ink-muted">{m.dueDate}</span>}</span>
            <button className="text-xs text-ink-muted hover:text-danger-ink" onClick={() => remove(m)} aria-label={`Remove ${m.title}`}>Remove</button>
          </li>))}</ul>
      )}
      <form onSubmit={add} className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <label className="sr-only" htmlFor="ms-title">Milestone</label>
        <input id="ms-title" className="field" placeholder="Add a milestone" value={title} onChange={(e) => setTitle(e.target.value)} />
        <button className="btn btn-quiet" disabled={!title.trim()}>Add</button>
        <label className="col-span-2 flex items-center gap-2 text-xs text-ink-muted">Due <input type="date" className="field w-auto py-1 text-sm" value={due} onChange={(e) => setDue(e.target.value)} /></label>
      </form>
    </section>
  );
}

function NeverPublish({ profile }: { profile: Rec | undefined }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [text, setText] = useState("");
  useEffect(() => { setText((profile?.neverPublishTerms ?? []).join(", ")); }, [profile]);
  if (!profile) return null;
  const save = async () => {
    try { await api.update("profile", profile, { neverPublishTerms: list(text).slice(0, 100) }); await qc.invalidateQueries({ queryKey: ["profile"] }); toast({ kind: "ok", text: "Never-publish list saved." }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  return (
    <section className="glass-panel p-5" aria-labelledby="np-h">
      <h2 id="np-h" className="font-display text-lg font-semibold">Never publish</h2>
      <p className="mt-1 text-sm text-ink-muted">Customer, tenant or internal system names. You&apos;ll be warned if any appear in a project. This list is private.</p>
      <label htmlFor="np-terms" className="sr-only">Never-publish words</label>
      <textarea id="np-terms" rows={2} className="field mt-3 text-sm" placeholder="Comma separated" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="mt-2 flex justify-end"><button className="btn btn-quiet" onClick={save}>Save list</button></div>
    </section>
  );
}

function Preview({ rec }: { rec: ReturnType<typeof toRecord> }) {
  const cs = rec.caseStudy as Record<string, unknown>;
  const tech = [...rec.awsServices, ...((cs.technologies as string[] | undefined) ?? [])].filter((v, i, a) => a.indexOf(v) === i);
  return (
    <div className="max-h-[70vh] overflow-y-auto pr-1">
      <h3 className="font-display text-3xl font-semibold">{rec.title}</h3>
      <p className="mt-2 text-ink-muted">{rec.tagline || <span className="text-warn">No tagline</span>}</p>
      {tech.length > 0 && <p className="mt-2 text-sm text-ink-faint">Built with {tech.join(", ")}</p>}
      <div className="mt-6 grid gap-5">{CASE_STUDY_SECTIONS.filter((s) => cs[s.key]).map((s) => (
        <section key={s.key}><h4 className="font-semibold text-violet">{s.label}</h4><p className="mt-1 whitespace-pre-wrap text-sm text-ink-muted">{String(cs[s.key])}</p></section>
      ))}</div>
    </div>
  );
}

export function ProjectEditor({ id }: { id: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const router = useRouter();
  const project = useQuery({ queryKey: ["project", id], queryFn: () => api.get("projects", id) });
  const all = useProjects();
  const profileQ = useQuery({ queryKey: ["profile"], queryFn: () => api.list("profile", { limit: "1" }) });
  const profile = profileQ.data?.items[0];
  const [f, setF] = useState<Form | null>(null);
  const [base, setBase] = useState<string>("");
  const [slugTouched, setSlugTouched] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [ack, setAck] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!project.data) return;
    const form = toForm(project.data);
    setF(form); setBase(JSON.stringify(toRecord(form)));
    setSlugTouched(project.data.visibility === "public" || project.data.slug !== slugify(project.data.title ?? ""));
  }, [project.data]);

  const rec = useMemo(() => (f ? toRecord(f) : null), [f]);
  const dirty = !!rec && JSON.stringify(rec) !== base;
  const terms = useMemo(() => (profile?.neverPublishTerms as string[] | undefined) ?? [], [profile]);
  const findings = useMemo(() => (rec ? scanPublicText(rec, ["title", "tagline", "caseStudy", "demoUrl", "githubUrl"], terms) : []), [rec, terms]);
  const blocks = findings.filter((x) => x.severity === "block");
  const readiness = rec ? projectReadiness(rec) : null;
  const slugClash = !!rec && (all.data ?? []).some((p) => p.id !== id && p.slug === rec.slug);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (project.isError) return (
    <div className="glass-card p-6"><p role="alert" className="text-danger-ink">This project could not load: {errText(project.error)}</p><Link href="/app/projects" className="btn btn-quiet mt-4">Back to projects</Link></div>
  );
  if (!f || !rec || !project.data) return <div className="skeleton h-96" />;
  const p = project.data;
  const isPublic = p.visibility === "public";
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => (x ? { ...x, [k]: v } : x));
  const setTitle = (v: string) => setF((x) => (x ? { ...x, title: v, slug: slugTouched ? x.slug : slugify(v) } : x));
  const setSection = (k: string, v: string) => setF((x) => (x ? { ...x, caseStudy: { ...x.caseStudy, [k]: v } } : x));

  const validate = () => {
    if (!rec.title) return "Give the project a name.";
    if (!/^[a-z0-9-]+$/.test(rec.slug)) return "The address can only use lowercase letters, numbers and hyphens.";
    if (slugClash) return `Another project already uses /projects/${rec.slug}.`;
    if (!urlOk(rec.demoUrl) || !urlOk(rec.githubUrl)) return "Links must start with https://";
    if (isPublic && blocks.length) return "This project is public, so remove the items marked “Must remove” first.";
    return null;
  };
  const save = async (): Promise<Rec | null> => {
    const v = validate();
    if (v) { setErr(v); return null; }
    setBusy(true); setErr(null);
    try {
      const updated = await api.update("projects", p, rec);
      qc.setQueryData(["project", id], updated);
      await qc.invalidateQueries({ queryKey: ["projects"] });
      toast({ kind: "ok", text: isPublic ? "Saved. Your portfolio updates within a few minutes." : "Saved." });
      return updated;
    } catch (x) {
      const m = errText(x);
      setErr(/version|changed|412|conflict/i.test(m) ? "This project was changed somewhere else. Reload the page to get the latest version, then redo your edit." : m);
      return null;
    } finally { setBusy(false); }
  };

  const publish = async () => {
    let current: Rec | null = p;
    if (dirty) current = await save();
    if (!current) { setPublishing(false); return; }
    setBusy(true);
    try {
      await api.setVisibility("projects", id, "public");
      await Promise.all([qc.invalidateQueries({ queryKey: ["project", id] }), qc.invalidateQueries({ queryKey: ["projects"] }), qc.invalidateQueries({ queryKey: ["preview"] })]);
      toast({ kind: "ok", text: "Published. It's on your portfolio within a few minutes." });
      setPublishing(false); setAck(false);
    } catch (x) { setErr(errText(x)); setPublishing(false); } finally { setBusy(false); }
  };
  const unpublish = async () => {
    try { await api.setVisibility("projects", id, "private"); await Promise.all([qc.invalidateQueries({ queryKey: ["project", id] }), qc.invalidateQueries({ queryKey: ["projects"] })]); toast({ kind: "info", text: "Removed from your portfolio." }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const archive = async () => {
    try { await api.archive("projects", id, !p.archived); await Promise.all([qc.invalidateQueries({ queryKey: ["project", id] }), qc.invalidateQueries({ queryKey: ["projects"] })]); toast({ kind: "info", text: p.archived ? "Project restored." : "Project archived. It's hidden from your portfolio." }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const remove = async () => {
    try { await api.remove("projects", id); await qc.invalidateQueries({ queryKey: ["projects"] }); toast({ kind: "info", text: `Deleted “${p.title}”.` }); router.push("/app/projects"); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };

  return (
    <div>
      <Link href="/app/projects" className="text-sm text-ink-muted hover:text-ink">← All projects</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm">{isPublic ? <span className="text-signal">On your portfolio</span> : <span className="text-ink-muted">Private</span>}{p.archived && <span className="text-ink-faint"> · Archived</span>}</p>
          <h1 className="break-words text-4xl font-semibold">{rec.title || "Untitled project"}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-quiet" onClick={() => setPreviewing(true)}>Preview</button>
          {isPublic ? <button className="btn btn-quiet" onClick={unpublish}>Make private</button> : <button className="btn btn-accent" onClick={() => { setAck(false); setPublishing(true); }}>Publish</button>}
        </div>
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid content-start gap-4">
          <section className="glass-panel grid gap-4 p-5" aria-labelledby="basics-h">
            <h2 id="basics-h" className="font-display text-lg font-semibold">Basics</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><label htmlFor="pe-title" className="mb-1 block text-sm text-ink-muted">Name</label><input id="pe-title" className="field" value={f.title} onChange={(e) => setTitle(e.target.value)} /></div>
              <div>
                <label htmlFor="pe-slug" className="mb-1 block text-sm text-ink-muted">Page address</label>
                <div className="flex items-center gap-1"><span className="text-sm text-ink-faint">/projects/</span><input id="pe-slug" className="field" value={f.slug} onChange={(e) => { setSlugTouched(true); set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-")); }} /></div>
                {slugClash && <p className="mt-1 text-xs text-danger-ink">Another project uses this address.</p>}
                {isPublic && rec.slug !== p.slug && <p className="mt-1 text-xs text-warn">Changing a published address breaks links you&apos;ve already shared.</p>}
              </div>
              <div><label htmlFor="pe-status" className="mb-1 block text-sm text-ink-muted">Status</label>
                <select id="pe-status" className="field" value={f.status} onChange={(e) => set("status", e.target.value)}>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              <div className="sm:col-span-2">
                <label htmlFor="pe-tag" className="mb-1 block text-sm text-ink-muted">Tagline <span className="text-ink-faint">(shown on the portfolio card)</span></label>
                <input id="pe-tag" className="field" maxLength={240} placeholder="One sentence: what it does and for whom" value={f.tagline} onChange={(e) => set("tagline", e.target.value)} />
                <p className="mt-1 text-right text-xs text-ink-faint">{f.tagline.length}/240</p>
              </div>
              <div><label htmlFor="pe-aws" className="mb-1 block text-sm text-ink-muted">AWS services</label><input id="pe-aws" className="field" placeholder="Lambda, S3, CloudWatch" value={f.awsServices} onChange={(e) => set("awsServices", e.target.value)} /></div>
              <div><label htmlFor="pe-tech" className="mb-1 block text-sm text-ink-muted">Other tools</label><input id="pe-tech" className="field" placeholder="Python, Boto3, Grafana" value={f.technologies} onChange={(e) => set("technologies", e.target.value)} /></div>
              <div><label htmlFor="pe-demo" className="mb-1 block text-sm text-ink-muted">Demo link</label><input id="pe-demo" className="field" inputMode="url" placeholder="https://" value={f.demoUrl} onChange={(e) => set("demoUrl", e.target.value)} /></div>
              <div><label htmlFor="pe-gh" className="mb-1 block text-sm text-ink-muted">Code link</label><input id="pe-gh" className="field" inputMode="url" placeholder="https://github.com/…" value={f.githubUrl} onChange={(e) => set("githubUrl", e.target.value)} /></div>
            </div>
          </section>

          <section className="glass-panel grid gap-5 p-5" aria-labelledby="cs-h">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="cs-h" className="font-display text-lg font-semibold">Case study</h2>
              <p className="text-sm text-ink-muted">{readiness!.filled} of {readiness!.total} sections · Problem, Architecture and Outcome are needed to publish</p>
            </div>
            {CASE_STUDY_SECTIONS.map((s) => {
              const needed = (REQUIRED_SECTIONS as readonly string[]).includes(s.key);
              const v = f.caseStudy[s.key] ?? "";
              return (
                <div key={s.key}>
                  <label htmlFor={`cs-${s.key}`} className="mb-1 flex justify-between gap-2 text-sm">
                    <span className="font-medium">{s.label}{needed && !v.trim() && <span className="ml-2 text-xs font-normal text-warn">Needed to publish</span>}</span>
                    <span className="text-xs text-ink-faint">{v.length ? `${v.length} characters` : ""}</span>
                  </label>
                  <textarea id={`cs-${s.key}`} rows={v.length > 300 ? 6 : 3} className="field" placeholder={s.prompt} value={v} maxLength={20000} onChange={(e) => setSection(s.key, e.target.value)} />
                </div>
              );
            })}
          </section>

          <section className="glass-panel flex flex-wrap items-center justify-between gap-3 p-5" aria-label="Archive or delete">
            <p className="text-sm text-ink-muted">Archive hides it from your portfolio and this list. Delete removes it and its milestones.</p>
            <div className="flex gap-2">
              <button className="btn btn-quiet" onClick={archive}>{p.archived ? "Restore" : "Archive"}</button>
              <button className="btn btn-danger" onClick={() => setDeleting(true)}>Delete</button>
            </div>
          </section>
        </div>

        <aside className="grid content-start gap-4">
          <section className="glass-panel p-5" aria-labelledby="chk-h">
            <h2 id="chk-h" className="font-display text-lg font-semibold">Before it goes public</h2>
            <ul className="mt-3 grid gap-1 text-sm">
              {[["tagline", "Tagline"], ...REQUIRED_SECTIONS.map((k) => [k, CASE_STUDY_SECTIONS.find((s) => s.key === k)!.label])].map(([k, l]) => {
                const ok = !readiness!.missing.includes(k!);
                return <li key={k} className={ok ? "text-ok" : "text-warn"}>{ok ? "✓" : "○"} {l}</li>;
              })}
            </ul>
            <h3 className="mt-4 text-sm font-semibold">Sensitive details</h3>
            <div className="mt-2"><Findings findings={findings} /></div>
          </section>
          <Milestones projectId={id} />
          <NeverPublish profile={profile} />
        </aside>
      </div>

      <div className="sticky bottom-3 z-30 mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-line-strong bg-midnight/95 px-4 py-3 backdrop-blur" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
        <button className="btn btn-primary" disabled={busy || !dirty} onClick={save}>{busy ? "Saving…" : "Save"}</button>
        {err ? <p role="alert" className="text-sm text-danger-ink">{err}</p> : <p className="text-sm text-ink-muted" aria-live="polite">{dirty ? "Unsaved changes" : "All changes saved"}</p>}
      </div>

      <Dialog open={previewing} onClose={() => setPreviewing(false)} title="How recruiters will see it">
        <Preview rec={rec} />
      </Dialog>

      <Dialog open={publishing} onClose={() => setPublishing(false)} title="Publish to your portfolio?">
        <div className="grid gap-4">
          {!readiness!.ready ? (
            <p className="text-sm text-warn">Add {readiness!.missing.map((k) => (k === "tagline" ? "a tagline" : CASE_STUDY_SECTIONS.find((s) => s.key === k)!.label)).join(", ")} first. Those make the case study readable.</p>
          ) : blocks.length ? (
            <><p className="text-sm text-danger-ink">Remove these before publishing:</p><Findings findings={blocks} /></>
          ) : (
            <>
              <p className="text-sm text-ink-muted">“{rec.title}” and its case study will be visible to anyone at /projects/{rec.slug}. Milestones stay private.</p>
              {findings.length > 0 && (
                <div className="rounded-xl border border-warn-line p-3">
                  <Findings findings={findings} />
                  <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-signal" checked={ack} onChange={(e) => setAck(e.target.checked)} />I&apos;ve checked these and they&apos;re safe to show publicly.</label>
                </div>
              )}
            </>
          )}
          <div className="flex justify-end gap-2">
            <button className="btn btn-quiet" onClick={() => setPublishing(false)}>Cancel</button>
            <button className="btn btn-accent" disabled={busy || !readiness!.ready || blocks.length > 0 || (findings.length > 0 && !ack)} onClick={publish}>{busy ? "Publishing…" : dirty ? "Save and publish" : "Publish"}</button>
          </div>
        </div>
      </Dialog>

      <Dialog open={deleting} onClose={() => setDeleting(false)} title="Delete this project?">
        <p className="text-sm text-ink-muted">“{p.title}” and its milestones will be removed{isPublic ? ", and its page taken off your portfolio" : ""}. This can&apos;t be undone. Archive it instead if you might want it back.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn btn-quiet" onClick={() => setDeleting(false)}>Cancel</button>
          <button className="btn btn-danger" onClick={() => { setDeleting(false); void remove(); }}>Delete</button>
        </div>
      </Dialog>
    </div>
  );
}
