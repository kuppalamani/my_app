"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { buildKidsYear, kidsDayPrompt, KIDS_LANGUAGES, type KidsDay, type KidsLanguage, type KidsSeries } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { useToast } from "@/components/app/Toaster";

const YEAR = 2027;
const KEY = "kids.plan.2027";
type Saved = { done: string[]; lang: Record<string, KidsLanguage> };
const TINT: Record<KidsSeries, string> = {
  animals: "var(--color-m-green)", rhymes_en: "var(--color-m-purple)", rhymes_te: "var(--color-m-purple)", habits: "var(--color-m-blue)", colours: "var(--color-m-orange)",
  food: "var(--color-m-orange)", devotional: "var(--color-m-amber)", bamma: "var(--color-m-red)", numbers: "var(--color-m-blue)", alphabets: "var(--color-m-blue)", festival: "var(--color-m-red)",
};
const MONTHS = Array.from({ length: 12 }, (_, m) => new Date(Date.UTC(YEAR, m, 1)).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }));
const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** Chitti Kathalu TV: one video a day for the year, each with its ready-to-paste prompt. */
export function KidsYearPlan({ templates }: { templates: Map<string, string> }) {
  const qc = useQueryClient();
  const toast = useToast();
  const days = useMemo(() => buildKidsYear(YEAR), []);
  const prefs = useQuery({ queryKey: ["preferences"], queryFn: () => api.listAll("preferences") });
  const row = (prefs.data ?? []).find((p: Rec) => p.key === KEY);
  const saved: Saved = { done: row?.value?.done ?? [], lang: row?.value?.lang ?? {} };
  const startDay = days.find((d) => d.date >= todayIso()) ?? days[0]!;
  const [sel, setSel] = useState(startDay.date);
  const [month, setMonth] = useState(Number(startDay.date.slice(5, 7)) - 1);
  const [busy, setBusy] = useState(false);
  const day = days.find((d) => d.date === sel)!;
  const lang = saved.lang[day.date] ?? day.language;
  const text = kidsDayPrompt(day, { language: lang, template: templates.get(day.promptKey) });
  const done = new Set(saved.done);
  const shown = days.filter((d) => Number(d.date.slice(5, 7)) - 1 === month);

  const persist = async (next: Saved, msg?: string) => {
    setBusy(true);
    try {
      if (row) await api.update("preferences", await api.get("preferences", row.id), { value: next });
      else await api.create("preferences", { key: KEY, value: next });
      await qc.invalidateQueries({ queryKey: ["preferences"] });
      if (msg) toast({ kind: "ok", text: msg });
    } catch (e) { toast({ kind: "error", text: e instanceof Error ? e.message : "Couldn't save." }); } finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast({ kind: "ok", text: "Copied. Paste it into a new Claude chat." }); }
    catch { toast({ kind: "error", text: "Couldn't copy. Select the text and copy it yourself." }); }
  };
  const pick = (d: KidsDay) => {
    setSel(d.date);
    if (window.matchMedia("(max-width: 1023px)").matches) setTimeout(() => document.getElementById("ky-detail")?.scrollIntoView({ behavior: "smooth" }), 50);
  };
  const download = () => {
    const md = [`# Chitti Kathalu TV: ${MONTHS[month]} ${YEAR}`, "", ...shown.flatMap((d) => [`## ${d.date} (${d.weekday}): ${d.title}`, "", `Series: ${d.seriesLabel} · Language: ${saved.lang[d.date] ?? d.language}`, "", "```", kidsDayPrompt(d, { language: saved.lang[d.date] ?? d.language, template: templates.get(d.promptKey) }), "```", ""])].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" })); a.download = `Chitti Kathalu ${MONTHS[month]} ${YEAR} prompts.md`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const date = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <div className="grid gap-4">
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="font-semibold">Chitti Kathalu TV · one 4–5 minute video a day in {YEAR}</p>
          <p className="text-sm text-ink-muted">{done.size} of {days.length} made · Mon animals · Tue rhymes · Wed habits · Thu colours or food · Fri devotional · Sat Bamma Kathalu · Sun numbers or letters · festival specials on the day</p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-quiet" onClick={() => { setMonth(Number(startDay.date.slice(5, 7)) - 1); setSel(startDay.date); }}>Next to make</button>
          <button className="btn btn-quiet" onClick={download}>Download {MONTHS[month]}</button>
        </div>
      </div>
      <div className="h-2 rounded-full bg-tint-strong" role="progressbar" aria-valuemin={0} aria-valuemax={days.length} aria-valuenow={done.size} aria-label="Videos made this year">
        <div className="h-full rounded-full bg-ok" style={{ width: `${(done.size / days.length) * 100}%` }} />
      </div>

      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Month">
        {MONTHS.map((m, i) => {
          const md = days.filter((d) => Number(d.date.slice(5, 7)) - 1 === i), n = md.filter((d) => done.has(d.date)).length;
          return <button key={m} role="tab" aria-selected={month === i} onClick={() => setMonth(i)} className={`rounded-[8px] px-3 py-1.5 text-sm ${month === i ? "bg-indigo font-semibold text-ink" : "text-ink-muted hover:text-ink"}`}>{m}{n ? <span className="ml-1 text-xs text-ok">{n}/{md.length}</span> : null}</button>;
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <ol className="glass-card grid max-h-[70vh] grid-cols-1 content-start overflow-y-auto p-2" aria-label={`Videos in ${MONTHS[month]}`}>
          {shown.map((d) => (
            <li key={d.date}>
              <button onClick={() => pick(d)} aria-current={d.date === sel ? "true" : undefined} className={`flex w-full items-start gap-3 rounded-[8px] px-2 py-2 text-left ${d.date === sel ? "bg-indigo" : "hover:bg-tint"}`}>
                <span className="w-[74px] shrink-0 text-xs tabular-nums text-ink-muted">{date(d.date)}</span>
                <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: TINT[d.series] }} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm ${done.has(d.date) ? "text-ink-muted line-through" : "font-medium"}`}>{d.title}</span>
                  <span className="block truncate text-xs text-ink-faint">{d.seriesLabel} · {saved.lang[d.date] ?? d.language}</span>
                </span>
                {done.has(d.date) && <span className="shrink-0 text-xs text-ok">✓</span>}
              </button>
            </li>
          ))}
        </ol>

        <section id="ky-detail" className="grid scroll-mt-4 content-start gap-3">
          <div className="glass-card p-4">
            <p className="text-xs text-ink-muted">{date(day.date)} · {day.seriesLabel}</p>
            <h2 className="mt-1 text-xl font-semibold">{day.title}</h2>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label htmlFor="ky-lang" className="text-sm text-ink-muted">Language</label>
              <select id="ky-lang" className="field w-auto" value={lang} disabled={busy}
                onChange={(e) => persist({ ...saved, lang: { ...saved.lang, [day.date]: e.target.value as KidsLanguage } }, "Language changed for this day.")}>
                {KIDS_LANGUAGES.map((l) => <option key={l}>{l}</option>)}
              </select>
              {day.fixedLanguage && lang !== day.language && <span className="text-xs text-m-amber">This topic is written for {day.language}; other languages may not fit.</span>}
              <label className="ml-auto flex items-center gap-2 text-sm">
                <input type="checkbox" checked={done.has(day.date)} disabled={busy}
                  onChange={(e) => persist({ ...saved, done: e.target.checked ? [...saved.done, day.date] : saved.done.filter((x) => x !== day.date) }, e.target.checked ? "Marked as made." : undefined)} />
                Made and uploaded
              </label>
            </div>
          </div>
          <div className="glass-card p-4">
            <pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed">{text}</pre>
            <div className="mt-3 flex flex-wrap justify-between gap-2">
              <p className="text-xs text-ink-muted">To change every {day.seriesLabel.toLowerCase()} video, edit &quot;Kids video: {day.seriesLabel}&quot; in the library.</p>
              <button className="btn btn-primary" onClick={copy}>Copy prompt</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
