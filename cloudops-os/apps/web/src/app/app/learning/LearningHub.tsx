"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DEFAULT_COMPLETION_THRESHOLD, estimateDaysLeft, minutesBetween, parseLearningUrl } from "@cloudops/core";
import { api, ApiError, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";
import { YouTubePlayer, playlistIds } from "@/components/learning/YouTubePlayer";
import { TrackDetail } from "./TrackDetail";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const ytId = (url: string) => { const p = parseLearningUrl(url); return p && (p.kind === "youtube_video" || (p.kind === "youtube_playlist" && p.videoId)) ? (p as { videoId: string }).videoId : null; };
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const hm = (min: number) => { const m = Math.max(0, Math.round(min)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
const isoDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const videoMinutes = (r: Rec) => (r.durationSec ? r.durationSec / 60 : Number(r.totalMinutes ?? 0));
const isVideo = (r: Rec) => r.kind === "youtube_video" && !!ytId(String(r.url));

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

function useLearningData() {
  const cats = useQuery({ queryKey: ["learning-categories"], queryFn: () => api.listAll("learning-categories") });
  const tracks = useQuery({ queryKey: ["learning-tracks-all"], queryFn: () => api.listAll("learning-tracks") });
  const acts = useQuery({ queryKey: ["learning-activity-all"], queryFn: () => api.listAll("learning-activity") });
  const prefs = useQuery({ queryKey: ["preferences"], queryFn: () => api.listAll("preferences") });
  return { cats, tracks, acts, prefs };
}

/* ------------------------------------------------------------------ */
/* Sidebar                                                             */
/* ------------------------------------------------------------------ */

function NameDialog({ open, title, initial, onSave, onClose }: { open: boolean; title: string; initial: string; onSave: (v: string) => Promise<void>; onClose: () => void }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  if (open && last !== title + initial) { setLast(title + initial); setV(initial); setErr(null); }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!v.trim()) return setErr("Type a name.");
    try { await onSave(v.trim()); onClose(); } catch (x) { setErr(errText(x)); }
  };
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <form onSubmit={submit} noValidate className="grid gap-3">
        <label htmlFor="nd-name" className="text-sm text-ink-muted">Name</label>
        <input id="nd-name" className="field" value={v} onChange={(e) => setV(e.target.value)} autoFocus />
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary">Save</button></div>
      </form>
    </Dialog>
  );
}

type Dlg = { title: string; initial: string; save: (v: string) => Promise<void> } | null;

