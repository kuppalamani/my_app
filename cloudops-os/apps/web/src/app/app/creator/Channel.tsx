"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ROADMAP_STEPS } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";

export const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

export function NewChannel({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState("youtube");
  const [err, setErr] = useState<string | null>(null);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr("Give the channel a working name. You can change it later.");
    try {
      const c = await api.create("creator-channels", { name: name.trim(), platform });
      await qc.invalidateQueries({ queryKey: ["creator-channels"] });
      toast({ kind: "ok", text: "Channel added. Work through the roadmap from step 1." });
      setName(""); onCreated(c.id); onClose();
    } catch (x) { setErr(errText(x)); }
  };
  return (
    <Dialog open={open} onClose={onClose} title="New channel">
      <form onSubmit={create} noValidate className="grid gap-3">
        <div><label htmlFor="nc-n" className="mb-1 block text-sm text-ink-muted">Working name</label><input id="nc-n" className="field" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><label htmlFor="nc-p" className="mb-1 block text-sm text-ink-muted">Platform</label><select id="nc-p" className="field" value={platform} onChange={(e) => setPlatform(e.target.value)}><option value="youtube">YouTube</option><option value="instagram">Instagram</option></select></div>
        {err && <p role="alert" className="text-sm text-[#ff9aa0]">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary">Add channel</button></div>
      </form>
    </Dialog>
  );
}

export function Channel({ channel }: { channel: Rec }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ name: "", niche: "", audienceAge: "" });
  const [rows, setRows] = useState<Array<[string, string]>>([]);
  useEffect(() => {
    setF({ name: channel.name ?? "", niche: channel.niche ?? "", audienceAge: channel.audienceAge ?? "" });
    setRows(Object.entries((channel.monetizationThresholds ?? {}) as Record<string, number>).map(([k, v]) => [k, String(v)]));
  }, [channel]);
  const done = new Set<number>((channel.roadmapDone ?? []) as number[]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["creator-channels"] });

  const toggle = async (n: number) => {
    const next = new Set(done); if (next.has(n)) next.delete(n); else next.add(n);
    const arr = [...next].sort((a, b) => a - b);
    const firstOpen = ROADMAP_STEPS.findIndex((_, i) => !next.has(i + 1)) + 1 || 15;
    try { await api.update("creator-channels", channel, { roadmapDone: arr, roadmapStep: firstOpen }); await refresh(); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const thresholds: Record<string, number> = {};
    for (const [k, v] of rows) { if (!k.trim()) continue; const n = Number(v); if (!Number.isFinite(n) || n < 0) return toast({ kind: "error", text: `“${k}” needs a number.` }); thresholds[k.trim()] = n; }
    try {
      await api.update("creator-channels", channel, { name: f.name.trim() || channel.name, niche: f.niche.trim() || undefined, audienceAge: f.audienceAge.trim() || undefined, monetizationThresholds: thresholds });
      await refresh(); toast({ kind: "ok", text: "Channel saved." });
    } catch (x) { toast({ kind: "error", text: errText(x) }); }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <section className="glass-panel p-5" aria-labelledby="rm-h">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="rm-h" className="font-display text-xl font-semibold">Setup roadmap</h2>
          <p className="text-sm text-ink-muted">{done.size} of {ROADMAP_STEPS.length} done</p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#1a1a1a]"><div className="h-full rounded-full bg-signal" style={{ width: `${(done.size / ROADMAP_STEPS.length) * 100}%` }} /></div>
        <ol className="mt-4 grid gap-1">{ROADMAP_STEPS.map((s, i) => {
          const n = i + 1, isDone = done.has(n), next = !isDone && n === (ROADMAP_STEPS.findIndex((_, j) => !done.has(j + 1)) + 1);
          return (
            <li key={s}>
              <label className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ${next ? "bg-[#1a0d0c] ring-1 ring-[#5c1a17]" : "hover:bg-[#141414]"}`}>
                <input type="checkbox" className="h-4 w-4 accent-[#f04a44]" checked={isDone} onChange={() => toggle(n)} />
                <span className="w-6 text-sm tabular-nums text-ink-faint">{n}</span>
                <span className={isDone ? "text-ink-faint line-through" : ""}>{s}</span>
                {next && <span className="ml-auto text-xs text-signal">Next</span>}
              </label>
            </li>
          );
        })}</ol>
      </section>
      <form onSubmit={save} className="glass-panel grid content-start gap-3 p-5" aria-labelledby="cs-h">
        <h2 id="cs-h" className="font-display text-xl font-semibold">Channel</h2>
        <div><label htmlFor="ch-n" className="mb-1 block text-sm text-ink-muted">Name</label><input id="ch-n" className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label htmlFor="ch-ni" className="mb-1 block text-sm text-ink-muted">Niche</label><input id="ch-ni" className="field" placeholder="Early science stories" value={f.niche} onChange={(e) => setF({ ...f, niche: e.target.value })} /></div>
        <div><label htmlFor="ch-a" className="mb-1 block text-sm text-ink-muted">Audience age</label><input id="ch-a" className="field" placeholder="3–6" value={f.audienceAge} onChange={(e) => setF({ ...f, audienceAge: e.target.value })} /></div>
        <div className="mt-2 border-t border-[#1f1f1f] pt-3">
          <h3 className="font-semibold">Monetization requirements</h3>
          <p className="mt-1 text-xs text-ink-faint">Platform rules change, so these are your own notes. Check the platform&apos;s current requirements and update them here.</p>
          <ul className="mt-3 grid gap-2">{rows.map(([k, v], i) => (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_100px_auto] gap-2">
              <label className="sr-only" htmlFor={`mt-k${i}`}>Requirement</label><input id={`mt-k${i}`} className="field" value={k} onChange={(e) => setRows(rows.map((r, j) => (j === i ? [e.target.value, r[1]] : r)))} />
              <label className="sr-only" htmlFor={`mt-v${i}`}>Value</label><input id={`mt-v${i}`} className="field" inputMode="numeric" value={v} onChange={(e) => setRows(rows.map((r, j) => (j === i ? [r[0], e.target.value] : r)))} />
              <button type="button" className="text-sm text-ink-muted hover:text-[#ff9aa0]" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`Remove ${k}`}>Remove</button>
            </li>))}</ul>
          <button type="button" className="btn btn-quiet mt-2" onClick={() => setRows([...rows, ["", ""]])}>Add requirement</button>
        </div>
        <div className="flex justify-end"><button className="btn btn-primary">Save channel</button></div>
      </form>
    </div>
  );
}
