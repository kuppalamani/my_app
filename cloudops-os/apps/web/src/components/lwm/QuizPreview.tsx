"use client";

import Link from "next/link";
import { useState } from "react";

type Q = { id: string; prompt: string; context?: string; service: string; difficulty: string; options: Array<{ id: string; text: string }> };
type Graded = { correct: boolean; options: Array<{ id: string; correct: boolean; why: string }>; explanation: string };

/** A few real questions, answered right on the landing page. Checked on the server; nothing is stored. */
export function QuizPreview({ questions }: { questions: Q[] }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [res, setRes] = useState<Graded | null>(null);
  const [score, setScore] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const done = i >= questions.length;
  const q = questions[i];

  const check = async () => {
    if (!q || !picked) return;
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/academy/grade", { method: "POST", headers: { "content-type": "application/json" }, credentials: "omit", body: JSON.stringify({ answers: [{ id: q.id, picked: [picked] }] }) });
      const body = await r.json();
      if (!r.ok || !body.results?.[0]) throw new Error();
      setRes(body.results[0]); if (body.results[0].correct) setScore((s) => s + 1);
    } catch { setErr("Couldn't check that answer. Try again."); } finally { setBusy(false); }
  };
  const next = () => { setI(i + 1); setPicked(null); setRes(null); };

  if (done) return (
    <div className="lw-card grid place-items-center gap-3 p-8 text-center">
      <p className="text-4xl font-bold tabular-nums">{score} / {questions.length}</p>
      <p className="text-[var(--lw-muted)]">{score === questions.length ? "All correct. Try a longer set or a timed exam." : "Each explanation is worth a re-read. There are more questions on the quiz page."}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/academy/quiz" className="lw-btn lw-btn-primary">Take a full quiz</Link>
        <button className="lw-btn lw-btn-quiet" onClick={() => { setI(0); setScore(0); setPicked(null); setRes(null); }}>Try again</button>
      </div>
    </div>
  );

  return (
    <div className="lw-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--lw-muted)]">
        <span className="flex gap-2"><span className="lw-pill">{q!.service}</span><span className="lw-pill">{q!.difficulty}</span></span>
        <span className="tabular-nums">Question {i + 1} of {questions.length}</span>
      </div>
      <p className="mt-4 text-lg font-semibold leading-snug">{q!.prompt}</p>
      {q!.context && <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--lw-muted)]">{q!.context}</p>}
      <fieldset className="mt-4 grid gap-2" disabled={!!res}>
        <legend className="sr-only">Choose one answer</legend>
        {q!.options.map((o) => {
          const g = res?.options.find((x) => x.id === o.id);
          const state = !res ? (picked === o.id ? "lw-opt-pick" : "") : g?.correct ? "lw-opt-right" : picked === o.id ? "lw-opt-wrong" : "";
          return (
            <label key={o.id} className={`lw-opt ${state}`}>
              <input type="radio" name={`pq-${q!.id}`} value={o.id} checked={picked === o.id} onChange={() => setPicked(o.id)} className="mt-1 accent-[var(--lw-blue)]" />
              <span className="min-w-0">
                <span className="block">{o.text}</span>
                {res && g?.why && (g.correct || picked === o.id) && <span className="mt-1 block text-sm text-[var(--lw-muted)]">{g.why}</span>}
              </span>
            </label>
          );
        })}
      </fieldset>
      {res && <p className={`mt-4 rounded-lg p-3 text-sm ${res.correct ? "lw-ok" : "lw-bad"}`}><b>{res.correct ? "Correct." : "Not quite."}</b> {res.explanation}</p>}
      {err && <p role="alert" className="mt-3 text-sm text-[#C62828]">{err}</p>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-[var(--lw-muted)]">No sign-up. Nothing is saved.</span>
        {res ? <button className="lw-btn lw-btn-primary" onClick={next}>{i + 1 < questions.length ? "Next question" : "See your score"}</button>
          : <button className="lw-btn lw-btn-primary" disabled={!picked || busy} onClick={check}>{busy ? "Checking…" : "Check answer"}</button>}
      </div>
    </div>
  );
}
