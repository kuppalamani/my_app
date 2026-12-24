"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BRAND_CATEGORIES, BRAND_PLATFORMS, BRAND_SETUP, CATEGORY_LABEL, CONTENT_STAGES, CONTENT_STAGE_LABEL, PLATFORM_LABEL,
  contentItemIssues, parseHashtags, type BrandName, type ContentStageKey,
} from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const TABS = [["board", "Board"], ["calendar", "Calendar"], ["list", "List"], ["analytics", "Analytics"], ["setup", "Setup"]] as const;
const DEFAULT_BRANDS: Record<BrandName, { name: string; tagline: string; accent: string }> = {
  kids: { name: "Kids Studio", tagline: "Short, kind stories and fun facts for curious kids.", accent: "#F59E0B" },
  cloud: { name: "Cloud Engineering", tagline: "Real cloud operations, explained from the on-call seat.", accent: "#3FB950" },
};
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const fmt = (d?: string) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : "");
const isPublic = (r: Rec) => r.visibility === "public" && !!r.visibilityApprovedAt;
const n = (x: unknown) => (typeof x === "number" ? x : 0);
const compact = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${(x / 1e3).toFixed(1)}k` : String(x));
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

function useBrandData() {
  const qc = useQueryClient();
  const brands = useQuery({ queryKey: ["brands"], queryFn: () => api.listAll("brands") });
  const items = useQuery({ queryKey: ["content-items"], queryFn: () => api.listAll("content-items") });
  const seeding = useRef(false);
  // Both brands always exist, with editable working names, so the pipeline works from day one.
  useEffect(() => {
    if (!brands.data || seeding.current) return;
    const missing = (["kids", "cloud"] as const).filter((k) => !brands.data.some((b) => b.key === k));
    if (!missing.length) return;
    seeding.current = true;
    Promise.all(missing.map((k) => api.create("brands", { key: k, ...DEFAULT_BRANDS[k] })))
      .then(() => qc.invalidateQueries({ queryKey: ["brands"] })).catch(() => { seeding.current = false; });
  }, [brands.data, qc]);
  return { brands, items };
}

/* ------------------------------------------------------------------ */
/* Content dialog                                                      */
/* ------------------------------------------------------------------ */

type Draft = Record<string, string>;
const FIELDS = ["title", "platform", "category", "stage", "description", "research", "script", "aiPrompt", "thumbnailUrl", "videoUrl", "caption", "hashtags", "publishDate", "publishedUrl", "improvements", "notes", "views", "likes", "comments", "shares"] as const;
const blank = (brand: BrandName, stage: ContentStageKey = "idea"): Draft => ({ title: "", platform: BRAND_PLATFORMS[brand][0]!, category: BRAND_CATEGORIES[brand][0]!, stage, description: "", research: "", script: "", aiPrompt: "", thumbnailUrl: "", videoUrl: "", caption: "", hashtags: "", publishDate: "", publishedUrl: "", improvements: "", notes: "", views: "", likes: "", comments: "", shares: "" });
const toDraft = (r: Rec): Draft => {
  const d = blank(r.brand);
  for (const k of FIELDS) if (typeof r[k] === "string") d[k] = r[k];
  d.hashtags = (r.hashtags ?? []).map((t: string) => `#${t}`).join(" ");
  for (const k of ["views", "likes", "comments", "shares"]) d[k] = r.metrics?.[k] != null ? String(r.metrics[k]) : "";
  return d;
};
function toRecord(brand: BrandName, f: Draft) {
  const out: Record<string, unknown> = { brand, title: f.title!.trim(), platform: f.platform, category: f.category, stage: f.stage, hashtags: parseHashtags(f.hashtags ?? "") };
  for (const k of ["description", "research", "script", "aiPrompt", "thumbnailUrl", "videoUrl", "caption", "publishDate", "publishedUrl", "improvements", "notes"] as const) out[k] = f[k]?.trim() ? f[k]!.trim() : undefined;
  const metrics: Record<string, number> = {};
  for (const k of ["views", "likes", "comments", "shares"]) if (f[k]?.trim() && Number.isFinite(Number(f[k]))) metrics[k] = Math.max(0, Math.round(Number(f[k])));
  out.metrics = metrics;
  return out;
}

