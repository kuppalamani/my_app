"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useToast } from "@/components/app/Toaster";
import { errText } from "./Channel";

const CAT: Record<string, string> = { channel: "Channel", character: "Characters", story: "Stories", script: "Script", storyboard: "Storyboard", image: "Images", animation: "Animation", audio: "Audio", thumbnail: "Thumbnails", metadata: "Titles and descriptions", social: "Social", analytics: "Analytics" };
const varsOf = (body: string) => [...new Set([...body.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!))];
const human = (v: string) => v.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export function Prompts() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["prompt-templates"], queryFn: () => api.listAll("prompt-templates") });
  const [sel, setSel] = useState<string | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState("");
  const [title, setTitle] = useState("");
  const [search, setSearch] = useState("");
  const list = useMemo(() => (q.data ?? []).filter((t) => !search || `${t.title} ${t.body}`.toLowerCase().includes(search.toLowerCase())), [q.data, search]);
  const t = (q.data ?? []).find((x) => x.id === sel) ?? list[0];
  useEffect(() => { if (t) { setBody(t.body); setTitle(t.title); setEditing(false); } }, [t?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const vars = t ? varsOf(editing ? body : t.body) : [];
  const filled = t ? String(t.body).replace(/\{\{(\w+)\}\}/g, (_, v: string) => vals[v]?.trim() || `[${human(v)}]`) : "";
  const copy = async () => { try { await navigator.clipboard.writeText(filled); toast({ kind: "ok", text: "Prompt copied. Paste it into your AI tool." }); } catch { toast({ kind: "error", text: "Couldn't copy. Select the text and copy it yourself." }); } };
  const save = async () => {
    if (!t) return;
    try { await api.update("prompt-templates", t, { title: title.trim() || t.title, body, variables: varsOf(body) }); await qc.invalidateQueries({ queryKey: ["prompt-templates"] }); setEditing(false); toast({ kind: "ok", text: "Template saved." }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const add = async () => {
    try { const n = await api.create("prompt-templates", { key: `custom_${Date.now().toString(36)}`, title: "New prompt", category: "story", body: "Write a {{thing}} about {{topic}} for ages {{age_group}}.", variables: ["thing", "topic", "age_group"] }); await qc.invalidateQueries({ queryKey: ["prompt-templates"] }); setSel(n.id); setEditing(true); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };
  const groups = Object.keys(CAT).map((c) => [c, list.filter((x) => x.category === c)] as const).filter(([, l]) => l.length);

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="glass-panel max-h-[75vh] overflow-y-auto p-4">
        <div className="flex gap-2"><label className="sr-only" htmlFor="pp-s">Search prompts</label><input id="pp-s" className="field" placeholder="Search prompts" value={search} onChange={(e) => setSearch(e.target.value)} /><button className="btn btn-quiet" onClick={add}>New</button></div>
        {q.isLoading && <div className="skeleton mt-3 h-60" />}
        {groups.map(([c, l]) => (
          <div key={c} className="mt-4"><p className="px-2 text-xs text-ink-faint">{CAT[c]}</p>
            <ul className="mt-1 grid gap-0.5">{l.map((x) => <li key={x.id}><button onClick={() => { setSel(x.id); setVals({}); }} className={`w-full rounded-lg px-2 py-1.5 text-left text-sm ${t?.id === x.id ? "bg-[#1a1a1a] font-semibold" : "text-ink-muted hover:bg-[#141414]"}`}>{x.title}</button></li>)}</ul>
          </div>
        ))}
      </aside>
      {t ? (
        <section className="glass-panel p-5" aria-labelledby="pt-h">
          <div className="flex flex-wrap items-start justify-between gap-3">
            {editing ? <div className="flex-1"><label htmlFor="pt-t" className="sr-only">Title</label><input id="pt-t" className="field font-display text-xl" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
              : <h2 id="pt-h" className="font-display text-2xl font-semibold">{t.title}</h2>}
            <div className="flex gap-2">{editing ? <><button className="btn btn-quiet" onClick={() => { setEditing(false); setBody(t.body); setTitle(t.title); }}>Cancel</button><button className="btn btn-primary" onClick={save}>Save template</button></> : <button className="btn btn-quiet" onClick={() => setEditing(true)}>Edit template</button>}</div>
          </div>
          {editing ? (
            <div className="mt-4"><label htmlFor="pt-b" className="mb-1 block text-sm text-ink-muted">Template. Put fill-ins in double braces, like {"{{topic}}"}.</label><textarea id="pt-b" rows={8} className="field font-mono text-sm" value={body} onChange={(e) => setBody(e.target.value)} /></div>
          ) : (
            <>
              {vars.length > 0 && <div className="mt-4 grid gap-3 sm:grid-cols-2">{vars.map((v) => (
                <div key={v}><label htmlFor={`pv-${v}`} className="mb-1 block text-sm text-ink-muted">{human(v)}</label><input id={`pv-${v}`} className="field" value={vals[v] ?? ""} onChange={(e) => setVals({ ...vals, [v]: e.target.value })} /></div>
              ))}</div>}
              <div className="mt-5"><p className="text-sm text-ink-muted">Ready to paste</p><p className="mt-2 whitespace-pre-wrap rounded-xl bg-[#141414] p-4 text-sm leading-relaxed">{filled}</p></div>
              <button className="btn btn-accent mt-4" onClick={copy}>Copy prompt</button>
            </>
          )}
        </section>
      ) : !q.isLoading && <p className="glass-card p-8 text-center text-ink-muted">No prompts yet. Add one with New.</p>}
    </div>
  );
}
