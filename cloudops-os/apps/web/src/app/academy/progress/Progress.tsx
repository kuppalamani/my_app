"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { clearState, loadState, type LearnerState } from "@/lib/academy-local";

const CERTS: Record<string, string> = { clf: "Cloud Practitioner", saa: "Solutions Architect Associate", dva: "Developer Associate", soa: "CloudOps Engineer Associate" };
const MODE: Record<string, string> = { practice: "Practice", timed: "Timed exam", daily: "Daily challenge" };
const dur = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.max(1, Math.round(s / 60))} min`);

function Bar({ label, value, n, href }: { label: string; value: number; n: number; href?: string }) {
  const colour = value >= 75 ? "var(--color-ok)" : value >= 55 ? "var(--color-warn)" : "var(--color-critical)";
  return (
    <li className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
      {href ? <Link href={href} className="truncate underline-offset-2 hover:underline">{label}</Link> : <span className="truncate">{label}</span>}
      <span className="h-3 rounded-r-[4px] bg-tint"><span className="block h-3 rounded-r-[4px]" style={{ width: `${value}%`, minWidth: 4, background: colour }} /></span>
      <span className="w-24 text-right tabular-nums text-ink-muted">{value}% · {n}</span>
    </li>
  );
}

export function Progress({ lessons, scenarios }: { lessons: Array<{ slug: string; title: string; service: string }>; scenarios: Array<{ slug: string; title: string }> }) {
  const [s, setS] = useState<LearnerState | null>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { const read = () => setS(loadState()); read(); window.addEventListener("cos-academy", read); return () => window.removeEventListener("cos-academy", read); }, []);
  if (!s) return <div className="h-40 animate-pulse rounded-[12px] bg-tint" />;

  const items = s.attempts.flatMap((a) => a.items);
  const right = items.filter((i) => i.correct).length;
  const acc = items.length ? Math.round((right / items.length) * 100) : 0;
  const time = s.attempts.reduce((t, a) => t + a.seconds, 0);
  const group = (key: (i: (typeof items)[number]) => string[]) => {
    const m = new Map<string, { ok: number; n: number }>();
    for (const it of items) for (const k of key(it)) { const x = m.get(k) ?? { ok: 0, n: 0 }; m.set(k, { ok: x.ok + (it.correct ? 1 : 0), n: x.n + 1 }); }
    return [...m].map(([k, x]) => ({ k, n: x.n, pct: Math.round((x.ok / x.n) * 100) }));
  };
  const topics = group((i) => [i.service]).sort((a, b) => a.pct - b.pct || b.n - a.n);
  const weak = topics.filter((t) => t.n >= 3 && t.pct < 60);
  // Readiness uses the latest 40 answers per certification and needs at least 10 to say anything.
  const readiness = Object.keys(CERTS).map((c) => {
    const mine = items.filter((i) => i.certs.includes(c)).slice(-40);
    const pct = mine.length ? Math.round((mine.filter((i) => i.correct).length / mine.length) * 100) : 0;
    return { c, n: mine.length, pct, label: mine.length < 10 ? "Not enough answers yet" : pct >= 80 ? "Looking strong" : pct >= 65 ? "Getting close" : "Keep practising" };
  });
  const lessonFor = (service: string) => lessons.find((l) => l.service.toLowerCase() === service.toLowerCase());
  const done = lessons.filter((l) => s.lessons[l.slug]?.done);
  const marks = lessons.filter((l) => s.lessons[l.slug]?.bookmarked);
  const labsDone = scenarios.filter((x) => s.labs[x.slug]);
  const recs = [
    ...weak.slice(0, 3).flatMap((w) => { const l = lessonFor(w.k); return l ? [{ text: `Re-read ${l.title} (${w.k} at ${w.pct}%)`, href: `/academy/${l.slug}` }] : [{ text: `Practise more ${w.k} questions (${w.pct}%)`, href: `/academy/quiz?service=${encodeURIComponent(w.k)}` }]; }),
    ...(labsDone.length < scenarios.length ? [{ text: `Try an incident: ${scenarios.find((x) => !s.labs[x.slug])!.title}`, href: `/academy/lab/${scenarios.find((x) => !s.labs[x.slug])!.slug}` }] : []),
    ...(lessons.find((l) => !s.lessons[l.slug]?.done) ? [{ text: `Next lesson: ${lessons.find((l) => !s.lessons[l.slug]?.done)!.title}`, href: `/academy/${lessons.find((l) => !s.lessons[l.slug]?.done)!.slug}` }] : []),
    { text: "Take today's daily challenge", href: "/academy/quiz?mode=daily" },
  ].slice(0, 5);

  if (!items.length && !done.length && !labsDone.length) return (
    <div className="ac-panel p-8 text-center">
      <p className="text-lg">Nothing here yet.</p>
      <p className="mt-2 text-ink-muted">Answer some questions, finish a lesson or solve an incident, and your progress shows up here.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2"><Link className="ac-btn" href="/academy/quiz?mode=daily">Daily challenge</Link><Link className="ac-btn-quiet" href="/academy/lab">Scenario Lab</Link></div>
    </div>
  );

  return (
    <div className="grid gap-5">
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(9rem,1fr))]">
        {[["Accuracy", `${acc}%`], ["Answered", `${right}/${items.length}`], ["Quizzes", String(s.attempts.length)], ["Time spent", dur(time)], ["Lessons done", `${done.length}/${lessons.length}`], ["Incidents solved", `${labsDone.length}/${scenarios.length}`]].map(([l, v]) => (
          <div key={l} className="ac-panel p-4"><p className="text-xs text-ink-muted">{l}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{v}</p></div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="ac-panel p-5">
          <h2 className="bp-h2">By topic</h2>
          <p className="mt-1 text-xs text-ink-faint">Accuracy · answers. Weakest first.</p>
          {topics.length ? <ul className="mt-4 grid gap-2">{topics.map((t) => <Bar key={t.k} label={t.k} value={t.pct} n={t.n} href={lessonFor(t.k) ? `/academy/${lessonFor(t.k)!.slug}` : undefined} />)}</ul> : <p className="mt-3 text-sm text-ink-muted">Answer a few questions first.</p>}
        </section>
        <section className="ac-panel p-5">
          <h2 className="bp-h2">Recommended next</h2>
          <ul className="mt-3 grid gap-2">{recs.map((r) => <li key={r.href + r.text}><Link className="block rounded-[8px] border border-line px-3 py-2 text-sm hover:border-[var(--bp-accent)]" href={r.href}>{r.text} →</Link></li>)}</ul>
          {weak.length > 0 && <p className="mt-3 text-sm text-ink-muted">Weak areas: {weak.map((w) => w.k).join(", ")}.</p>}
        </section>
        <section className="ac-panel p-5">
          <h2 className="bp-h2">Exam readiness (estimate)</h2>
          <ul className="mt-3 grid gap-3">{readiness.map((r) => (
            <li key={r.c} className="text-sm"><div className="flex justify-between gap-2"><span>{CERTS[r.c]}</span><span className="text-ink-muted">{r.label}</span></div>
              {r.n >= 10 && <div className="mt-1 h-2 rounded-full bg-tint"><div className="h-2 rounded-full" style={{ width: `${r.pct}%`, background: "var(--bp-accent)" }} /></div>}
              <p className="text-xs text-ink-faint">{r.n ? `${r.pct}% on your last ${r.n} questions for this exam` : "No questions answered for this exam yet"}</p></li>
          ))}</ul>
          <p className="mt-3 text-xs text-ink-faint">This is a rough estimate from practice questions here, not a prediction or guarantee of passing a certification exam.</p>
        </section>
        <section className="ac-panel p-5">
          <h2 className="bp-h2">Previous attempts</h2>
          {s.attempts.length ? <ul className="mt-3 grid gap-1 text-sm">{[...s.attempts].reverse().slice(0, 10).map((a) => {
            const ok = a.items.filter((i) => i.correct).length;
            return <li key={a.at} className="flex justify-between gap-2 border-b border-line py-1.5 last:border-0"><span>{new Date(a.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · {MODE[a.mode]}</span><span className="tabular-nums text-ink-muted">{ok}/{a.items.length} · {dur(a.seconds)}</span></li>;
          })}</ul> : <p className="mt-3 text-sm text-ink-muted">No quizzes yet.</p>}
          {marks.length > 0 && <><h3 className="mt-4 text-sm font-semibold">Bookmarks</h3><ul className="mt-1 grid gap-1 text-sm">{marks.map((l) => <li key={l.slug}><Link className="underline" href={`/academy/${l.slug}`}>{l.title}</Link></li>)}</ul></>}
        </section>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {!confirm ? <button className="ac-btn-quiet text-sm" onClick={() => setConfirm(true)}>Clear my progress</button>
          : <><span className="text-sm">Remove all progress saved in this browser?</span><button className="ac-btn-quiet text-sm" onClick={() => { clearState(); setConfirm(false); }}>Yes, clear it</button><button className="ac-btn-quiet text-sm" onClick={() => setConfirm(false)}>Cancel</button></>}
      </div>
    </div>
  );
}