function ItemDialog({ open, brand, brandName, rec, seed, onClose }: { open: boolean; brand: BrandName; brandName: string; rec: Rec | null; seed: Draft | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<Draft>(seed ?? blank(brand));
  const [pub, setPub] = useState(false);
  const [last, setLast] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (seed !== last) { setLast(seed); if (seed) { setF(seed); setPub(rec ? isPublic(rec) : false); setErr(null); } }
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const published = f.stage === "published" || f.stage === "analysis";
  const pageName = brand === "kids" ? "/kids" : "/cloud";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.title?.trim()) return setErr("Give it a working title.");
    const data = toRecord(brand, f);
    const issues = contentItemIssues(data as never);
    if (pub && !published) issues.push("Move it to Published before showing it on the public page.");
    if (issues.length) return setErr(issues.join(" "));
    setBusy(true); setErr(null);
    try {
      // Hide first if it is leaving the public page, so a failed save never leaves it showing.
      if (rec && isPublic(rec) && !pub) await api.setVisibility("content-items", rec.id, "private");
      const fresh = rec ? await api.get("content-items", rec.id) : null;
      const saved = fresh ? await api.update("content-items", fresh, data) : await api.create("content-items", data);
      if (pub && !isPublic(saved)) await api.setVisibility("content-items", saved.id, "public");
      await qc.invalidateQueries({ queryKey: ["content-items"] });
      toast({ kind: "ok", text: pub && !(rec && isPublic(rec)) ? `Saved and shown on ${pageName}.` : "Saved." });
      onClose();
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!rec) return;
    try { await api.remove("content-items", rec.id); await qc.invalidateQueries({ queryKey: ["content-items"] }); toast({ kind: "info", text: "Deleted." }); onClose(); }
    catch (x) { setErr(errText(x)); }
  };
  const area = (k: string, label: string, rows = 3, hint?: string) => (
    <div><label htmlFor={`ci-${k}`} className="mb-1 block text-sm text-ink-muted">{label}</label><textarea id={`ci-${k}`} rows={rows} className="field" value={f[k] ?? ""} onChange={set(k)} />{hint && <p className="mt-1 text-xs text-ink-faint">{hint}</p>}</div>
  );
  const input = (k: string, label: string, type = "text", extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><label htmlFor={`ci-${k}`} className="mb-1 block text-sm text-ink-muted">{label}</label><input id={`ci-${k}`} type={type} className="field" value={f[k] ?? ""} onChange={set(k)} {...extra} /></div>
  );

  return (
    <Dialog open={open} onClose={onClose} title={rec ? "Edit content" : `New ${brandName} content`} wide>
      <form onSubmit={save} noValidate className="grid gap-4">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr]">
          {input("title", "Title")}
          <div><label htmlFor="ci-platform" className="mb-1 block text-sm text-ink-muted">Platform</label><select id="ci-platform" className="field" value={f.platform} onChange={set("platform")}>{BRAND_PLATFORMS[brand].map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}</select></div>
          <div><label htmlFor="ci-category" className="mb-1 block text-sm text-ink-muted">Category</label><select id="ci-category" className="field" value={f.category} onChange={set("category")}>{BRAND_CATEGORIES[brand].map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select></div>
          <div><label htmlFor="ci-stage" className="mb-1 block text-sm text-ink-muted">Stage</label><select id="ci-stage" className="field" value={f.stage} onChange={set("stage")}>{CONTENT_STAGES.map((s) => <option key={s} value={s}>{CONTENT_STAGE_LABEL[s]}</option>)}</select></div>
        </div>
        {input("description", "Short description (shown on the public page once published)", "text", { maxLength: 400 })}
        <div className="grid gap-3 md:grid-cols-2">
          {area("research", "Research notes")}
          {area("aiPrompt", "AI prompt", 3, "Reviewed by you before anything is used. Never published automatically.")}
        </div>
        {area("script", "Script", 5)}
        <div className="grid gap-3 md:grid-cols-2">
          {area("caption", "Caption", 3)}
          {area("hashtags", "Hashtags", 3)}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {input("thumbnailUrl", "Thumbnail link (optional; YouTube videos get theirs automatically)", "url", { placeholder: "https://i.ytimg.com/…" })}
          {input("videoUrl", "Video file link (private)", "url", { placeholder: "https://" })}
          {input("publishDate", "Publishing date", "date")}
          {input("publishedUrl", "Published link", "url", { placeholder: "https://youtube.com/…" })}
        </div>
        {published && (
          <fieldset className="grid gap-3 rounded-[10px] border border-line p-3">
            <legend className="px-1 text-sm text-ink-muted">Performance</legend>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {input("views", "Views", "number", { min: 0 })}{input("likes", "Likes", "number", { min: 0 })}{input("comments", "Comments", "number", { min: 0 })}{input("shares", "Shares", "number", { min: 0 })}
            </div>
            {area("improvements", "What to improve next time", 2)}
          </fieldset>
        )}
        {area("notes", "Notes (private)", 2)}
        <label className={`flex items-start gap-2 text-sm ${published ? "" : "opacity-60"}`}>
          <input type="checkbox" className="mt-1 h-4 w-4 accent-signal" checked={pub} disabled={!published} onChange={(e) => setPub(e.target.checked)} />
          <span>Show on the public <b>{pageName}</b> page. Only the title, description, platform, category, date, thumbnail and link are shown. Scripts, prompts, notes and numbers stay private.{!published && " Available once it is published."}</span>
        </label>
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        <div className="flex flex-wrap justify-between gap-2">
          {rec ? <button type="button" className="btn btn-quiet text-danger-ink" onClick={remove}>Delete</button> : <span />}
          <div className="flex gap-2"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
        </div>
      </form>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Views                                                               */
/* ------------------------------------------------------------------ */

function Card({ r, onOpen, onMove }: { r: Rec; onOpen: () => void; onMove?: (dir: -1 | 1) => void }) {
  const i = CONTENT_STAGES.indexOf(r.stage);
  return (
    <li className="glass-card p-3">
      <button className="w-full text-left" onClick={onOpen}>
        <span className="block text-xs text-ink-muted">{PLATFORM_LABEL[r.platform]} · {CATEGORY_LABEL[r.category] ?? r.category}</span>
        <span className="mt-1 line-clamp-3 block text-sm font-semibold">{r.title}</span>
        {r.publishDate && <span className="mt-1 block text-xs text-signal">{fmt(r.publishDate)}</span>}
        {isPublic(r) && <span className="mt-1 block text-xs text-ok">On public page</span>}
      </button>
      {onMove && (
        <div className="mt-2 flex justify-between">
          <button className="btn btn-quiet px-2 py-1 text-xs" disabled={i <= 0} onClick={() => onMove(-1)} aria-label={`Move ${r.title} back`}>←</button>
          <button className="btn btn-quiet px-2 py-1 text-xs" disabled={i >= CONTENT_STAGES.length - 1} onClick={() => onMove(1)} aria-label={`Move ${r.title} forward`}>→</button>
        </div>
      )}
    </li>
  );
}

function Board({ items, open, move }: { items: Rec[]; open: (r: Rec) => void; move: (r: Rec, dir: -1 | 1) => void }) {
  return (
    <div className="flex snap-x gap-3 overflow-x-auto pb-3">
      {CONTENT_STAGES.map((s) => {
        const col = items.filter((r) => r.stage === s).sort((a, b) => String(a.publishDate ?? "9").localeCompare(String(b.publishDate ?? "9")));
        return (
          <section key={s} aria-label={CONTENT_STAGE_LABEL[s]} className="w-[230px] shrink-0 snap-start">
            <h2 className="mb-2 flex items-center justify-between px-1 text-sm font-semibold">{CONTENT_STAGE_LABEL[s]}<span className="text-ink-faint">{col.length}</span></h2>
            <ul className="grid gap-2">{col.map((r) => <Card key={r.id} r={r} onOpen={() => open(r)} onMove={(d) => move(r, d)} />)}</ul>
            {!col.length && <p className="rounded-xl border border-dashed border-line p-3 text-xs text-ink-faint">Nothing here</p>}
          </section>
        );
      })}
    </div>
  );
}

function Calendar({ items, postingDays, open, accent }: { items: Rec[]; postingDays: number[]; open: (r: Rec) => void; accent: string }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const first = month.getDay();
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((first + daysIn) / 7) * 7 }, (_, i) => i - first + 1);
  const today = localDay();
  const byDay = new Map<string, Rec[]>();
  for (const r of items) if (r.publishDate) byDay.set(r.publishDate, [...(byDay.get(r.publishDate) ?? []), r]);
  const unscheduled = items.filter((r) => !r.publishDate && !["published", "analysis"].includes(r.stage)).length;
  return (
    <div className="glass-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h2>
        <div className="flex gap-2">
          <button className="btn btn-quiet" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month">←</button>
          <button className="btn btn-quiet" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</button>
          <button className="btn btn-quiet" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month">→</button>
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <div className="grid min-w-[640px] grid-cols-7 gap-1">
          {DAYS.map((d, i) => <div key={d} className="px-2 py-1 text-xs text-ink-muted">{d}{postingDays.includes(i) && <span className="ml-1" style={{ color: accent }} title="Planned posting day">●</span>}</div>)}
          {cells.map((day, i) => {
            if (day < 1 || day > daysIn) return <div key={i} />;
            const iso = localDay(new Date(month.getFullYear(), month.getMonth(), day));
            const list = byDay.get(iso) ?? [];
            const planned = postingDays.includes(i % 7);
            return (
              <div key={i} className={`min-h-[88px] rounded-[8px] border p-1.5 ${iso === today ? "border-signal" : "border-line"} ${planned ? "bg-tint" : ""}`}>
                <span className={`text-xs ${iso === today ? "font-bold text-signal" : "text-ink-muted"}`}>{day}</span>
                <ul className="mt-1 grid gap-1">{list.map((r) => (
                  <li key={r.id}><button onClick={() => open(r)} className="w-full truncate rounded px-1.5 py-0.5 text-left text-xs" style={{ background: `color-mix(in srgb, ${accent} 22%, transparent)` }} title={r.title}>{r.title}</button></li>
                ))}</ul>
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-3 text-xs text-ink-faint">Shaded days are your planned posting days (set them in Setup).{unscheduled ? ` ${unscheduled} item${unscheduled > 1 ? "s have" : " has"} no date yet.` : ""}</p>
    </div>
  );
}

function List({ items, open }: { items: Rec[]; open: (r: Rec) => void }) {
  const rows = [...items].sort((a, b) => String(b.publishDate ?? b.updatedAt).localeCompare(String(a.publishDate ?? a.updatedAt)));
  if (!rows.length) return <p className="glass-card p-6 text-center text-ink-muted">No content yet.</p>;
  return (
    <div className="glass-card overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead><tr className="text-left text-xs text-ink-muted">{["Title", "Platform", "Category", "Stage", "Date", "Views", "Public"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id} className="border-t border-line">
            <td className="px-3 py-2"><button className="text-left font-semibold hover:underline" onClick={() => open(r)}>{r.title}</button></td>
            <td className="whitespace-nowrap px-3 py-2">{PLATFORM_LABEL[r.platform]}</td>
            <td className="whitespace-nowrap px-3 py-2">{CATEGORY_LABEL[r.category] ?? r.category}</td>
            <td className="whitespace-nowrap px-3 py-2">{CONTENT_STAGE_LABEL[r.stage as ContentStageKey]}</td>
            <td className="whitespace-nowrap px-3 py-2 tabular-nums">{fmt(r.publishDate)}</td>
            <td className="px-3 py-2 text-right tabular-nums">{r.metrics?.views != null ? compact(r.metrics.views) : ""}</td>
            <td className="px-3 py-2">{isPublic(r) ? <span className="text-ok">Yes</span> : <span className="text-ink-faint">No</span>}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function Bars({ rows, accent, unit = "" }: { rows: Array<{ label: string; value: number; title?: string }>; accent: string; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const lead = rows.findIndex((r) => r.value === max);
  if (!rows.length) return <p className="text-sm text-ink-faint">Nothing to show yet.</p>;
  return (
    <ul className="grid gap-2">{rows.map((r, i) => (
      <li key={`${r.label}-${i}`} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-sm" title={r.title ?? r.label}>
        <span className="truncate text-ink-muted">{r.label}</span>
        <span className="h-3 rounded-r-[4px] bg-tint"><span className="block h-3 rounded-r-[4px]" style={{ width: `${(r.value / max) * 100}%`, minWidth: r.value ? 4 : 0, background: i === lead ? accent : "var(--bar-quiet)" }} /></span>
        <span className="w-14 text-right tabular-nums">{compact(r.value)}{unit}</span>
      </li>
    ))}</ul>
  );
}

function Analytics({ brand, items, accent }: { brand: BrandName; items: Rec[]; accent: string }) {
  const visits = useQuery({
    queryKey: ["brand-visits"], enabled: brand === "cloud",
    queryFn: async () => { const r = await fetch("/api/brands/visits", { cache: "no-store" }); if (!r.ok) throw new Error("Visits could not load."); return (await r.json()) as { rows: Array<{ day: string; page: string; src: string; n: number }> }; },
  });
  const pub = items.filter((r) => ["published", "analysis"].includes(r.stage));
  const monthStart = localDay(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const views = pub.reduce((a, r) => a + n(r.metrics?.views), 0);
  const engaged = pub.reduce((a, r) => a + n(r.metrics?.likes) + n(r.metrics?.comments) + n(r.metrics?.shares), 0);
  const top = [...pub].sort((a, b) => n(b.metrics?.views) - n(a.metrics?.views)).slice(0, 8).map((r) => ({ label: r.title, value: n(r.metrics?.views) }));
  const byCat = new Map<string, { v: number; c: number }>();
  for (const r of pub) { const x = byCat.get(r.category) ?? { v: 0, c: 0 }; byCat.set(r.category, { v: x.v + n(r.metrics?.views), c: x.c + 1 }); }
  const catRows = [...byCat].map(([k, x]) => ({ label: CATEGORY_LABEL[k] ?? k, value: Math.round(x.v / x.c) })).sort((a, b) => b.value - a.value);
  const stageRows = CONTENT_STAGES.map((s) => ({ label: CONTENT_STAGE_LABEL[s], value: items.filter((r) => r.stage === s).length }));
  const rows = (visits.data?.rows ?? []).filter((r) => r.page === "cloud");
  const bySrc = new Map<string, number>();
  for (const r of rows) bySrc.set(r.src, (bySrc.get(r.src) ?? 0) + r.n);
  const figures = [
    ["Published", String(pub.length)], ["This month", String(pub.filter((r) => (r.publishDate ?? "") >= monthStart).length)],
    ["Total views", compact(views)], ["Engagement", views ? `${((engaged / views) * 100).toFixed(1)}%` : "–"],
  ];
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(9rem,1fr))]">
        {figures.map(([l, v]) => <div key={l} className="glass-card p-4"><p className="text-xs text-ink-muted">{l}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{v}</p></div>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="glass-card p-4"><h2 className="mb-3 font-semibold">Views by video</h2><Bars rows={top} accent={accent} /></section>
        <section className="glass-card p-4"><h2 className="mb-3 font-semibold">Average views by category</h2><Bars rows={catRows} accent={accent} /></section>
        <section className="glass-card p-4"><h2 className="mb-3 font-semibold">Pipeline</h2><Bars rows={stageRows} accent={accent} /></section>
        <section className="glass-card p-4">
          <h2 className="mb-3 font-semibold">{brand === "cloud" ? "Visits to /cloud, last 30 days" : "Visits to /kids"}</h2>
          {brand === "kids" ? <p className="text-sm text-ink-muted">Not counted. The kids page has no tracking of any kind.</p>
            : visits.isError ? <p className="text-sm text-danger-ink">{errText(visits.error)}</p>
            : <><Bars rows={[...bySrc].map(([s, v]) => ({ label: s === "direct" ? "Direct" : `?src=${s}`, value: v })).sort((a, b) => b.value - a.value)} accent={accent} /><p className="mt-3 text-xs text-ink-faint">Add ?src=ig, ?src=yt or ?src=li to links you share to see where visitors come from. Counted without cookies or IDs.</p></>}
        </section>
      </div>
      <p className="text-xs text-ink-faint">Numbers come from what you enter on each published item. Platform APIs are not connected yet.</p>
    </div>
  );
}

function Setup({ brand, rec }: { brand: BrandName; rec: Rec }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ name: rec.name ?? "", tagline: rec.tagline ?? "", about: rec.about ?? "", accent: rec.accent ?? "#3FB950", instagramUrl: rec.instagramUrl ?? "", youtubeUrl: rec.youtubeUrl ?? "", linkedinUrl: rec.linkedinUrl ?? "" });
  const [days, setDays] = useState<number[]>(rec.postingDays ?? []);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const [done, setDone] = useState<string[]>(rec.setupDone ?? []);
  const steps = BRAND_SETUP[brand];
  const pageName = brand === "kids" ? "/kids" : "/cloud";
  const refresh = () => qc.invalidateQueries({ queryKey: ["brands"] });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return setErr("Give the brand a name.");
    setBusy(true); setErr(null);
    try {
      const fresh = await api.get("brands", rec.id);
      const data: Record<string, unknown> = { name: f.name.trim(), accent: f.accent, postingDays: [...days].sort() };
      for (const k of ["tagline", "about", "instagramUrl", "youtubeUrl", "linkedinUrl"] as const) data[k] = f[k].trim() || undefined;
      await api.update("brands", fresh, data);
      await refresh(); toast({ kind: "ok", text: "Brand saved." });
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const tick = async (key: string, on: boolean) => {
    setDone((d) => (on ? [...new Set([...d, key])] : d.filter((x) => x !== key)));
    try { const fresh = await api.get("brands", rec.id); await api.update("brands", fresh, { setupDone: on ? [...new Set([...(fresh.setupDone ?? []), key])] : (fresh.setupDone ?? []).filter((x: string) => x !== key) }); await refresh(); }
    catch (x) { setDone(rec.setupDone ?? []); toast({ kind: "error", text: errText(x) }); }
  };
  const togglePage = async () => {
    try { await api.setVisibility("brands", rec.id, isPublic(rec) ? "private" : "public"); await refresh(); toast({ kind: "ok", text: isPublic(rec) ? `${pageName} now shows the default name.` : `${pageName} now shows your brand details.` }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const field = (k: keyof typeof f, label: string, type = "text") => (
    <div><label htmlFor={`br-${k}`} className="mb-1 block text-sm text-ink-muted">{label}</label><input id={`br-${k}`} type={type} className="field" value={f[k]} onChange={set(k)} placeholder={type === "url" ? "https://" : undefined} /></div>
  );

  return (
    <div className="grid content-start gap-4 lg:grid-cols-[3fr_2fr]">
      <form onSubmit={save} noValidate className="glass-card grid content-start gap-3 p-4">
        <h2 className="font-semibold">Brand details</h2>
        <div className="grid gap-3 md:grid-cols-[1fr_auto]">
          {field("name", "Name")}
          <div><label htmlFor="br-accent" className="mb-1 block text-sm text-ink-muted">Colour</label><input id="br-accent" type="color" className="h-[42px] w-20 rounded-[8px] border border-line bg-transparent" value={f.accent} onChange={set("accent")} /></div>
        </div>
        {field("tagline", "Tagline")}
        <div><label htmlFor="br-about" className="mb-1 block text-sm text-ink-muted">About (public page)</label><textarea id="br-about" rows={3} className="field" value={f.about} onChange={set("about")} /></div>
        <div className="grid gap-3 md:grid-cols-3">{field("youtubeUrl", "YouTube", "url")}{field("instagramUrl", "Instagram", "url")}{field("linkedinUrl", "LinkedIn", "url")}</div>
        <fieldset><legend className="mb-1 text-sm text-ink-muted">Posting days</legend>
          <div className="flex flex-wrap gap-2">{DAYS.map((d, i) => (
            <label key={d} className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm ${days.includes(i) ? "border-ink bg-ink font-semibold text-on-ink" : "border-line-strong text-ink-muted"}`}>
              <input type="checkbox" className="sr-only" checked={days.includes(i)} onChange={(e) => setDays(e.target.checked ? [...days, i] : days.filter((x) => x !== i))} />{d}
            </label>
          ))}</div>
        </fieldset>
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        <div className="flex justify-end"><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save brand"}</button></div>
      </form>
      <div className="grid content-start gap-4">
        <section className="glass-card p-4">
          <h2 className="font-semibold">Public page</h2>
          <p className="mt-1 text-sm text-ink-muted">{isPublic(rec) ? `${pageName} shows your name, tagline, about and links.` : `${pageName} shows a default name until you approve your details.`} Setup progress and posting days are never shown.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-quiet" onClick={togglePage}>{isPublic(rec) ? "Hide my details" : "Show my details"}</button>
            <a className="btn btn-quiet" href={pageName} target="_blank" rel="noopener noreferrer">Open {pageName}</a>
          </div>
        </section>
        <section className="glass-card p-4">
          <h2 className="font-semibold">Account setup <span className="text-sm font-normal text-ink-muted">{steps.filter((s) => done.includes(s.key)).length} of {steps.length}</span></h2>
          <p className="mt-1 text-xs text-ink-faint">You create these accounts yourself; nothing is created or posted for you.</p>
          <ul className="mt-3 grid gap-2">{steps.map((s) => (
            <li key={s.key}><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-signal" checked={done.includes(s.key)} onChange={(e) => tick(s.key, e.target.checked)} /><span><span className={done.includes(s.key) ? "line-through opacity-60" : ""}>{s.label}</span><span className="block text-xs text-ink-faint">{s.help}</span></span></label></li>
          ))}</ul>
        </section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function Brands() {
  const params = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const { brands, items } = useBrandData();
  const brand: BrandName = params.get("brand") === "cloud" ? "cloud" : "kids";
  const tab = TABS.find(([k]) => k === params.get("tab"))?.[0] ?? "board";
  const go = (b: BrandName, t: string) => router.push(`/app/brands?brand=${b}${t === "board" ? "" : `&tab=${t}`}`);
  const [editing, setEditing] = useState<{ rec: Rec | null; seed: Draft } | null>(null);

  const rec = brands.data?.find((b) => b.key === brand);
  const accent = rec?.accent ?? DEFAULT_BRANDS[brand].accent;
  const mine = useMemo(() => (items.data ?? []).filter((r) => r.brand === brand && !r.archived), [items.data, brand]);
  const open = (r: Rec) => setEditing({ rec: r, seed: toDraft(r) });
  const move = async (r: Rec, dir: -1 | 1) => {
    const next = CONTENT_STAGES[CONTENT_STAGES.indexOf(r.stage) + dir]!;
    const issues = contentItemIssues({ ...r, stage: next });
    if (issues.length) { open(r); return toast({ kind: "error", text: issues.join(" ") }); }
    try { await api.update("content-items", r, { stage: next }); await qc.invalidateQueries({ queryKey: ["content-items"] }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const today = localDay();
  const week = localDay(new Date(Date.now() + 7 * 864e5));
  const dueSoon = mine.filter((r) => r.stage === "scheduled" && r.publishDate && r.publishDate <= week).length;
  const inReview = mine.filter((r) => r.stage === "review").length;
  const overdue = mine.filter((r) => r.stage === "scheduled" && r.publishDate && r.publishDate < today).length;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">{items.data ? `${mine.length} items · ${inReview} in review · ${dueSoon} going out this week` : "Loading…"}</p>
          <h1 className="text-2xl font-semibold">Brands</h1>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing({ rec: null, seed: blank(brand) })}>New content</button>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Brand" className="inline-flex rounded-xl border border-line p-1">
          {(["kids", "cloud"] as const).map((b) => {
            const r = brands.data?.find((x) => x.key === b);
            return (
              <button key={b} aria-pressed={brand === b} onClick={() => go(b, tab)} className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm ${brand === b ? "bg-indigo font-semibold text-ink" : "text-ink-muted"}`}>
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: r?.accent ?? DEFAULT_BRANDS[b].accent }} />{r?.name ?? DEFAULT_BRANDS[b].name}
              </button>
            );
          })}
        </div>
        <div role="tablist" aria-label="View" className="-mx-1 flex overflow-x-auto px-1">
          {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => go(brand, k)} className={`shrink-0 border-b-2 px-3 py-2 text-sm ${tab === k ? "font-semibold text-ink" : "border-transparent text-ink-muted"}`} style={tab === k ? { borderColor: accent } : undefined}>{l}</button>)}
        </div>
      </div>
      {overdue > 0 && <p role="alert" className="glass-card mt-4 p-3 text-sm"><span className="font-semibold text-warn">{overdue} scheduled item{overdue > 1 ? "s are" : " is"} past the date.</span> Post {overdue > 1 ? "them" : "it"}, then add the link and move to Published.</p>}
      <div className="mt-5" role="tabpanel">
        {brands.isError || items.isError ? <p role="alert" className="glass-card p-4 text-danger-ink">Could not load: {errText(brands.error ?? items.error)}</p>
          : !brands.data || !items.data || !rec ? <div className="skeleton h-72" />
          : tab === "board" ? <Board items={mine} open={open} move={move} />
          : tab === "calendar" ? <Calendar items={mine} postingDays={rec.postingDays ?? []} open={open} accent={accent} />
          : tab === "list" ? <List items={mine} open={open} />
          : tab === "analytics" ? <Analytics brand={brand} items={mine} accent={accent} />
          : <Setup key={rec.id} brand={brand} rec={rec} />}
      </div>
      <p className="mt-6 text-xs text-ink-faint">Kids and Cloud content never mix: each item belongs to one brand, with that brand&apos;s own platforms and categories. Publishing is manual. Nothing goes public until you tick it.</p>
      <ItemDialog open={!!editing} brand={brand} brandName={rec?.name ?? DEFAULT_BRANDS[brand].name} rec={editing?.rec ?? null} seed={editing?.seed ?? null} onClose={() => setEditing(null)} />
    </div>
  );
}
