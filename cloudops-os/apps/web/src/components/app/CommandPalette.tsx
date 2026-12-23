"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type Rec } from "@/lib/api";
import { MODULES } from "./modules";

interface Cmd { id: string; label: string; hint: string; run: () => void }

const SEARCHABLE: Array<[string, string, (r: Rec) => string]> = [
  ["goals", "Goal", (r) => r.title],
  ["learning-tracks", "Learning track", (r) => r.name],
  ["interview-questions", "Interview question", (r) => r.question],
  ["projects", "Project", (r) => r.title],
];

/** Layer 4. Opens with ⌘K / Ctrl+K. Arrow keys move, Enter runs, Escape closes. */
export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const [records, setRecords] = useState<Cmd[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const initial = useRef("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
    };
    const onOpen = (e: Event) => { initial.current = String((e as CustomEvent<{ q?: string }>).detail?.q ?? ""); setOpen(true); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-command-palette", onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("open-command-palette", onOpen); };
  }, []);

  useEffect(() => {
    if (!open) return;
    setQ(initial.current); initial.current = ""; setIdx(0);
    setTimeout(() => input.current?.focus(), 0);
    Promise.allSettled(SEARCHABLE.map(([e]) => api.list(e, { limit: "200" }))).then((res) => {
      setRecords(res.flatMap((r, i) => {
        if (r.status !== "fulfilled") return [];
        const [entity, kind, title] = SEARCHABLE[i]!;
        return r.value.items.map((rec) => ({ id: `${entity}:${rec.id}`, label: title(rec), hint: kind, run: () => router.push(`/app/${entity === "goals" ? "goals" : entity === "learning-tracks" ? "learning" : entity === "projects" ? "projects" : "interviews"}?focus=${rec.id}`) }));
      }));
    });
  }, [open, router]);

  const commands = useMemo<Cmd[]>(() => [
    { id: "new-goal", label: "Add a goal", hint: "Create", run: () => router.push("/app/goals?new=1") },
    { id: "today", label: "View today’s plan", hint: "Open", run: () => router.push("/app") },
    ...MODULES.map((m) => ({ id: m.href, label: `Open ${m.label}`, hint: m.built ? "Go to" : `Phase ${m.phase}`, run: () => router.push(m.href) })),
  ], [router]);

  const results = useMemo(() => {
    const all = [...commands, ...records];
    const needle = q.trim().toLowerCase();
    return (needle ? all.filter((c) => c.label.toLowerCase().includes(needle)) : commands).slice(0, 12);
  }, [q, commands, records]);

  if (!open) return null;
  const run = (c?: Cmd) => { if (c) { setOpen(false); c.run(); } };

  return (
    <>
      <div className="scrim" onClick={() => setOpen(false)} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Command palette" className="glass-modal fixed left-1/2 top-[12vh] z-[61] w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden">
        <input
          ref={input} value={q} onChange={(e) => { setQ(e.target.value); setIdx(0); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(i + 1, results.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
            if (e.key === "Enter") run(results[idx]);
          }}
          placeholder="Search records or type a command…" aria-label="Search or run a command"
          role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-activedescendant={results[idx] ? `cmd-${idx}` : undefined}
          className="w-full border-b border-line bg-transparent px-5 py-4 text-lg outline-none"
        />
        <ul id="cmd-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 && <li className="px-3 py-6 text-center text-ink-muted">No matches. Try a module name, like “goals”.</li>}
          {results.map((c, i) => (
            <li key={c.id} id={`cmd-${i}`} role="option" aria-selected={i === idx} onMouseEnter={() => setIdx(i)} onClick={() => run(c)}
              className={`flex cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 ${i === idx ? "bg-tint text-ink" : "text-ink-muted"}`}>
              <span className="truncate">{c.label}</span><span className="ml-4 shrink-0 text-xs text-ink-faint">{c.hint}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
