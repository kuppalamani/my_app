"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { loadState, update } from "@/lib/academy-local";
import type { PageQuestion } from "@/lib/academy-public";

type Graded = { id: string; correct: boolean; picked: string[]; options: Array<{ id: string; correct: boolean; why: string }>; explanation: string; reference: string };
const PASS = 0.7;

/** The quiz at the end of a lesson. Every option is explained after answering; the score stays in this browser. */
export function LessonQuiz({ questions, slug, service, next }: { questions: PageQuestion[]; slug: string; service: string; next: { slug: string; title: string } | null }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [results, setResults] = useState<Graded[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [best, setBest] = useState<number | null>(null);
  const started = useRef(0);
  const top = useRef<HTMLDivElement>(null);
  const res = results[i], done = i >= questions.length, q = questions[i];
  const right = results.filter((r) => r.correct).length;

  useEffect(() => { const b = loadState().lessons[slug]?.quizBest; setBest(typeof b === "number" ? b : null); }, [slug]);

  const check = async () => {
    if (!q || !picked.length) return;
    started.current ||= Date.now();
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/academy/grade", { method: "POST", headers: { "content-type": "application/json" }, credentials: "omit", body: JSON.stringify({ answers: [{ id: q.id, picked }] }) });
      const body = await r.json();
      if (!r.ok || !body.results?.[0]) throw new Error();
      setResults([...results, body.results[0]]);
    } catch { setErr("Couldn't check that answer. Check your connection and try again."); } finally { setBusy(false); }
  };
  const forward = () => {
    const n = i + 1;
    setI(n); setPicked([]);
    if (n >= questions.length) {
      const pct = Math.round((right / questions.length) * 100);
      const at = new Date().toISOString();
      update((s) => ({
        ...s,
        attempts: [...s.attempts, { at, mode: "practice", seconds: Math.round((Date.now() - started.current) / 1000), items: questions.map((x, k) => ({ id: x.id, service: x.service, domain: x.domain, difficulty: x.difficulty, certs: x.certifications ?? [], correct: !!results[k]?.correct })) }],
        lessons: { ...s.lessons, [slug]: { ...s.lessons[slug], quizBest: Math.max(pct, s.lessons[slug]?.quizBest ?? 0), ...(pct >= PASS * 100 ? { done: true } : {}), at } },
      }));
      setBest((b) => Math.max(pct, b ?? 0));
    }
    requestAnimationFrame(() => { top.current?.focus({ preventScroll: true }); top.current?.scrollIntoView({ block: "start", behavior: "smooth" }); });
  };
  const restart = () => { setI(0); setPicked([]); setResults([]); started.current = 0; };

  if (done) {
    const missed = questions.filter((_, k) => !results[k]?.correct), passed = right / questions.length >= PASS;
    return (
      <div ref={top} tabIndex={-1} className="lw-card scroll-mt-24 p-6 outline-none">
        <p className="text-4xl font-bold tabular-nums">{right} of {questions.length}</p>
        <p className="mt-1 text-lg text-[var(--lw-muted)]">{passed ? "You know this topic. The lesson is marked as complete." : `Read the explanations below, then try again. ${Math.ceil(PASS * questions.length)} correct completes the lesson.`}</p>
        {missed.length > 0 && <div className="mt-5"><h3 className="font-semibold">Worth another look</h3>
          <ul className="mt-2 grid gap-3">{missed.map((m) => { const r = results.find((x) => x.id === m.id); return <li key={m.id} className="border-t border-[var(--lw-line)] pt-3"><p className="font-medium">{m.prompt}</p><p className="mt-1 text-[var(--lw-muted)]">{r?.explanation}</p></li>; })}</ul></div>}
        <div className="mt-6 flex flex-wrap gap-2">
          {next && <Link href={`/academy/${next.slug}`} className={`lw-btn ${passed ? "lw-btn-primary" : "lw-btn-quiet"}`}>Next: {next.title}</Link>}
          <button className={`lw-btn ${passed ? "lw-btn-quiet" : "lw-btn-primary"}`} onClick={restart}>Try again</button>
          <Link href="/academy/progress" className="lw-btn lw-btn-quiet">My progress</Link>
        </div>
      </div>
    );
  }

  const multi = q!.kind === "multi";
  return (
    <div ref={top} tabIndex={-1} className="lw-card scroll-mt-24 p-5 outline-none sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--lw-muted)]">
        <span className="flex gap-2"><span className="lw-pill">{service}</span><span className="lw-pill">{q!.difficulty}</span></span>
        <span className="tabular-nums">Question {i + 1} of {questions.length}{best != null && !results.length ? ` · best ${best}%` : ""}</span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--lw-line)]" aria-hidden><div className="h-full rounded-full bg-[var(--lw-orange)] transition-[width] duration-300" style={{ width: `${(results.length / questions.length) * 100}%` }} /></div>
      <p className="mt-5 text-lg font-semibold leading-snug">{q!.prompt}</p>
      {q!.context && <p className="mt-2 whitespace-pre-wrap text-[var(--lw-muted)]">{q!.context}</p>}
      <fieldset className="mt-4 grid gap-2" disabled={!!res || busy}>
        <legend className="mb-2 text-sm text-[var(--lw-muted)]">{multi ? "Choose every correct answer." : "Choose one answer."}</legend>
        {q!.options.map((o) => {
          const g = res?.options.find((x) => x.id === o.id), mine = picked.includes(o.id);
          return (
            <label key={o.id} className={`lw-opt ${!res ? (mine ? "lw-opt-pick" : "") : g?.correct ? "lw-opt-right" : mine ? "lw-opt-wrong" : ""}`}>
              <input type={multi ? "checkbox" : "radio"} name={`lq-${q!.id}`} checked={mine} onChange={() => setPicked(multi ? (mine ? picked.filter((x) => x !== o.id) : [...picked, o.id]) : [o.id])} className="mt-1 accent-[var(--lw-blue)]" />
              <span className="min-w-0 flex-1">
                <span className="block">{o.text}{res && (g?.correct || mine) && <b className="ml-2 text-sm">{g?.correct ? "✓ Correct" : "✕ Your answer"}</b>}</span>
                {g?.why && <span className="mt-1 block text-sm text-[var(--lw-muted)]">{g.why}</span>}
              </span>
            </label>
          );
        })}
      </fieldset>
      <div aria-live="polite">
        {res && <div className={`mt-4 rounded-lg p-4 ${res.correct ? "lw-ok" : "lw-bad"}`}>
          <p><b>{res.correct ? "Correct." : "Not quite."}</b> {res.explanation}</p>
          {res.reference && <a href={res.reference} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold underline">Read the AWS documentation</a>}
        </div>}
        {err && <p role="alert" className="lw-bad mt-3 rounded-lg p-3 text-sm">{err}</p>}
      </div>
      <div className="mt-5 flex justify-end">
        {res ? <button className="lw-btn lw-btn-primary" onClick={forward}>{i + 1 < questions.length ? "Next question" : "See your score"}</button>
          : <button className="lw-btn lw-btn-primary" disabled={!picked.length || busy} onClick={check}>{busy ? "Checking…" : "Check answer"}</button>}
      </div>
    </div>
  );
}
