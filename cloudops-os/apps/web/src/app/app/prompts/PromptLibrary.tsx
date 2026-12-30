"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PROMPT_BRAND_FACTS, PROMPT_GROUPS, PROMPT_LIBRARY, promptLibraryMarkdown, promptVariables } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { useToast } from "@/components/app/Toaster";
import { KidsYearPlan } from "./KidsYearPlan";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const human = (v: string) => v.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** The prompt document, inside the app: every prompt, what it's for, fill-in fields, copy, edit, download. */
export function PromptLibrary() {
  const qc = useQueryClient();
  const toast = useToast();
  const mine = useQuery({ queryKey: ["prompt-templates"], queryFn: () => api.listAll("prompt-templates") });
  const [sel, setSel] = useState(PROMPT_LIBRARY[0]!.key);
  const [search, setSearch] = useState("");
  const [vals, setVals] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"library" | "kids">("library");

  // My saved version of a prompt (same key) takes priority over the library text.
  const own = useMemo(() => new Map((mine.data ?? []).map((t: Rec) => [t.key, t])), [mine.data]);
  const prompts = useMemo(() => PROMPT_LIBRARY.map((p) => ({ ...p, body: String(own.get(p.key)?.body ?? p.body), edited: own.has(p.key) })), [own]);
  const shown = prompts.filter((p) => !search || `${p.title} ${p.usedFor} ${p.body}`.toLowerCase().includes(search.toLowerCase()));
  const p = prompts.find((x) => x.key === sel) ?? prompts[0]!;
  const vars = promptVariables(editing ? draft : p.body);
  const filled = p.body.replace(/\{\{(\w+)\}\}/g, (_, v: string) => vals[v]?.trim() || `{{${v}}}`);

  const pick = (key: string) => {
    setSel(key); setEditing(false);
    // On a phone the prompt sits below the list; bring it into view.
    if (window.matchMedia("(max-width: 1023px)").matches) setTimeout(() => document.getElementById("pl-detail")?.scrollIntoView({ behavior: "smooth" }), 50);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(filled); toast({ kind: "ok", text: "Copied. Paste it into Claude." }); }
    catch { toast({ kind: "error", text: "Couldn't copy. Select the text and copy it yourself." }); }
  };
  const download = () => {
    const blob = new Blob([promptLibraryMarkdown(prompts)], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "Mani prompt library.md"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const save = async () => {
    if (!draft.trim()) return toast({ kind: "error", text: "The prompt can't be empty." });
    setBusy(true);
    try {
      const cur = own.get(p.key);
      const lib = PROMPT_LIBRARY.find((x) => x.key === p.key)!;
      const data = { key: p.key, title: lib.title, category: lib.category, body: draft, variables: promptVariables(draft) };
      if (cur) await api.update("prompt-templates", await api.get("prompt-templates", cur.id), data); else await api.create("prompt-templates", data);
      await qc.invalidateQueries({ queryKey: ["prompt-templates"] });
      setEditing(false); toast({ kind: "ok", text: "Your version is saved. It is used from now on." });
    } catch (x) { toast({ kind: "error", text: errText(x) }); } finally { setBusy(false); }
  };
  const reset = async () => {
    const cur = own.get(p.key);
    if (!cur) return;
    try { await api.remove("prompt-templates", cur.id); await qc.invalidateQueries({ queryKey: ["prompt-templates"] }); setEditing(false); toast({ kind: "info", text: "Back to the library version." }); }
    catch (x) { toast({ kind: "error", text: errText(x) }); }
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">{PROMPT_LIBRARY.length} prompts · {prompts.filter((x) => x.edited).length} edited by you</p>
          <h1 className="text-2xl font-semibold">Prompts</h1>
        </div>
        <button className="btn btn-quiet" onClick={download}>Download as document</button>
      </div>

      <div className="mt-4 flex gap-1 border-b border-line" role="tablist" aria-label="Prompt views">
        {([["library", "Prompt library"], ["kids", "Kids 2027 daily plan"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === k ? "border-signal font-semibold text-ink" : "border-transparent text-ink-muted hover:text-ink"}`}>{l}</button>
        ))}
      </div>

      {tab === "kids" ? <div className="mt-5"><KidsYearPlan templates={new Map(prompts.map((x) => [x.key, x.body]))} /></div> : (

      <div className="mt-5 grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="grid content-start gap-3">
          <label htmlFor="pl-search" className="sr-only">Search prompts</label>
          <input id="pl-search" className="field" placeholder="Search prompts" value={search} onChange={(e) => setSearch(e.target.value)} />
          <nav aria-label="Prompts" className="glass-card max-h-[40vh] overflow-y-auto p-2 lg:max-h-[70vh]">
            {PROMPT_GROUPS.map((g) => {
              const items = shown.filter((x) => x.group === g);
              if (!items.length) return null;
              return (
                <div key={g} className="mb-2">
                  <p className="px-2 py-1 text-xs font-semibold text-ink-muted"># {g.toLowerCase()}</p>
                  {items.map((x) => (
                    <button key={x.key} onClick={() => pick(x.key)} aria-current={x.key === p.key ? "true" : undefined}
                      className={`block w-full rounded-[8px] px-2 py-1.5 text-left text-sm ${x.key === p.key ? "bg-indigo font-semibold text-ink" : "text-ink-muted hover:text-ink"}`}>
                      {x.title}{x.edited && <span className="ml-1 text-xs text-signal">· edited</span>}
                    </button>
                  ))}
                </div>
              );
            })}
            {!shown.length && <p className="p-2 text-sm text-ink-muted">No prompt matches.</p>}
          </nav>
          <details className="glass-card p-3 text-sm">
            <summary className="cursor-pointer font-semibold">Brand facts every prompt follows</summary>
            <p className="mt-2 whitespace-pre-line text-ink-muted">{PROMPT_BRAND_FACTS}</p>
          </details>
        </aside>

        <section id="pl-detail" className="grid scroll-mt-4 content-start gap-4">
          <div className="glass-card p-4">
            <p className="text-xs text-ink-muted"># {p.group.toLowerCase()}</p>
            <h2 className="mt-1 text-xl font-semibold">{p.title}</h2>
            <p className="mt-1 text-sm text-ink-muted">Used for: {p.usedFor}{p.edited ? " · using your edited version" : ""}</p>
          </div>

          {vars.length > 0 && !editing && (
            <div className="glass-card grid gap-3 p-4 sm:grid-cols-2">
              <p className="text-sm font-semibold sm:col-span-2">Fill in (optional; the weekly run fills these itself)</p>
              {vars.map((v) => (
                <div key={v}><label htmlFor={`pv-${v}`} className="mb-1 block text-xs text-ink-muted">{human(v)}</label>
                  <input id={`pv-${v}`} className="field" value={vals[v] ?? ""} onChange={(e) => setVals((x) => ({ ...x, [v]: e.target.value }))} /></div>
              ))}
            </div>
          )}

          <div className="glass-card p-4">
            {editing ? (
              <>
                <label htmlFor="pl-edit" className="mb-1 block text-sm text-ink-muted">Edit the prompt. Keep {"{{placeholders}}"} for parts that change.</label>
                <textarea id="pl-edit" rows={18} className="field font-mono text-[13px]" value={draft} onChange={(e) => setDraft(e.target.value)} />
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <button className="btn btn-quiet" onClick={() => setEditing(false)}>Cancel</button>
                  <button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save my version"}</button>
                </div>
              </>
            ) : (
              <>
                <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed">
                  {filled.split(/(\{\{\w+\}\})/g).map((part, i) => (/^\{\{\w+\}\}$/.test(part) ? <mark key={i} className="rounded bg-signal/20 px-0.5 text-ink">{part}</mark> : part))}
                </pre>
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  {p.edited && <button className="btn btn-quiet" onClick={reset}>Reset to library</button>}
                  <button className="btn btn-quiet" onClick={() => { setDraft(p.body); setEditing(true); }}>Edit</button>
                  <button className="btn btn-primary" onClick={copy}>Copy prompt</button>
                </div>
              </>
            )}
          </div>
        </section>
      </div>
      )}
    </div>
  );
}
