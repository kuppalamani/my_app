"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { parseLearningUrl } from "@cloudops/core";
import { api, ApiError, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";
import { ProgressRing, WeekBars } from "@/components/learning/Charts";
import { TRACK_STATUSES, label, useStats } from "./Learning";

const KINDS = ["youtube_video", "youtube_playlist", "youtube_channel", "course", "documentation", "article", "github"] as const;
const MAX_UPLOAD = 4 * 1024 * 1024;
const UPLOAD_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.gif,.txt,.md,.csv,.json,.docx,.pptx,.xlsx,.zip";
const KIND_LABEL: Record<string, string> = {
  youtube_video: "YouTube video", youtube_playlist: "YouTube playlist", youtube_channel: "YouTube channel",
  course: "Course", documentation: "Documentation", article: "Article", github: "GitHub", file: "Uploaded file",
};
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

function useInvalidate(trackId: string) {
  const qc = useQueryClient();
  return () => Promise.all([
    qc.invalidateQueries({ queryKey: ["learning-tracks"] }),
    qc.invalidateQueries({ queryKey: ["learning-track", trackId] }),
    qc.invalidateQueries({ queryKey: ["learning-resources", trackId] }),
    qc.invalidateQueries({ queryKey: ["learning-stats"] }),
  ]);
}

function AddResource({ track, count, open, onClose }: { track: Rec; count: number; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const invalidate = useInvalidate(track.id);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<string>("youtube_video");
  const [items, setItems] = useState(1);
  const [minutes, setMinutes] = useState(30);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [importNote, setImportNote] = useState<string | null>(null);
  const [mode, setMode] = useState<"link" | "upload">("link");
  const [file, setFile] = useState<File | null>(null);
  const [max, setMax] = useState(50);
  const parsed = useMemo(() => (url ? parseLearningUrl(url) : null), [url]);
  const isPlaylist = parsed?.kind === "youtube_playlist";
  const isChannel = parsed?.kind === "youtube_channel";

  const reset = () => { setUrl(""); setTitle(""); setKind("youtube_video"); setItems(1); setMinutes(30); setErr(null); setImportNote(null); setFile(null); setMode("link"); };
  const close = () => { reset(); onClose(); };
  const onUrl = (v: string) => {
    setUrl(v); setImportNote(null);
    const p = v ? parseLearningUrl(v) : null;
    if (p) setKind(p.kind);
  };

  const importAll = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await api.learning.importPlaylist(track.id, url, isChannel ? max : undefined);
      await invalidate();
      toast({ kind: "ok", text: `Imported ${r.imported} videos${r.source ? ` from ${r.source}` : ""}${r.skipped ? ` (${r.skipped} already in this track)` : ""}.` });
      close();
    } catch (e) {
      if (e instanceof ApiError && e.status === 501) {
        setImportNote(`YouTube import isn't switched on yet: add a YouTube Data API key (YOUTUBE_API_KEY) in your hosting settings. You can still add the ${isChannel ? "channel" : "playlist"} as one item below.`);
      } else setErr(errText(e));
    } finally { setBusy(false); }
  };

  const upload = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!file) return setErr("Choose a file to upload.");
    if (file.size > MAX_UPLOAD) return setErr("That file is over 4 MB. For videos, upload to YouTube (unlisted works) and paste the link instead.");
    setBusy(true); setErr(null);
    try {
      await api.learning.upload(track.id, file, title.trim() || file.name.replace(/\.[^.]+$/, ""), { order: count, locked: Boolean(track.sequenced) && count > 0 });
      await invalidate();
      toast({ kind: "ok", text: `Uploaded “${file.name}”.` });
      close();
    } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };

  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!title.trim()) return setErr("Give it a title.");
    if (!parsed && !/^https?:\/\//.test(url.trim())) return setErr("Paste a full link starting with https://");
    setBusy(true); setErr(null);
    try {
      await api.create("learning-resources", {
        trackId: track.id, title: title.trim(), url: url.trim(), kind,
        order: count, totalItems: Math.max(1, items), totalMinutes: Math.max(0, minutes),
        status: track.sequenced && count > 0 ? "locked" : "available",
      });
      await invalidate();
      toast({ kind: "ok", text: `Added “${title.trim()}”.` });
      close();
    } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onClose={close} title="Add a video, channel, file or link">
      <div role="tablist" aria-label="How to add" className="mb-4 inline-flex rounded-xl border border-[#1f1f1f] p-1">
        {([["link", "Paste a link"], ["upload", "Upload a file"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => { setMode(k); setErr(null); }}
            className={`rounded-lg px-4 py-2 text-sm ${mode === k ? "bg-[#1a1a1a] font-semibold text-ink" : "text-ink-muted"}`}>{l}</button>
        ))}
      </div>
      {mode === "upload" ? (
        <form key="upload" onSubmit={upload} noValidate className="grid gap-4">
          <div>
            <label htmlFor="lr-file" className="mb-1 block text-sm text-ink-muted">File</label>
            <input id="lr-file" type="file" accept={UPLOAD_ACCEPT} className="field" onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, "")); }} />
            <p className="mt-1 text-xs text-ink-faint">Notes, PDFs, slides, images or code samples, up to 4 MB. Stored privately: only you can open them.</p>
          </div>
          <div>
            <label htmlFor="lr-ftitle" className="mb-1 block text-sm text-ink-muted">Title</label>
            <input id="lr-ftitle" className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          {err && <p role="alert" className="text-sm text-[#ff9aa0]">{err}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-quiet" onClick={close}>Cancel</button>
            <button className="btn btn-primary" disabled={busy}>{busy ? "Uploading…" : "Upload"}</button>
          </div>
        </form>
      ) : (
      <form key="link" onSubmit={save} noValidate className="grid gap-4">
        <div>
          <label htmlFor="lr-url" className="mb-1 block text-sm text-ink-muted">Link</label>
          <input id="lr-url" className="field" inputMode="url" placeholder="YouTube video, playlist or channel (youtube.com/@name), course or docs link" value={url} onChange={(e) => onUrl(e.target.value)} />
          {parsed && <p className="mt-1 text-sm text-ink-muted">Looks like a {KIND_LABEL[parsed.kind].toLowerCase()}.</p>}
        </div>
        {(isPlaylist || isChannel) && (
          <div className="rounded-xl border border-[#2c2c2c] p-4">
            <p className="text-sm">{isChannel
              ? `Import this channel's latest videos, oldest first, each as its own item${track.sequenced ? ", unlocked one at a time" : ""}.`
              : `Import every video in this playlist as its own item${track.sequenced ? ", unlocked one at a time" : ""}.`}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {isChannel && <><label htmlFor="lr-max" className="text-sm text-ink-muted">Latest</label>
                <select id="lr-max" className="field w-auto" value={max} onChange={(e) => setMax(Number(e.target.value))}>{[10, 25, 50, 100, 200].map((n) => <option key={n} value={n}>{n} videos</option>)}</select></>}
              <button type="button" className="btn btn-accent" disabled={busy} onClick={importAll}>{busy ? "Importing…" : "Import videos from YouTube"}</button>
            </div>
            {importNote && <p role="status" className="mt-3 text-sm text-warn">{importNote}</p>}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="lr-title" className="mb-1 block text-sm text-ink-muted">Title</label>
            <input id="lr-title" className="field" placeholder="For example, VPC deep dive" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label htmlFor="lr-kind" className="mb-1 block text-sm text-ink-muted">Type</label>
            <select id="lr-kind" className="field" value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="lr-items" className="mb-1 block text-sm text-ink-muted">Lessons</label>
              <input id="lr-items" type="number" min={1} className="field" value={items} onChange={(e) => setItems(Number(e.target.value))} />
            </div>
            <div>
              <label htmlFor="lr-min" className="mb-1 block text-sm text-ink-muted">Minutes</label>
              <input id="lr-min" type="number" min={0} className="field" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
            </div>
          </div>
        </div>
        {err && <p role="alert" className="text-sm text-[#ff9aa0]">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-quiet" onClick={close}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{isPlaylist || isChannel ? "Add as one item" : "Add"}</button>
        </div>
      </form>
      )}
    </Dialog>
  );
}