function Sidebar({ cats, tracks, selected, onPick }: { cats: Rec[]; tracks: Rec[]; selected?: string; onPick: (id: string) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [dlg, setDlg] = useState<Dlg>(null);
  const [confirm, setConfirm] = useState<{ text: string; go: () => Promise<void> } | null>(null);
  useEffect(() => { try { setOpen(JSON.parse(localStorage.getItem("learning-open") ?? "{}")); } catch { /* ignore */ } }, []);
  const toggle = (id: string) => setOpen((o) => { const n = { ...o, [id]: !o[id] }; try { localStorage.setItem("learning-open", JSON.stringify(n)); } catch { /* ignore */ } return n; });
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["learning-categories"] }), qc.invalidateQueries({ queryKey: ["learning-tracks-all"] })]);

  const sortedCats = [...cats].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const topicsOf = (catId: string, parent?: string) => tracks.filter((t) => (t.categoryId ?? "") === catId && (t.parentTopicId ?? undefined) === parent && t.status !== "archived").sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.name.localeCompare(b.name));
  const match = (t: Rec) => !q || t.name.toLowerCase().includes(q.toLowerCase());
  const uncategorised = tracks.filter((t) => !t.categoryId || !catName.has(t.categoryId));

  const move = async (list: Rec[], i: number, d: -1 | 1, entity: string) => {
    const a = list[i], b = list[i + d];
    if (!a || !b) return;
    try {
      const [fa, fb] = await Promise.all([api.get(entity, a.id), api.get(entity, b.id)]);
      const oa = fb.order === fa.order ? fa.order + d : fb.order, ob = fb.order === fa.order ? fb.order : fa.order;
      await api.update(entity, fa, { order: oa }); await api.update(entity, fb, { order: ob }); await refresh();
    } catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const addTopic = (c: Rec, parent?: Rec) => setDlg({ title: parent ? `New subtopic in ${parent.name}` : `New topic in ${c.name}`, initial: "", save: async (name) => {
    const t = await api.create("learning-tracks", { name, category: c.name, categoryId: c.id, ...(parent ? { parentTopicId: parent.id } : {}), order: (topicsOf(c.id, parent?.id).at(-1)?.order ?? 0) + 10, status: "not_started", sequenced: false });
    await refresh(); onPick(t.id);
  } });
  const rename = (entity: string, r: Rec, extra: (v: string) => Record<string, unknown> = (v) => ({ name: v })) => setDlg({ title: "Rename", initial: r.name, save: async (v) => { await api.update(entity, await api.get(entity, r.id), extra(v)); await refresh(); } });

  const topicRow = (c: Rec, t: Rec, list: Rec[], i: number, depth = 0): React.ReactNode => {
    const subs = topicsOf(c.id, t.id);
    const p = Math.round(Number(t.progressPct ?? 0));
    return (
      <li key={t.id}>
        <div className={`group flex items-center gap-1 rounded-[8px] ${selected === t.id ? "bg-indigo" : "hover:bg-tint"}`} style={{ paddingLeft: depth * 14 }}>
          <button onClick={() => onPick(t.id)} aria-current={selected === t.id ? "true" : undefined} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm">
            <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${t.status === "completed" ? "bg-ok" : p > 0 ? "bg-signal" : "bg-line-strong"}`} />
            <span className={`truncate ${selected === t.id ? "font-semibold text-ink" : "text-ink-muted"}`}>{t.name}</span>
            {Number(t.totalResources ?? 0) > 0 && <span className="ml-auto shrink-0 text-[11px] tabular-nums text-ink-faint">{t.status === "completed" ? "✓" : `${p}%`}</span>}
          </button>
          {edit && <span className="flex shrink-0">
            <button className="px-1 text-xs text-ink-faint" aria-label={`Move ${t.name} up`} onClick={() => move(list, i, -1, "learning-tracks")}>▲</button>
            <button className="px-1 text-xs text-ink-faint" aria-label={`Move ${t.name} down`} onClick={() => move(list, i, 1, "learning-tracks")}>▼</button>
            <button className="px-1 text-xs text-ink-faint" aria-label={`Rename ${t.name}`} onClick={() => rename("learning-tracks", t)}>✎</button>
            {depth === 0 && <button className="px-1 text-xs text-ink-faint" aria-label={`Add subtopic to ${t.name}`} onClick={() => addTopic(c, t)}>＋</button>}
            <button className="px-1 text-xs text-danger-ink" aria-label={`Delete ${t.name}`} onClick={() => setConfirm({ text: `Delete "${t.name}" and its ${t.totalResources ?? 0} lessons? Your learning time history is kept.`, go: async () => { await api.remove("learning-tracks", t.id); await refresh(); } })}>✕</button>
          </span>}
        </div>
        {subs.length > 0 && <ul className="grid grid-cols-1">{subs.filter(match).map((s, j) => topicRow(c, s, subs, j, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <nav aria-label="Learning topics" className="grid min-w-0 grid-cols-1 content-start gap-3">
      <div className="flex gap-2">
        <label htmlFor="lt-search" className="sr-only">Search topics</label>
        <input id="lt-search" className="field min-w-0 flex-1" placeholder="Search topics" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className={`btn px-3 ${edit ? "btn-primary" : "btn-quiet"}`} aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? "Done" : "Edit"}</button>
      </div>
      <div className="grid grid-cols-1 gap-1">
        {sortedCats.map((c, ci) => {
          const list = topicsOf(c.id);
          const all = tracks.filter((t) => t.categoryId === c.id);
          const shown = list.filter((t) => match(t) || topicsOf(c.id, t.id).some(match));
          if (q && !shown.length) return null;
          const tot = all.reduce((s, t) => s + Number(t.totalResources ?? 0), 0), done = all.reduce((s, t) => s + Number(t.completedResources ?? 0), 0);
          const isOpen = q ? true : !!open[c.id];
          return (
            <section key={c.id} className="rounded-[10px]">
              <div className="flex items-center gap-1">
                <button onClick={() => toggle(c.id)} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-2 rounded-[8px] px-2 py-2 text-left hover:bg-tint">
                  <span aria-hidden className={`text-xs text-ink-faint transition ${isOpen ? "rotate-90" : ""}`}>▶</span>
                  <span className="truncate text-sm font-semibold">{c.name}</span>
                  <span className="ml-auto shrink-0 text-[11px] tabular-nums text-ink-faint">{tot ? `${pct(done, tot)}%` : `${all.length}`}</span>
                </button>
                {edit && <span className="flex shrink-0">
                  <button className="px-1 text-xs text-ink-faint" aria-label={`Move ${c.name} up`} onClick={() => move(sortedCats, ci, -1, "learning-categories")}>▲</button>
                  <button className="px-1 text-xs text-ink-faint" aria-label={`Move ${c.name} down`} onClick={() => move(sortedCats, ci, 1, "learning-categories")}>▼</button>
                  <button className="px-1 text-xs text-ink-faint" aria-label={`Rename ${c.name}`} onClick={() => rename("learning-categories", c)}>✎</button>
                  <button className="px-1 text-xs text-danger-ink" aria-label={`Delete ${c.name}`} onClick={() => all.length ? toast({ kind: "error", text: "Move or delete its topics first." }) : setConfirm({ text: `Delete the empty category "${c.name}"?`, go: async () => { await api.remove("learning-categories", c.id); await refresh(); } })}>✕</button>
                </span>}
              </div>
              {tot > 0 && <div className="mx-2 mb-1 h-1 rounded-full bg-tint"><div className="h-1 rounded-full bg-ok" style={{ width: `${pct(done, tot)}%` }} /></div>}
              {isOpen && (
                <ul className="mb-1 grid grid-cols-1 pl-3">
                  {shown.map((t) => topicRow(c, t, list, list.indexOf(t)))}
                  {edit && <li><button className="px-2 py-1 text-xs text-signal" onClick={() => addTopic(c)}>＋ Add topic</button></li>}
                </ul>
              )}
            </section>
          );
        })}
        {uncategorised.length > 0 && !q && (
          <section><p className="px-2 py-2 text-xs text-ink-faint">Not in a category</p>
            <ul className="grid grid-cols-1 pl-3">{uncategorised.map((t) => <li key={t.id}><button onClick={() => onPick(t.id)} className="block w-full truncate rounded-[8px] px-2 py-1.5 text-left text-sm text-ink-muted hover:bg-tint">{t.name}</button></li>)}</ul></section>
        )}
        {edit && <button className="btn btn-quiet mt-2 justify-self-start text-sm" onClick={() => setDlg({ title: "New category", initial: "", save: async (name) => { await api.create("learning-categories", { name, order: (sortedCats.at(-1)?.order ?? 0) + 10 }); await refresh(); } })}>＋ New category</button>}
      </div>
      <NameDialog open={!!dlg} title={dlg?.title ?? ""} initial={dlg?.initial ?? ""} onSave={async (v) => dlg?.save(v)} onClose={() => setDlg(null)} />
      <Dialog open={!!confirm} onClose={() => setConfirm(null)} title="Are you sure?">
        <p className="text-sm">{confirm?.text}</p>
        <div className="mt-4 flex justify-end gap-2"><button className="btn btn-quiet" onClick={() => setConfirm(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={async () => { try { await confirm?.go(); setConfirm(null); toast({ kind: "info", text: "Deleted." }); } catch (x) { toast({ kind: "error", text: errText(x) }); } }}>Delete</button></div>
      </Dialog>
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Adding links                                                        */
/* ------------------------------------------------------------------ */

function AddLinks({ track, resources, onDone }: { track: Rec; resources: Rec[]; onDone: () => void }) {
  const toast = useToast();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const known = new Set(resources.map((r) => ytId(String(r.url))).filter(Boolean));
  const titles = async (ids: string[]) => {
    const out: Record<string, string> = {};
    for (let i = 0; i < ids.length; i += 50) {
      const r = await fetch(`/api/learning/oembed?ids=${ids.slice(i, i + 50).join(",")}`, { cache: "no-store" });
      if (r.ok) for (const [id, v] of Object.entries(((await r.json()) as { videos: Record<string, { title: string } | null> }).videos)) if (v?.title) out[id] = v.title;
    }
    return out;
  };
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const p = parseLearningUrl(url);
    if (!p) return setErr("Paste a full link that starts with https://");
    let order = resources.reduce((m, r) => Math.max(m, Number(r.order ?? 0)), -1) + 1;
    try {
      if (p.kind === "youtube_video") {
        if (known.has(p.videoId)) return setErr("That video is already in this topic.");
        setBusy("Adding…");
        const t = await titles([p.videoId]);
        await api.create("learning-resources", { trackId: track.id, kind: "youtube_video", title: t[p.videoId] ?? "YouTube video", url: `https://www.youtube.com/watch?v=${p.videoId}`, order });
        toast({ kind: "ok", text: "Video added." });
      } else if (p.kind === "youtube_playlist" || p.kind === "youtube_channel") {
        setBusy("Importing the playlist…");
        try {
          const r = await api.learning.importPlaylist(track.id, url);
          toast({ kind: "ok", text: `${r.imported} videos imported with titles and durations${r.skipped ? `, ${r.skipped} already here` : ""}.` });
        } catch (x) {
          if (!(x instanceof ApiError && x.code === "youtube_not_configured") || p.kind !== "youtube_playlist") throw x;
          // No API key: read the playlist through the player and titles through oEmbed.
          const ids = (await playlistIds(p.playlistId)).filter((id) => !known.has(id));
          setBusy(`Adding ${ids.length} videos…`);
          const t = await titles(ids);
          for (const id of ids) await api.create("learning-resources", { trackId: track.id, kind: "youtube_video", title: t[id] ?? "YouTube video", url: `https://www.youtube.com/watch?v=${id}&list=${p.playlistId}`, order: order++ });
          toast({ kind: "ok", text: `${ids.length} videos added. Durations fill in as you watch (add a YouTube API key to get them at once).` });
        }
      } else {
        setBusy("Adding…");
        const host = new URL(url).hostname.replace(/^www\./, "");
        await api.create("learning-resources", { trackId: track.id, kind: p.kind, title: `${host}${new URL(url).pathname.replace(/\/$/, "")}`.slice(0, 120), url, order });
        toast({ kind: "ok", text: "Link added. Rename it under All resources if you like." });
      }
      setUrl(""); onDone();
    } catch (x) { setErr(errText(x)); } finally { setBusy(null); }
  };
  return (
    <form onSubmit={add} noValidate className="grid gap-2">
      <label htmlFor="ll-url" className="text-sm font-semibold">Add a YouTube video, a playlist or any learning link</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="ll-url" className="field" inputMode="url" placeholder="https://www.youtube.com/watch?v=… or …playlist?list=…" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="btn btn-primary shrink-0" disabled={!!busy}>{busy ?? "Add"}</button>
      </div>
      {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Topic view                                                          */
/* ------------------------------------------------------------------ */

function LessonRow({ r, n, active, onPlay, onChanged }: { r: Rec; n: number; active: boolean; onPlay: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [notesOpen, setNotesOpen] = useState(false);
  const [note, setNote] = useState(r.notes ?? "");
  const id = ytId(String(r.url));
  const mins = videoMinutes(r);
  const share = r.durationSec ? Math.min(100, Math.round((Number(r.watchedMinutes ?? 0) * 60 / r.durationSec) * 100)) : 0;
  const done = r.status === "completed";
  const act = async (fn: () => Promise<unknown>, msg: string) => { try { await fn(); onChanged(); toast({ kind: "ok", text: msg }); } catch (x) { toast({ kind: "error", text: errText(x) }); } };
  return (
    <li className={`rounded-[10px] border p-2 ${active ? "border-signal" : "border-line"}`}>
      <div className="flex items-start gap-3">
        <button onClick={onPlay} className="relative w-28 shrink-0 overflow-hidden rounded-[6px] sm:w-36" aria-label={`Play ${r.title}`} disabled={!id}>
          {id
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" className="aspect-video w-full object-cover" loading="lazy" />
            : <span className="flex aspect-video items-center justify-center bg-tint text-xs text-ink-muted">{String(r.kind).replace(/_/g, " ")}</span>}
          {share > 0 && !done && <span className="absolute inset-x-0 bottom-0 h-1 bg-black/40"><span className="block h-1 bg-signal" style={{ width: `${share}%` }} /></span>}
          {done && <span className="absolute right-1 top-1 rounded-full bg-ok px-1.5 text-[11px] font-bold text-white">✓</span>}
        </button>
        <div className="min-w-0 flex-1">
          <button onClick={id ? onPlay : () => window.open(String(r.url), "_blank", "noopener")} className="block text-left text-sm font-semibold leading-snug hover:underline"><span className="mr-1 text-ink-faint">{n}.</span>{r.title}</button>
          <p className="mt-1 text-xs text-ink-muted">
            {mins ? hm(mins) : "length unknown until played"}
            {" · "}{done ? (r.completedManually ? "done (ticked)" : "completed") : share > 0 ? `${share}% watched` : "not started"}
            {r.lastPosition > 5 && !done ? ` · resume at ${hm(r.lastPosition / 60)}` : ""}
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            <button className="rounded px-1.5 py-0.5 text-xs text-ink-muted hover:bg-tint" aria-pressed={!!r.bookmarked} onClick={() => act(async () => api.update("learning-resources", await api.get("learning-resources", r.id), { bookmarked: !r.bookmarked }), r.bookmarked ? "Bookmark removed." : "Bookmarked.")}>{r.bookmarked ? "★ Bookmarked" : "☆ Bookmark"}</button>
            {done
              ? <button className="rounded px-1.5 py-0.5 text-xs text-ink-muted hover:bg-tint" onClick={() => act(() => api.learning.reopen(r.id), "Marked as not done.")}>Undo done</button>
              : <button className="rounded px-1.5 py-0.5 text-xs text-ink-muted hover:bg-tint" title="For videos you watched in the YouTube app" onClick={() => act(() => api.learning.complete(r.id), "Marked as done.")}>Mark done</button>}
            <button className="rounded px-1.5 py-0.5 text-xs text-ink-muted hover:bg-tint" aria-expanded={notesOpen} onClick={() => setNotesOpen(!notesOpen)}>Notes{r.notes ? " •" : ""}</button>
            <a className="rounded px-1.5 py-0.5 text-xs text-ink-muted hover:bg-tint" href={String(r.url)} target="_blank" rel="noopener noreferrer">Open ↗</a>
            <button className="rounded px-1.5 py-0.5 text-xs text-danger-ink hover:bg-tint" onClick={() => act(() => api.remove("learning-resources", r.id), "Removed.")}>Remove</button>
          </div>
        </div>
      </div>
      {notesOpen && (
        <div className="mt-2">
          <label htmlFor={`note-${r.id}`} className="sr-only">Notes for {r.title}</label>
          <textarea id={`note-${r.id}`} rows={3} className="field text-sm" placeholder="Your notes for this lesson (private)" value={note} onChange={(e) => setNote(e.target.value)}
            onBlur={() => note !== (r.notes ?? "") && act(async () => api.update("learning-resources", await api.get("learning-resources", r.id), { notes: note }), "Notes saved.")} />
        </div>
      )}
    </li>
  );
}

function TopicView({ track, catName, threshold, acts }: { track: Rec; catName?: string; threshold: number; acts: Array<{ date: string; minutes: number }> }) {
  const qc = useQueryClient();
  const toast = useToast();
  const res = useQuery({ queryKey: ["topic-resources", track.id], queryFn: () => api.listAll("learning-resources", { parentId: track.id }) });
  const [playing, setPlaying] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const list = useMemo(() => [...(res.data ?? [])].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0)), [res.data]);
  const videos = list.filter(isVideo);
  const others = list.filter((r) => !isVideo(r));
  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: ["topic-resources", track.id] }), qc.invalidateQueries({ queryKey: ["learning-tracks-all"] }),
    qc.invalidateQueries({ queryKey: ["learning-activity-all"] }), qc.invalidateQueries({ queryKey: ["learning-stats"] }),
  ]);
  const resume = videos.find((v) => v.status !== "completed" && Number(v.lastPosition ?? 0) > 5) ?? videos.find((v) => v.status !== "completed");
  const current = videos.find((v) => v.id === playing) ?? null;
  useEffect(() => { setPlaying(null); }, [track.id]);

  const done = videos.filter((v) => v.status === "completed").length;
  const partial = videos.filter((v) => v.status !== "completed" && Number(v.watchedMinutes ?? 0) > 0).length;
  const totalMin = videos.reduce((s, v) => s + videoMinutes(v), 0);
  const watchedMin = videos.reduce((s, v) => s + (v.status === "completed" ? videoMinutes(v) : Math.min(videoMinutes(v) || Infinity, Number(v.watchedMinutes ?? 0))), 0);
  const remaining = Math.max(0, totalMin - watchedMin);
  const unknown = videos.filter((v) => !videoMinutes(v)).length;
  const daysLeft = estimateDaysLeft(remaining, acts, isoDay(new Date()));

  return (
    <div className="grid min-w-0 gap-4">
      <header className="glass-card p-4">
        <p className="text-xs text-ink-muted">{catName ?? track.category}</p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-2xl font-semibold">{track.name}</h1>
          {resume && <button className="btn btn-primary" onClick={() => setPlaying(resume.id)}>{Number(resume.lastPosition ?? 0) > 5 ? "Resume" : "Start"}: {resume.title.slice(0, 40)}{resume.title.length > 40 ? "…" : ""}</button>}
        </div>
        <div className="mt-3 h-2 rounded-full bg-tint"><div className="h-2 rounded-full bg-ok" style={{ width: `${pct(done, videos.length)}%` }} /></div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
          {[["Videos", `${done} of ${videos.length} done`], ["In progress", String(partial)], ["Total length", totalMin ? `${hm(totalMin)}${unknown ? ` + ${unknown} unknown` : ""}` : "—"], ["Remaining", remaining ? `${hm(remaining)}${daysLeft ? ` · ~${daysLeft} days` : ""}` : videos.length && done === videos.length ? "Finished" : "—"]].map(([k, v]) => (
            <div key={k}><dt className="text-xs text-ink-muted">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>
          ))}
        </dl>
      </header>

      {current && (
        <section className="grid gap-2" aria-label="Now playing">
          <YouTubePlayer key={current.id} videoId={ytId(String(current.url))!} start={Number(current.lastPosition ?? 0)} title={current.title}
            onReport={async (r) => {
              try {
                const out = await api.learning.playback(current.id, { ...r, threshold });
                if (out.completedNow) toast({ kind: "ok", text: `“${current.title.slice(0, 50)}” completed.` });
                await refresh();
              } catch { /* progress is retried on the next report */ }
            }} />
          <p className="text-xs text-ink-faint">Progress counts the parts you actually play here. Skipping ahead doesn&apos;t count; a video completes at {Math.round(threshold * 100)}% watched. Watched it in the YouTube app instead? Use &quot;Mark done&quot;.</p>
        </section>
      )}

      <section className="glass-card grid gap-3 p-4">
        <AddLinks track={track} resources={list} onDone={refresh} />
      </section>

      <section aria-label="Lessons" className="grid gap-2">
        <h2 className="font-semibold">Lessons <span className="text-sm font-normal text-ink-muted">{videos.length}</span></h2>
        {res.isLoading ? <div className="skeleton h-40" /> : !videos.length
          ? <p className="glass-card p-6 text-center text-sm text-ink-muted">No videos yet. Paste a YouTube video or playlist link above.</p>
          : <ol className="grid gap-2">{videos.map((v, i) => <LessonRow key={v.id} r={v} n={i + 1} active={v.id === playing} onPlay={() => { setPlaying(v.id); document.getElementById("ws-scroll")?.scrollTo({ top: 0, behavior: "smooth" }); }} onChanged={refresh} />)}</ol>}
      </section>

      {others.length > 0 && (
        <section className="grid gap-2" aria-label="Other resources">
          <h2 className="font-semibold">Other resources <span className="text-sm font-normal text-ink-muted">{others.length}</span></h2>
          <ol className="grid gap-2">{others.map((v, i) => <LessonRow key={v.id} r={v} n={i + 1} active={false} onPlay={() => undefined} onChanged={refresh} />)}</ol>
        </section>
      )}

      <details className="glass-card p-4" open={showAll} onToggle={(e) => setShowAll((e.target as HTMLDetailsElement).open)}>
        <summary className="cursor-pointer font-semibold">All resources and topic settings</summary>
        <p className="mt-1 text-xs text-ink-muted">Courses, documents, file uploads, logging time by hand, order and target date.</p>
        {showAll && <div className="mt-4"><TrackDetail trackId={track.id} /></div>}
      </details>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Right panel                                                         */
/* ------------------------------------------------------------------ */

function Insights({ acts, tracks, track, threshold }: { acts: Array<{ date: string; minutes: number }>; tracks: Rec[]; track?: Rec; threshold: number }) {
  const qc = useQueryClient();
  const toast = useToast();
  const goals = useQuery({ queryKey: ["goals-upcoming"], queryFn: () => api.listAll("goals") });
  const prefs = useQuery({ queryKey: ["preferences"], queryFn: () => api.listAll("preferences") });
  const [note, setNote] = useState(track?.notes ?? "");
  useEffect(() => setNote(track?.notes ?? ""), [track?.id, track?.notes]);
  const today = isoDay(new Date());
  const weekStart = addDays(today, -6), monthStart = `${today.slice(0, 8)}01`;
  const day = minutesBetween(acts, today, today), week = minutesBetween(acts, weekStart, today), month = minutesBetween(acts, monthStart, today);
  const byDay = new Map<string, number>(); for (const a of acts) byDay.set(a.date, (byDay.get(a.date) ?? 0) + a.minutes);
  let streak = 0; for (let d = byDay.get(today) ? today : addDays(today, -1); byDay.get(d); d = addDays(d, -1)) streak++;
  const last7 = Array.from({ length: 7 }, (_, i) => { const d = addDays(today, i - 6); return { d, m: byDay.get(d) ?? 0 }; });
  const max = Math.max(30, ...last7.map((x) => x.m));
  const activeDays30 = Array.from({ length: 30 }, (_, i) => addDays(today, -i)).filter((d) => byDay.get(d)).length;
  const byTrack = new Map<string, number>(); for (const a of acts as Array<{ date: string; minutes: number; trackId?: string }>) if (a.trackId && a.date >= monthStart) byTrack.set(a.trackId, (byTrack.get(a.trackId) ?? 0) + a.minutes);
  const top = [...byTrack].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, m]) => ({ name: tracks.find((t) => t.id === id)?.name ?? "Topic", m }));
  const attention = tracks.filter((t) => t.status === "in_progress" && t.lastActivityAt && t.lastActivityAt < addDays(today, -14)).slice(0, 3);
  const upcoming = (goals.data ?? []).filter((g) => g.status !== "completed" && g.status !== "archived" && g.targetDate).sort((a, b) => String(a.targetDate).localeCompare(String(b.targetDate))).slice(0, 3);
  const setThreshold = async (v: number) => {
    try {
      const cur = (prefs.data ?? []).find((p) => p.key === "learning.threshold");
      if (cur) await api.update("preferences", await api.get("preferences", cur.id), { value: v }); else await api.create("preferences", { key: "learning.threshold", value: v });
      await qc.invalidateQueries({ queryKey: ["preferences"] }); toast({ kind: "ok", text: `Videos now complete at ${Math.round(v * 100)}% watched.` });
    } catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  return (
    <aside className="grid content-start gap-4">
      <section className="glass-card p-4">
        <h2 className="font-semibold">Learning time</h2>
        <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
          {[["Today", day], ["7 days", week], ["This month", month]].map(([k, v]) => <div key={k as string}><dt className="text-xs text-ink-muted">{k}</dt><dd className="text-lg font-semibold tabular-nums">{hm(v as number)}</dd></div>)}
        </dl>
        <div className="mt-3 flex h-16 items-end gap-1" role="img" aria-label={`Last 7 days: ${last7.map((x) => `${x.m} minutes`).join(", ")}`}>
          {last7.map((x) => <div key={x.d} className="flex flex-1 flex-col items-center gap-1"><div className={`w-full rounded-t-[3px] ${x.d === today ? "bg-signal" : "bg-[var(--bar-quiet)]"}`} style={{ height: `${Math.max(2, (x.m / max) * 52)}px` }} /><span className="text-[10px] text-ink-faint">{new Date(`${x.d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "narrow", timeZone: "UTC" })}</span></div>)}
        </div>
        <p className="mt-2 text-sm"><b className="tabular-nums">{streak}</b> day streak · active {activeDays30} of the last 30 days</p>
      </section>
      {(top.length > 0 || attention.length > 0) && (
        <section className="glass-card p-4 text-sm">
          {top.length > 0 && <><h2 className="font-semibold">Most studied this month</h2><ul className="mt-1 grid gap-1">{top.map((t) => <li key={t.name} className="flex justify-between"><span className="truncate">{t.name}</span><span className="tabular-nums text-ink-muted">{hm(t.m)}</span></li>)}</ul></>}
          {attention.length > 0 && <><h2 className="mt-3 font-semibold">Needs attention</h2><ul className="mt-1 grid gap-1 text-ink-muted">{attention.map((t) => <li key={t.id}>{t.name}: no study for 2+ weeks</li>)}</ul></>}
        </section>
      )}
      {track && (
        <section className="glass-card p-4">
          <h2 className="font-semibold">Notes for {track.name}</h2>
          <label htmlFor="topic-notes" className="sr-only">Topic notes</label>
          <textarea id="topic-notes" rows={5} className="field mt-2 text-sm" placeholder="Key points, commands, questions (private)" value={note} onChange={(e) => setNote(e.target.value)}
            onBlur={async () => { if (note === (track.notes ?? "")) return; try { await api.update("learning-tracks", await api.get("learning-tracks", track.id), { notes: note }); await qc.invalidateQueries({ queryKey: ["learning-tracks-all"] }); toast({ kind: "ok", text: "Notes saved." }); } catch (x) { toast({ kind: "error", text: errText(x) }); } }} />
        </section>
      )}
      <section className="glass-card p-4 text-sm">
        <h2 className="font-semibold">Upcoming goals</h2>
        {upcoming.length ? <ul className="mt-1 grid gap-1">{upcoming.map((g) => <li key={g.id} className="flex justify-between gap-2"><span className="truncate">{g.title}</span><span className="shrink-0 tabular-nums text-ink-muted">{new Date(`${g.targetDate}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}</span></li>)}</ul> : <p className="mt-1 text-ink-muted">No goals with a target date. Add one in Goals.</p>}
      </section>
      <section className="glass-card p-4 text-sm">
        <label htmlFor="lt-threshold" className="font-semibold">Count a video as complete at</label>
        <select id="lt-threshold" className="field mt-2" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))}>
          {[0.8, 0.85, 0.9, 0.95, 1].map((v) => <option key={v} value={v}>{Math.round(v * 100)}% watched</option>)}
        </select>
      </section>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function LearningHub() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const { cats, tracks, acts, prefs } = useLearningData();
  const [drawer, setDrawer] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const selectedId = params.get("topic") ?? undefined;
  const all = tracks.data ?? [];
  const actList = useMemo(() => (acts.data ?? []).map((a) => ({ date: String(a.date), minutes: Number(a.minutes ?? 0), trackId: String(a.trackId ?? "") })), [acts.data]);
  const threshold = Number((prefs.data ?? []).find((p) => p.key === "learning.threshold")?.value ?? DEFAULT_COMPLETION_THRESHOLD);
  const fallback = [...all].filter((t) => t.status === "in_progress").sort((a, b) => String(b.lastActivityAt ?? "").localeCompare(String(a.lastActivityAt ?? "")))[0];
  const track = all.find((t) => t.id === selectedId) ?? (selectedId ? undefined : fallback);
  const pick = (id: string) => { setDrawer(false); router.push(`/app/learning?topic=${id}`); };

  // First visit: build the standard categories and topics once.
  useEffect(() => {
    if (!cats.data || cats.data.length || seeding || !tracks.data) return;
    setSeeding(true);
    fetch("/api/learning/seed", { method: "POST" }).then(async (r) => {
      if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error?.message ?? "Couldn't set up topics.");
      await Promise.all([qc.invalidateQueries({ queryKey: ["learning-categories"] }), qc.invalidateQueries({ queryKey: ["learning-tracks-all"] })]);
    }).catch((x) => toast({ kind: "error", text: errText(x) })).finally(() => setSeeding(false));
  }, [cats.data, tracks.data, seeding, qc, toast]);

  const totals = all.reduce((s, t) => ({ tot: s.tot + Number(t.totalResources ?? 0), done: s.done + Number(t.completedResources ?? 0) }), { tot: 0, done: 0 });
  const catName = new Map((cats.data ?? []).map((c) => [c.id, c.name]));
  if (cats.isError || tracks.isError) return <p role="alert" className="glass-card p-4 text-danger-ink">Could not load learning: {errText(cats.error ?? tracks.error)}</p>;
  if (!cats.data || !tracks.data || seeding) return <div className="grid gap-3"><p className="text-sm text-ink-muted">{seeding ? "Setting up your learning topics…" : "Loading…"}</p><div className="skeleton h-80" /></div>;

  const sidebar = <Sidebar cats={cats.data} tracks={all} selected={track?.id} onPick={pick} />;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-ink-muted">{totals.done} of {totals.tot} lessons done · {pct(totals.done, totals.tot)}% overall · {all.filter((t) => t.status === "completed").length} topics completed</p>
          <h1 className="text-2xl font-semibold">Learning</h1>
        </div>
        <button className="btn btn-quiet lg:hidden" onClick={() => setDrawer(true)} aria-expanded={drawer} aria-controls="learning-drawer">☰ Topics</button>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[250px_minmax(0,1fr)_280px]">
        <div className="hidden lg:block"><div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto overflow-x-hidden pr-1">{sidebar}</div></div>
        <div className="min-w-0">
          {track ? <TopicView key={track.id} track={track} catName={catName.get(track.categoryId ?? "")} threshold={threshold} acts={actList} />
            : <div className="glass-card p-8 text-center"><p className="text-lg font-semibold">Pick a topic to start</p><p className="mt-1 text-sm text-ink-muted">Open a category in the topic list, choose a topic and paste its YouTube links. Progress is tracked as you watch.</p><button className="btn btn-primary mt-4 lg:hidden" onClick={() => setDrawer(true)}>Choose a topic</button></div>}
        </div>
        <div className="min-w-0 lg:col-start-2 xl:col-start-auto"><Insights acts={actList} tracks={all} track={track} threshold={threshold} /></div>
      </div>
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Learning topics" id="learning-drawer">
          <button className="absolute inset-0 bg-black/50" aria-label="Close topics" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-[86%] max-w-[340px] overflow-y-auto bg-midnight p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))] shadow-xl">
            <div className="mb-3 flex items-center justify-between"><p className="font-semibold">Topics</p><button className="btn btn-quiet px-3" onClick={() => setDrawer(false)}>Close</button></div>
            {sidebar}
          </div>
        </div>
      )}
    </div>
  );
}
