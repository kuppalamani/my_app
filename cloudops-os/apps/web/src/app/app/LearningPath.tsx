"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Dashboard } from "@cloudops/core";
import { api } from "@/lib/api";
import { Icon } from "@/components/app/icons";

const RAMP = [1, 2, 3, 4, 5, 6].map((n) => `var(--ramp-${n})`);
const STATUS: Record<string, string> = { not_started: "Not started", planned: "Planned", in_progress: "In progress", paused: "Paused", completed: "Completed" };

/** One open category at a time, with its topics and real progress. */
export function PathAccordion({ d }: { d: Dashboard }) {
  const cats = d.learning.categories;
  const tracks = useQuery({ queryKey: ["learning-tracks-all"], queryFn: () => api.listAll("learning-tracks") });
  const activeCat = (tracks.data ?? []).find((t) => t.id === d.learning.next?.trackId)?.categoryId as string | undefined;
  const [pick, setPick] = useState<string | null | undefined>(undefined);
  const open = pick === undefined ? (activeCat ?? cats[0]?.id ?? null) : pick;
  if (!cats.length) return (
    <section className="glass-panel grid justify-items-start gap-3 p-6">
      <h2 className="text-lg font-semibold">Your learning path</h2>
      <p className="text-sm text-ink-muted">Open Learning once and it sets up AWS, DevOps, SRE, platform and AI categories for you. They show up here with your progress.</p>
      <Link href="/app/learning" className="btn btn-primary">Set up learning</Link>
    </section>
  );
  return (
    <div className="grid content-start gap-3">
      {cats.map((c) => {
        const on = open === c.id;
        const ts = (tracks.data ?? []).filter((t) => t.categoryId === c.id && !t.parentTopicId && t.status !== "archived")
          .sort((a, b) => Number(b.status === "in_progress") - Number(a.status === "in_progress") || (a.order ?? 100) - (b.order ?? 100));
        return (
          <section key={c.id} className={`overflow-hidden rounded-[18px] border border-line ${on ? "bg-abyss" : "bg-midnight"}`}>
            <h3><button type="button" aria-expanded={on} onClick={() => setPick(on ? null : c.id)} className={`flex min-h-[62px] w-full items-center gap-3 bg-midnight px-5 text-left ${on ? "is-open rounded-[18px] shadow-[var(--shadow-card)]" : "hover:bg-tint"}`}>
              <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{c.name}</span>
              <span className="shrink-0 text-sm tabular-nums text-ink-muted">{c.lessons ? `${c.pct}%` : `${c.topics} topics`}</span>
              <Icon name="chevron" size={18} className="ws-chev shrink-0" />
            </button></h3>
            <div className={`ws-acc ${on ? "is-open" : ""}`}><div>
              <div className="grid gap-3 p-3">
                <div className="flex flex-wrap items-center gap-2 rounded-[14px] bg-midnight p-4">
                  {[["/app/ebooks", `${c.topics} topics`], ["play", c.lessons ? `${c.done} of ${c.lessons} lessons done` : "No lessons added yet"]].map(([ic, t]) => <span key={t} className="inline-flex items-center gap-2 rounded-lg border border-signal/35 bg-m-blue-bg/50 px-3 py-1.5 text-[13px] font-medium text-signal"><Icon name={ic!} size={15} />{t}</span>)}
                </div>
                <ul className="divide-y divide-dashed divide-line rounded-[14px] bg-midnight px-4">
                  {ts.slice(0, 5).map((t) => (
                    <li key={t.id}><Link href={`/app/learning?topic=${t.id}`} className="group flex items-center gap-4 py-3.5">
                      <span className="ws-tile flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"><Icon name="/app/ebooks" size={19} /></span>
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold group-hover:text-signal">{t.name}</span>
                        <span className="block truncate text-[13px] text-ink-muted">{t.totalResources ? `${t.completedResources ?? 0} of ${t.totalResources} lessons` : t.description || "Add a video or playlist to start"}</span></span>
                      <span className="shrink-0 rounded-lg bg-tint-strong px-2.5 py-1 text-xs text-ink-muted">{STATUS[t.status] ?? "Planned"}</span>
                    </Link></li>
                  ))}
                  {tracks.isLoading && <li className="py-3"><div className="skeleton h-12" /></li>}
                  {!tracks.isLoading && !ts.length && <li className="py-4 text-sm text-ink-muted">No topics here yet.</li>}
                  {ts.length > 5 && <li><Link href="/app/learning" className="block py-3 text-sm font-semibold text-signal hover:underline">All {ts.length} topics</Link></li>}
                </ul>
              </div>
            </div></div>
          </section>
        );
      })}
    </div>
  );
}

/** How topics are spread across categories. The list beside the ring carries every name and number. */
export function TopicRing({ d }: { d: Dashboard }) {
  const [hot, setHot] = useState<string | null>(null);
  const all = d.learning.categories.filter((c) => c.topics > 0);
  const rows = all.length > 6 ? [...all.slice(0, 5), { id: "other", name: "Other", topics: all.slice(5).reduce((s, c) => s + c.topics, 0) }] : all;
  const total = rows.reduce((s, c) => s + c.topics, 0);
  if (!total) return null;
  const R = 88, C = 2 * Math.PI * R, GAP = rows.length > 1 ? 7 : 0;
  let at = 0;
  const arcs = rows.map((c, i) => { const len = (c.topics / total) * C; const a = { ...c, color: RAMP[i]!, len: Math.max(1, len - GAP), off: -at - GAP / 2 }; at += len; return a; });
  const sel = arcs.find((a) => a.id === hot);
  return (
    <section aria-labelledby="ring-h" className="glass-panel h-fit p-5">
      <h2 id="ring-h" className="font-semibold">Topics by category</h2>
      <div className="relative mx-auto mt-4 aspect-square max-w-[230px]">
        <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" role="img" aria-label={`${total} topics: ${rows.map((r) => `${r.name} ${r.topics}`).join(", ")}`}>
          {arcs.map((a) => <circle key={a.id} cx="100" cy="100" r={R} fill="none" stroke={a.color} strokeWidth={hot === a.id ? 11 : 7} strokeLinecap="round" strokeDasharray={`${a.len} ${C - a.len}`} strokeDashoffset={a.off} opacity={hot && hot !== a.id ? 0.35 : 1} className="transition-all duration-200" onMouseEnter={() => setHot(a.id)} onMouseLeave={() => setHot(null)} />)}
        </svg>
        <div className="pointer-events-none absolute inset-[13%] grid place-content-center rounded-full bg-abyss px-3 text-center">
          <span className="text-[13px] leading-tight text-ink-muted">{sel ? sel.name : "Total of"}</span>
          <span className="text-lg font-semibold tabular-nums">{sel ? sel.topics : total} topics</span>
        </div>
      </div>
      <ul className="mt-4 grid text-sm">
        {arcs.map((a) => (
          <li key={a.id} onMouseEnter={() => setHot(a.id)} onMouseLeave={() => setHot(null)} className={`flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 ${hot === a.id ? "bg-tint-strong" : ""}`}>
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: a.color }} /><span className="min-w-0 flex-1 truncate">{a.name}</span>
            <span className="tabular-nums text-ink-muted">{a.topics}</span><span className="w-10 text-right font-medium tabular-nums">{Math.round((a.topics / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