function LogTime({ r, onDone }: { r: Rec; onDone: () => void }) {
  const toast = useToast();
  const invalidate = useInvalidate(r.trackId);
  const [minutes, setMinutes] = useState(30);
  const [done, setDone] = useState(Number(r.completedItems ?? 0));
  const [busy, setBusy] = useState(false);
  const total = Number(r.totalItems ?? 1);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      const res = await api.learning.progress(r.id, { minutes: Math.max(1, minutes), completedItems: Math.min(total, Math.max(0, done)) });
      await invalidate();
      toast({ kind: "ok", text: res.resource.status === "completed" ? `Finished “${r.title}”.${res.unlocked ? ` Next up: ${res.unlocked.title}.` : ""}` : `Logged ${minutes} min.` });
      onDone();
    } catch (err) { toast({ kind: "error", text: errText(err) }); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-3 rounded-xl border border-[#2c2c2c] p-3">
      <div>
        <label htmlFor={`lt-m-${r.id}`} className="mb-1 block text-xs text-ink-muted">Minutes spent</label>
        <input id={`lt-m-${r.id}`} type="number" min={1} max={1440} className="field w-28" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
      </div>
      {total > 1 && (
        <div>
          <label htmlFor={`lt-i-${r.id}`} className="mb-1 block text-xs text-ink-muted">Lessons done (of {total})</label>
          <input id={`lt-i-${r.id}`} type="number" min={0} max={total} className="field w-28" value={done} onChange={(e) => setDone(Number(e.target.value))} />
        </div>
      )}
      <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      <button type="button" className="btn btn-quiet" onClick={onDone}>Cancel</button>
    </form>
  );
}

