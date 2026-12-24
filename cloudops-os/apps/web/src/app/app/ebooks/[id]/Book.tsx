"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CERT_OUTLINES, CHAPTER_KINDS, CHAPTER_KIND_LABEL, COVER_STYLES, EBOOK_STATUSES, EBOOK_STATUS_LABEL, EXAM_CHECK_DAYS,
  bookStats, claimIssues, effectivePrice, nextVersion, type ChapterKind, type EbookStatus,
} from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";
import { Prose } from "@/components/academy/Prose";
import { coverDataUrl } from "@/lib/ebooks/cover";
import { isPublic } from "../Ebooks";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const TABS = [["details", "Details"], ["chapters", "Chapters"], ["releases", "Releases"], ["export", "Export"]] as const;
const lab = "mb-1 block text-sm text-ink-muted";
const LETTERS = "ABCDEFGH";
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const num = (s: string) => (s.trim() === "" ? undefined : Math.max(0, Math.round(Number(s))));

/* ------------------------------------------------------------------ */
/* Details                                                             */
/* ------------------------------------------------------------------ */

function Details({ book }: { book: Rec }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<Record<string, string>>(() => ({
    title: book.title ?? "", subtitle: book.subtitle ?? "", slug: book.slug ?? "", cert: book.cert ?? "other", certName: book.certName ?? "", examCode: book.examCode ?? "",
    examGuideUrl: book.examGuideUrl ?? "", examCheckedAt: book.examCheckedAt ?? "", authorName: book.authorName ?? "", authorBio: book.authorBio ?? "", description: book.description ?? "",
    status: book.status ?? "draft", priceInr: book.priceInr != null ? String(book.priceInr) : "", priceUsd: book.priceUsd != null ? String(book.priceUsd / 100) : "",
    discountPercent: book.discountPercent != null ? String(book.discountPercent) : "", discountEnds: book.discountEnds ?? "",
    style: book.cover?.style ?? "band", accent: book.cover?.accent ?? "#3FB950", background: book.cover?.background ?? "#0D1117",
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const pickCert = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const o = CERT_OUTLINES.find((x) => x.key === e.target.value);
    setF((x) => ({ ...x, cert: e.target.value, ...(o ? { certName: o.name, examCode: o.examCode, examGuideUrl: o.guideUrl } : {}) }));
  };
  const wording = claimIssues([f.title, f.subtitle, f.description, f.authorBio].join(" "));
  const stale = f.examCheckedAt && (Date.now() - new Date(`${f.examCheckedAt}T00:00:00Z`).getTime()) / 864e5 > EXAM_CHECK_DAYS;
  const cover = { title: f.title || "Untitled", subtitle: f.subtitle, examCode: f.examCode, certName: f.certName, authorName: f.authorName, cover: { style: f.style, accent: f.accent, background: f.background } };
  const inr = num(f.priceInr), usd = f.priceUsd.trim() ? Math.round(Number(f.priceUsd) * 100) : undefined, disc = num(f.discountPercent);

  const save = async (e?: React.FormEvent, extra: Record<string, unknown> = {}) => {
    e?.preventDefault();
    if (!f.title.trim()) return setErr("Add a title.");
    setBusy(true); setErr(null);
    try {
      const fresh = await api.get("ebooks", book.id);
      await api.update("ebooks", fresh, {
        title: f.title.trim(), subtitle: f.subtitle || undefined, slug: f.slug.trim(), cert: f.cert, certName: f.certName || undefined, examCode: f.examCode || undefined,
        examGuideUrl: f.examGuideUrl || undefined, examCheckedAt: f.examCheckedAt || undefined, authorName: f.authorName || undefined, authorBio: f.authorBio || undefined,
        description: f.description || undefined, status: f.status, priceInr: inr, priceUsd: usd, discountPercent: disc || undefined, discountEnds: f.discountEnds || undefined,
        cover: { style: f.style, accent: f.accent, background: f.background }, ...extra,
      });
      await qc.invalidateQueries({ queryKey: ["ebook", book.id] }); await qc.invalidateQueries({ queryKey: ["ebooks"] });
      toast({ kind: "ok", text: "Saved." });
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const storeToggle = async () => {
    try { await api.setVisibility("ebooks", book.id, isPublic(book) ? "private" : "public"); await qc.invalidateQueries({ queryKey: ["ebook", book.id] }); toast({ kind: "ok", text: isPublic(book) ? "Removed from the store." : "Shown in the store as coming soon." }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const field = (k: string, label: string, type = "text", extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><label htmlFor={`b-${k}`} className={lab}>{label}</label><input id={`b-${k}`} type={type} className="field" value={f[k]} onChange={set(k)} {...extra} /></div>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <form onSubmit={save} noValidate className="grid content-start gap-4">
        <section className="glass-card grid gap-3 p-4">
          <h2 className="font-semibold">Book</h2>
          <div className="grid gap-3 md:grid-cols-2">{field("title", "Title")}{field("subtitle", "Subtitle")}</div>
          <div className="grid gap-3 md:grid-cols-3">
            {field("slug", "Store address")}
            <div><label htmlFor="b-status" className={lab}>Status</label><select id="b-status" className="field" value={f.status} onChange={set("status")}>{EBOOK_STATUSES.map((s) => <option key={s} value={s}>{EBOOK_STATUS_LABEL[s]}</option>)}</select></div>
            {field("authorName", "Author")}
          </div>
          <div><label htmlFor="b-description" className={lab}>Description (store page)</label><textarea id="b-description" rows={4} className="field" value={f.description} onChange={set("description")} /></div>
          <div><label htmlFor="b-authorBio" className={lab}>Author information</label><textarea id="b-authorBio" rows={2} className="field" value={f.authorBio} onChange={set("authorBio")} /></div>
          {wording.length > 0 && <p role="alert" className="text-sm text-danger-ink">{wording.join(" ")} The store can&apos;t promise a pass or suggest AWS endorses the book.</p>}
        </section>
        <section className="glass-card grid gap-3 p-4">
          <h2 className="font-semibold">Exam</h2>
          <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
            <div><label htmlFor="b-cert" className={lab}>Certification</label><select id="b-cert" className="field" value={f.cert} onChange={pickCert}>{CERT_OUTLINES.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}<option value="other">Other</option></select></div>
            {field("examCode", "Exam version")}
          </div>
          {field("certName", "Certification name as printed")}
          {field("examGuideUrl", "Official exam guide link", "url")}
          <div className="flex flex-wrap items-end gap-3">
            {field("examCheckedAt", "Exam guide last checked", "date")}
            <button type="button" className="btn btn-quiet" onClick={() => setF((x) => ({ ...x, examCheckedAt: today() }))}>I checked it today</button>
            <a className="btn btn-quiet" href={f.examGuideUrl || "https://aws.amazon.com/certification/"} target="_blank" rel="noopener noreferrer">Open exam guide</a>
          </div>
          <p className={`text-xs ${stale || !f.examCheckedAt ? "text-warn" : "text-ink-faint"}`}>AWS revises exams (DVA-C03 replaced DVA-C02 on 1 Dec 2026). The store needs a check within the last {EXAM_CHECK_DAYS} days.</p>
        </section>
        <section className="glass-card grid gap-3 p-4">
          <h2 className="font-semibold">Pricing <span className="text-sm font-normal text-ink-muted">shown as planned prices until the store opens</span></h2>
          <div className="grid gap-3 md:grid-cols-4">
            {field("priceInr", "Price ₹", "number", { min: 0, step: 1 })}
            {field("priceUsd", "Price $", "number", { min: 0, step: 0.01 })}
            {field("discountPercent", "Discount %", "number", { min: 0, max: 90 })}
            {field("discountEnds", "Discount ends", "date")}
          </div>
          {(inr != null || usd != null) && <p className="text-sm text-ink-muted">With discount: {inr != null ? `₹${effectivePrice(inr, disc, f.discountEnds || undefined)}` : ""}{inr != null && usd != null ? " · " : ""}{usd != null ? `$${(effectivePrice(usd, disc, f.discountEnds || undefined)! / 100).toFixed(2)}` : ""}</p>}
        </section>
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        <div className="flex justify-end"><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save details"}</button></div>
      </form>
      <aside className="grid content-start gap-4">
        <section className="glass-card grid gap-3 p-4">
          <h2 className="font-semibold">Cover</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={coverDataUrl(cover)} alt="Cover preview" className="w-full rounded-[8px] shadow" />
          <div role="group" aria-label="Cover style" className="flex gap-2">{COVER_STYLES.map((s) => <button key={s} type="button" aria-pressed={f.style === s} onClick={() => setF((x) => ({ ...x, style: s }))} className={`flex-1 rounded-full border px-3 py-1.5 text-sm capitalize ${f.style === s ? "border-ink bg-ink font-semibold text-on-ink" : "border-line-strong text-ink-muted"}`}>{s}</button>)}</div>
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="b-accent" className={lab}>Accent</label><input id="b-accent" type="color" className="h-[42px] w-full rounded-[8px] border border-line" value={f.accent} onChange={set("accent")} /></div>
            <div><label htmlFor="b-bg" className={lab}>Background</label><input id="b-bg" type="color" className="h-[42px] w-full rounded-[8px] border border-line" value={f.background} onChange={set("background")} /></div>
          </div>
          <p className="text-xs text-ink-faint">Save details to keep cover changes.</p>
        </section>
        <section className="glass-card grid gap-2 p-4">
          <h2 className="font-semibold">Store</h2>
          <p className="text-sm text-ink-muted">{isPublic(book) ? "Listed as coming soon, with any free sample chapters." : "Private. To list it: status Ready, exam guide checked, no promises of passing."}</p>
          <button className="btn btn-quiet" onClick={storeToggle}>{isPublic(book) ? "Remove from store" : "Show in store (coming soon)"}</button>
          {isPublic(book) && <a className="text-sm underline" href={`/store/${book.slug}`} target="_blank" rel="noopener noreferrer">View store page</a>}
        </section>
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Chapters                                                            */
/* ------------------------------------------------------------------ */

type Q = { prompt: string; options: Array<{ text: string; correct: boolean }>; explanation: string; domain?: string };

function ChapterForm({ book, rec, nextOrder, onClose }: { book: Rec; rec: Rec | null; nextOrder: number; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ title: rec?.title ?? "", kind: rec?.kind ?? "chapter", domain: rec?.domain ?? "", status: rec?.status ?? "draft", body: rec?.body ?? "" });
  const [qs, setQs] = useState<Q[]>(rec?.questions ?? []);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const setQ = (i: number, patch: Partial<Q>) => setQs((x) => x.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const domains = CERT_OUTLINES.find((o) => o.examCode === book.examCode)?.domains.map(([d]) => d) ?? [];
  const withQuestions = ["questions", "mock", "scenario"].includes(f.kind) || qs.length > 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.title.trim()) return setErr("Add a chapter title.");
    const clean = qs.map((q) => ({ ...q, options: q.options.filter((o) => o.text.trim()) })).filter((q) => q.prompt.trim());
    const bad = clean.findIndex((q) => q.options.length < 2 || !q.options.some((o) => o.correct));
    if (bad >= 0) return setErr(`Question ${bad + 1} needs at least two options and a correct answer.`);
    setBusy(true); setErr(null);
    try {
      const data = { ebookId: book.id, title: f.title.trim(), kind: f.kind, domain: f.domain || undefined, status: f.status, body: f.body, questions: clean };
      if (rec) { const fresh = await api.get("ebook-chapters", rec.id); await api.update("ebook-chapters", fresh, data); }
      else await api.create("ebook-chapters", { ...data, order: nextOrder });
      await qc.invalidateQueries({ queryKey: ["chapters", book.id] });
      toast({ kind: "ok", text: "Chapter saved." }); onClose();
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!rec) return;
    try { await api.remove("ebook-chapters", rec.id); await qc.invalidateQueries({ queryKey: ["chapters", book.id] }); toast({ kind: "info", text: "Chapter deleted." }); onClose(); }
    catch (x) { setErr(errText(x)); }
  };

  return (
    <form onSubmit={save} noValidate className="grid gap-3">
      <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <div><label htmlFor="c-title" className={lab}>Title</label><input id="c-title" className="field" value={f.title} onChange={set("title")} /></div>
        <div><label htmlFor="c-kind" className={lab}>Type</label><select id="c-kind" className="field" value={f.kind} onChange={set("kind")}>{CHAPTER_KINDS.map((k) => <option key={k} value={k}>{CHAPTER_KIND_LABEL[k]}</option>)}</select></div>
        <div><label htmlFor="c-status" className={lab}>Status</label><select id="c-status" className="field" value={f.status} onChange={set("status")}><option value="draft">Draft</option><option value="review">In review</option><option value="final">Final</option></select></div>
      </div>
      <div><label htmlFor="c-domain" className={lab}>Exam domain</label>
        <input id="c-domain" className="field" list="c-domains" value={f.domain} onChange={set("domain")} placeholder="Optional" />
        <datalist id="c-domains">{domains.map((d) => <option key={d} value={d} />)}</datalist></div>
      <div>
        <div className="mb-1 flex items-center justify-between"><label htmlFor="c-body" className="text-sm text-ink-muted">Text · {words(f.body)} words</label>
          <button type="button" className="text-sm underline" onClick={() => setPreview(!preview)}>{preview ? "Edit" : "Preview"}</button></div>
        {preview ? <div className="max-h-[50vh] overflow-y-auto rounded-[8px] border border-line p-4"><Prose text={f.body} /></div>
          : <textarea id="c-body" rows={14} className="field font-mono text-[13px]" value={f.body} onChange={set("body")} />}
        <p className="mt-1 text-xs text-ink-faint">"## " heading, "- " bullets, "1. " steps, **bold**, `code`, ``` code blocks.</p>
      </div>
      {withQuestions && (
        <fieldset className="grid gap-3">
          <legend className="mb-1 font-semibold">Questions <span className="text-sm font-normal text-ink-muted">{qs.length} · answers print at the end of the chapter</span></legend>
          {qs.map((q, i) => (
            <div key={i} className="grid gap-2 rounded-[10px] border border-line p-3">
              <div className="flex items-start gap-2">
                <span className="mt-2 w-6 shrink-0 text-sm text-ink-muted">{i + 1}.</span>
                <label className="sr-only" htmlFor={`q-${i}`}>Question {i + 1}</label>
                <textarea id={`q-${i}`} rows={2} className="field" value={q.prompt} onChange={(e) => setQ(i, { prompt: e.target.value })} placeholder="Question (a blank line before the last paragraph makes the rest a scenario)" />
                <button type="button" className="btn btn-quiet px-2 text-danger-ink" aria-label={`Remove question ${i + 1}`} onClick={() => setQs((x) => x.filter((_, j) => j !== i))}>×</button>
              </div>
              {q.options.map((o, j) => (
                <div key={j} className="ml-8 flex items-center gap-2">
                  <label className="flex items-center gap-1 text-sm"><input type="checkbox" className="h-4 w-4 accent-signal" checked={o.correct} onChange={(e) => setQ(i, { options: q.options.map((x, k) => (k === j ? { ...x, correct: e.target.checked } : x)) })} />{LETTERS[j]}</label>
                  <input aria-label={`Question ${i + 1} option ${LETTERS[j]}`} className="field" value={o.text} onChange={(e) => setQ(i, { options: q.options.map((x, k) => (k === j ? { ...x, text: e.target.value } : x)) })} />
                </div>
              ))}
              <div className="ml-8 flex flex-wrap gap-2">
                <button type="button" className="btn btn-quiet text-sm" disabled={q.options.length >= 8} onClick={() => setQ(i, { options: [...q.options, { text: "", correct: false }] })}>Add option</button>
              </div>
              <div className="ml-8"><label className="sr-only" htmlFor={`qe-${i}`}>Explanation</label><textarea id={`qe-${i}`} rows={2} className="field" placeholder="Explanation: why the answer is right and the others are wrong" value={q.explanation} onChange={(e) => setQ(i, { explanation: e.target.value })} /></div>
            </div>
          ))}
          <button type="button" className="btn btn-quiet justify-self-start" disabled={qs.length >= 80} onClick={() => setQs((x) => [...x, { prompt: "", options: [{ text: "", correct: true }, { text: "", correct: false }, { text: "", correct: false }, { text: "", correct: false }], explanation: "" }])}>Add question</button>
          <p className="text-xs text-ink-faint">Write your own questions from the exam objectives. Never use real exam questions or copied material.</p>
        </fieldset>
      )}
      {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
      <div className="flex flex-wrap justify-between gap-2">
        {rec ? <button type="button" className="btn btn-quiet text-danger-ink" onClick={remove}>Delete</button> : <span />}
        <div className="flex gap-2"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save chapter"}</button></div>
      </div>
    </form>
  );
}

function Chapters({ book, chapters }: { book: Rec; chapters: Rec[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [edit, setEdit] = useState<Rec | null | "new">(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["chapters", book.id] });
  const move = async (i: number, d: -1 | 1) => {
    const a = chapters[i], b = chapters[i + d];
    if (!a || !b) return;
    try {
      const [fa, fb] = await Promise.all([api.get("ebook-chapters", a.id), api.get("ebook-chapters", b.id)]);
      const oa = fa.order === fb.order ? fa.order + d : fb.order, ob = fa.order === fb.order ? fb.order : fa.order;
      await api.update("ebook-chapters", fa, { order: oa }); await api.update("ebook-chapters", fb, { order: ob }); await refresh();
    } catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const sample = async (c: Rec) => {
    try { await api.setVisibility("ebook-chapters", c.id, isPublic(c) ? "private" : "public"); await refresh(); toast({ kind: "ok", text: isPublic(c) ? "No longer a free sample." : "Now a free sample. It is downloadable once the book is in the store." }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const stats = bookStats(chapters as never);
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">{stats.chapters} chapters · {stats.words.toLocaleString("en-IN")} words · about {stats.pagesEstimate} pages · {stats.questions} questions · {stats.final} final</p>
        <button className="btn btn-primary" onClick={() => setEdit("new")}>Add chapter</button>
      </div>
      {!chapters.length ? <p className="glass-card p-6 text-center text-ink-muted">No chapters yet.</p> : (
        <ol className="glass-card divide-y divide-line">{chapters.map((c, i) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="flex flex-col"><button className="px-1 text-xs text-ink-muted disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${c.title} up`}>▲</button><button className="px-1 text-xs text-ink-muted disabled:opacity-30" disabled={i === chapters.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${c.title} down`}>▼</button></span>
            <span className="w-6 text-sm tabular-nums text-ink-faint">{i + 1}</span>
            <button className="min-w-0 flex-1 text-left" onClick={() => setEdit(c)}>
              <span className="block truncate font-semibold">{c.title}</span>
              <span className="block truncate text-xs text-ink-muted">{CHAPTER_KIND_LABEL[c.kind as ChapterKind]}{c.domain ? ` · ${c.domain}` : ""} · {words(c.body ?? "")} words{(c.questions ?? []).length ? ` · ${c.questions.length} questions` : ""}</span>
            </button>
            <span className={`rounded-full px-2 py-0.5 text-xs ${c.status === "final" ? "bg-ok-bg text-ok-ink" : c.status === "review" ? "bg-warn-bg text-warn" : "bg-tint-strong text-ink-muted"}`}>{c.status === "final" ? "Final" : c.status === "review" ? "In review" : "Draft"}</span>
            <button className={`btn px-3 text-xs ${isPublic(c) ? "btn-primary" : "btn-quiet"}`} aria-pressed={isPublic(c)} onClick={() => sample(c)}>{isPublic(c) ? "Free sample ✓" : "Make free sample"}</button>
          </li>
        ))}</ol>
      )}
      <Dialog open={edit !== null} onClose={() => setEdit(null)} wide title={edit === "new" ? "New chapter" : "Edit chapter"}>
        {edit !== null && <ChapterForm key={edit === "new" ? "new" : edit.id} book={book} rec={edit === "new" ? null : edit} nextOrder={(chapters.at(-1)?.order ?? 0) + 10} onClose={() => setEdit(null)} />}
      </Dialog>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Releases and export                                                 */
/* ------------------------------------------------------------------ */

function Releases({ book, chapters }: { book: Rec; chapters: Rec[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const releases = useQuery({ queryKey: ["releases", book.id], queryFn: () => api.listAll("ebook-releases", { parentId: book.id }) });
  const [bump, setBump] = useState<"major" | "minor" | "patch">(book.currentVersion ? "minor" : "major");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const version = book.currentVersion ? nextVersion(book.currentVersion, bump) : bump === "major" ? "1.0.0" : "0.1.0";
  const notFinal = chapters.filter((c) => c.status !== "final").length;
  const release = async () => {
    setBusy(true);
    try {
      const stats = bookStats(chapters as never);
      const toc = chapters.map((c) => ({ title: c.title, kind: c.kind }));
      const releasedAt = new Date().toISOString();
      const statsOut = { chapters: stats.chapters, words: stats.words, questions: stats.questions, pagesEstimate: stats.pagesEstimate };
      await api.create("ebook-releases", { ebookId: book.id, version, releaseNotes: notes, releasedAt, stats: statsOut, toc });
      const fresh = await api.get("ebooks", book.id);
      await api.update("ebooks", fresh, { currentVersion: version, releasedAt, toc, stats: statsOut });
      await Promise.all([qc.invalidateQueries({ queryKey: ["releases", book.id] }), qc.invalidateQueries({ queryKey: ["ebook", book.id] })]);
      setNotes(""); toast({ kind: "ok", text: `Version ${version} recorded. The store shows its contents.` });
    } catch (x) { toast({ kind: "error", text: errText(x) }); } finally { setBusy(false); }
  };
  const list = [...(releases.data ?? [])].sort((a, b) => String(b.releasedAt).localeCompare(String(a.releasedAt)));
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="glass-card grid content-start gap-3 p-4">
        <h2 className="font-semibold">Release a version</h2>
        <p className="text-sm text-ink-muted">Current: {book.currentVersion ? `v${book.currentVersion}` : "none yet"}. A release records the contents and counts the store shows, and the notes buyers will see later.</p>
        <div role="group" aria-label="Version type" className="flex flex-wrap gap-2">
          {(["major", "minor", "patch"] as const).map((b) => <button key={b} type="button" aria-pressed={bump === b} onClick={() => setBump(b)} className={`rounded-full border px-3 py-1.5 text-sm ${bump === b ? "border-ink bg-ink font-semibold text-on-ink" : "border-line-strong text-ink-muted"}`}>{b === "major" ? "New edition" : b === "minor" ? "Content update" : "Corrections"}</button>)}
        </div>
        <p className="text-sm">Next version: <b className="font-mono">{version}</b></p>
        <div><label htmlFor="r-notes" className={lab}>What changed</label><textarea id="r-notes" rows={4} className="field" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Updated for SOA-C03; added 20 questions on networking…" /></div>
        {notFinal > 0 && <p className="text-sm text-warn">{notFinal} chapter{notFinal > 1 ? "s are" : " is"} not marked final yet.</p>}
        <button className="btn btn-primary justify-self-start" disabled={busy || !chapters.length} onClick={release}>{busy ? "Releasing…" : `Release v${version}`}</button>
      </section>
      <section className="glass-card p-4">
        <h2 className="font-semibold">Version history</h2>
        {releases.isLoading ? <div className="skeleton mt-3 h-24" /> : !list.length ? <p className="mt-2 text-sm text-ink-muted">No releases yet.</p> : (
          <ol className="mt-3 grid gap-3">{list.map((r) => (
            <li key={r.id} className="border-l-2 border-line pl-3">
              <p className="text-sm"><b className="font-mono">v{r.version}</b> <span className="text-ink-muted">· {new Date(r.releasedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · {r.stats?.chapters ?? 0} chapters · {r.stats?.questions ?? 0} questions</span></p>
              {r.releaseNotes && <p className="mt-1 whitespace-pre-line text-sm text-ink-muted">{r.releaseNotes}</p>}
            </li>
          ))}</ol>
        )}
      </section>
    </div>
  );
}

function Export({ book, chapters }: { book: Rec; chapters: Rec[] }) {
  const samples = chapters.filter(isPublic).length;
  const base = `/api/ebooks/${book.id}/export`;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="glass-card grid content-start gap-3 p-4">
        <h2 className="font-semibold">Full book</h2>
        <p className="text-sm text-ink-muted">Everything as it is now: cover, edition page with the disclaimer, contents, all {chapters.length} chapters, questions with answers at the end of each chapter. 6 × 9 inch pages.</p>
        <div className="flex flex-wrap gap-2"><a className="btn btn-primary" href={`${base}?format=pdf`}>Download PDF</a><a className="btn btn-quiet" href={`${base}?format=epub`}>Download EPUB</a></div>
      </section>
      <section className="glass-card grid content-start gap-3 p-4">
        <h2 className="font-semibold">Free sample</h2>
        <p className="text-sm text-ink-muted">{samples ? `${samples} chapter${samples > 1 ? "s" : ""} marked as free sample.` : "No chapters marked as free sample yet (Chapters tab)."} The store offers this download once the book is listed.</p>
        <div className="flex flex-wrap gap-2"><a className={`btn btn-quiet ${samples ? "" : "pointer-events-none opacity-50"}`} href={`${base}?format=pdf&sample=1`}>Sample PDF</a><a className={`btn btn-quiet ${samples ? "" : "pointer-events-none opacity-50"}`} href={`${base}?format=epub&sample=1`}>Sample EPUB</a></div>
      </section>
      <p className="text-xs text-ink-faint md:col-span-2">Paid downloads (secure, time-limited links for buyers) arrive with payments in Phase 5.</p>
    </div>
  );
}

export function Book({ id }: { id: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const tab = TABS.find(([k]) => k === params.get("tab"))?.[0] ?? "details";
  const book = useQuery({ queryKey: ["ebook", id], queryFn: () => api.get("ebooks", id) });
  const chs = useQuery({ queryKey: ["chapters", id], queryFn: () => api.listAll("ebook-chapters", { parentId: id }) });
  const chapters = useMemo(() => [...(chs.data ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), [chs.data]);
  if (book.isError) return <p role="alert" className="glass-card p-4 text-danger-ink">Could not load this book: {errText(book.error)}</p>;
  if (!book.data || !chs.data) return <div className="skeleton h-80" />;
  const b = book.data;
  return (
    <div>
      <p className="text-sm text-ink-muted"><Link href="/app/ebooks" className="underline">eBooks</Link> · {b.examCode ?? "no exam"} · {EBOOK_STATUS_LABEL[b.status as EbookStatus]} · {b.currentVersion ? `v${b.currentVersion}` : "not released"}</p>
      <h1 className="text-2xl font-semibold">{b.title}</h1>
      <div role="tablist" aria-label="Book" className="mt-5 flex overflow-x-auto border-b border-line">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => router.push(k === "details" ? `/app/ebooks/${id}` : `/app/ebooks/${id}?tab=${k}`)} className={`shrink-0 border-b-2 px-4 py-2 text-sm ${tab === k ? "border-signal font-semibold text-ink" : "border-transparent text-ink-muted"}`}>{l}{k === "chapters" ? ` ${chapters.length}` : ""}</button>)}
      </div>
      <div className="mt-5" role="tabpanel">
        {tab === "details" ? <Details key={b.version} book={b} /> : tab === "chapters" ? <Chapters book={b} chapters={chapters} /> : tab === "releases" ? <Releases book={b} chapters={chapters} /> : <Export book={b} chapters={chapters} />}
      </div>
    </div>
  );
}