function ResourceRow({ r, n }: { r: Rec; n: number }) {
  const toast = useToast();
  const invalidate = useInvalidate(r.trackId);
  const [logging, setLogging] = useState(false);
  const [watching, setWatching] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = r.status === "locked";
  const video = useMemo(() => { const p = parseLearningUrl(String(r.url ?? "")); return p?.kind === "youtube_video" || (p?.kind === "youtube_playlist" && p.videoId) ? (p as { videoId?: string }).videoId ?? null : null; }, [r.url]);
  const done = r.status === "completed";
  const total = Number(r.totalItems ?? 1);
  const complete = async () => {
    setBusy(true);
    try {
      const res = await api.learning.complete(r.id);
      await invalidate();
      toast({ kind: "ok", text: res.unlocked ? `Completed. Next up: ${res.unlocked.title}.` : res.track.status === "completed" ? "Track complete. Well done." : "Completed." });
    } catch (e) { toast({ kind: "error", text: errText(e) }); } finally { setBusy(false); }
  };
  const remove = async () => {
    try { await api.remove("learning-resources", r.id); await invalidate(); toast({ kind: "info", text: `Removed “${r.title}”.` }); }
    catch (e) { toast({ kind: "error", text: errText(e) }); }
  };
  return (
    <li className={`glass-card p-4 ${locked ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-start gap-3">
        <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${done ? "bg-[#d02c27] text-white" : "bg-indigo text-ink-muted"}`}>{done ? "✓" : locked ? "🔒" : n}</span>
        <div className="min-w-0 flex-1">
          <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-signal">{r.title}</a>
          <p className="text-sm text-ink-muted">
            {KIND_LABEL[r.kind] ?? r.kind}
            {total > 1 ? ` · ${r.completedItems ?? 0} of ${total} lessons` : ""}
            {Number(r.totalMinutes) ? ` · ${r.totalMinutes} min` : ""}
            {done && r.completedAt ? ` · finished ${String(r.completedAt).slice(0, 10)}` : ""}
            {locked ? " · unlocks after the one before" : ""}
          </p>
          {r.practiceTask && !locked && (
            <p className="mt-2 border-l-2 border-[#5c1a17] pl-3 text-sm"><span className="font-medium text-signal">Practice: </span><span className="text-ink-muted">{r.practiceTask}</span></p>
          )}
        </div>
        {!locked && !done && (
          <div className="flex gap-2">
            {video && <button className="btn btn-quiet" onClick={() => setWatching((v) => !v)} aria-expanded={watching}>{watching ? "Close video" : "Watch here"}</button>}
            <button className="btn btn-quiet" onClick={() => setLogging((v) => !v)} aria-expanded={logging}>Log time</button>
            <button className="btn btn-accent" disabled={busy} onClick={complete}>{busy ? "Saving…" : "Mark complete"}</button>
          </div>
        )}
        {(locked || done) && <button className="btn btn-quiet text-sm" onClick={remove} aria-label={`Remove ${r.title}`}>Remove</button>}
      </div>
      {watching && video && (
        <div className="mt-4 aspect-video w-full overflow-hidden rounded-xl bg-black">
          {/* Official YouTube player (privacy-enhanced mode); nothing is scraped or downloaded. */}
          <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video)}?rel=0`} title={r.title}
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
        </div>
      )}
      {logging && <LogTime r={r} onDone={() => setLogging(false)} />}
    </li>
  );
}

export function TrackDetail({ trackId }: { trackId: string }) {
  const toast = useToast();
  const invalidate = useInvalidate(trackId);
  const [adding, setAdding] = useState(false);
  const track = useQuery({ queryKey: ["learning-track", trackId], queryFn: () => api.get("learning-tracks", trackId) });
  const resources = useQuery({ queryKey: ["learning-resources", trackId], queryFn: () => api.list("learning-resources", { parentId: trackId, limit: "500" }) });
  const stats = useStats(trackId);

  const sorted = useMemo(() => [...(resources.data?.items ?? [])].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0)), [resources.data]);
  const index = new Map(sorted.map((r, i) => [r.id, i + 1]));
  const open = sorted.filter((r) => r.status === "available" || r.status === "in_progress");
  const locked = sorted.filter((r) => r.status === "locked");
  const done = sorted.filter((r) => r.status === "completed");

  const patch = async (p: Record<string, unknown>) => {
    if (!track.data) return;
    try { await api.update("learning-tracks", track.data, p); await invalidate(); }
    catch (e) { toast({ kind: "error", text: errText(e) }); }
  };

  if (track.isError) return (
    <div className="glass-card p-6">
      <p role="alert" className="text-[#ff9aa0]">This track could not load: {errText(track.error)}</p>
      <Link href="/app/learning" className="btn btn-quiet mt-4">Back to Learning</Link>
    </div>
  );
  if (!track.data) return <div className="skeleton h-64" />;
  const t = track.data;

  return (
    <div>
      <Link href="/app/learning" className="text-sm text-ink-muted hover:text-ink">← All tracks</Link>
      <div className="mt-3 flex flex-wrap items-center gap-5">
        <ProgressRing pct={Number(t.progressPct ?? 0)} size={96} label={t.name} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-ink-muted">{t.category}{t.targetDate ? ` · target ${t.targetDate}` : ""}</p>
          <h1 className="text-4xl font-semibold">{t.name}</h1>
          <p className="text-ink-muted">{`${t.completedResources ?? 0} of ${t.totalResources ?? 0} items · ${t.completedHours ?? 0} of ${t.estimatedHours ?? 0} h`}</p>
        </div>
        <button className="btn btn-primary" onClick={() => setAdding(true)}>Add item</button>
      </div>

      <div className="glass-card mt-5 flex flex-wrap items-center gap-5 p-3">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-ink-muted">Status</span>
          <select className="field w-auto" value={t.status} onChange={(e) => patch({ status: e.target.value })}>
            {TRACK_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[#f04a44]" checked={!!t.sequenced} onChange={(e) => patch({ sequenced: e.target.checked })} />
          Go in order (unlock one at a time)
        </label>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid content-start gap-6">
          {resources.isLoading && <div className="skeleton h-40" />}
          {resources.data && sorted.length === 0 && (
            <div className="glass-card p-8 text-center">
              <p className="text-ink-muted">Nothing in this track yet. Paste a YouTube playlist, course or docs link to start.</p>
              <button className="btn btn-primary mt-4" onClick={() => setAdding(true)}>Add item</button>
            </div>
          )}
          {open.length > 0 && <section aria-labelledby="h-next"><h2 id="h-next" className="mb-3 font-display text-lg font-semibold">Up next</h2><ul className="grid gap-3">{open.map((r) => <ResourceRow key={r.id} r={r} n={index.get(r.id)!} />)}</ul></section>}
          {locked.length > 0 && <section aria-labelledby="h-locked"><h2 id="h-locked" className="mb-3 font-display text-lg font-semibold">Locked <span className="text-ink-muted">({locked.length})</span></h2><ul className="grid gap-3">{locked.map((r) => <ResourceRow key={r.id} r={r} n={index.get(r.id)!} />)}</ul></section>}
          {done.length > 0 && <section aria-labelledby="h-done"><h2 id="h-done" className="mb-3 font-display text-lg font-semibold">Completed <span className="text-ink-muted">({done.length})</span></h2><ul className="grid gap-3">{done.map((r) => <ResourceRow key={r.id} r={r} n={index.get(r.id)!} />)}</ul></section>}
        </div>
        <aside className="glass-panel content-start p-5">{stats.data ? <WeekBars stats={stats.data} /> : <div className="skeleton h-40" />}</aside>
      </div>
      <AddResource track={t} count={sorted.length} open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
