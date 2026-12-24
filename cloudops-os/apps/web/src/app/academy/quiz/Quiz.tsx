"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { loadState, update, type QuizAttempt } from "@/lib/academy-local";

type Q = { id: string; kind: string; prompt: string; context?: string; options: Array<{ id: string; text: string }>; difficulty: string; domain: string; service: string; certifications?: string[]; tags?: string[] };
type Graded = { id: string; picked: string[]; correct: boolean; options: Array<{ id: string; text: string; correct: boolean; why: string }>; explanation: string; reference: string };
type Mode = "practice" | "timed" | "daily";

const DOMAINS: Record<string, string> = { aws: "AWS Cloud", devops: "DevOps", sre: "SRE", platform: "Platform", ai: "Agentic AI" };
const CERTS: Record<string, string> = { clf: "Cloud Practitioner", saa: "Solutions Architect Assoc.", dva: "Developer Assoc.", soa: "CloudOps Engineer Assoc." };
const LEVELS: Record<string, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", expert: "Production expert" };
const SECONDS_PER_Q = 90;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };

async function grade(answers: Array<{ id: string; picked: string[] }>): Promise<Graded[]> {
  const r = await fetch("/api/academy/grade", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ answers }), credentials: "omit" });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body?.error?.message ?? "Could not check your answers. Try again.");
  return body.results;
}

export function Quiz({ questions, dailyIds, today, initialMode, initialService }: { questions: Q[]; dailyIds: string[]; today: string; initialMode: Mode; initialService: string }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [f, setF] = useState({ domain: "", service: initialService, cert: "", level: "", count: "10", wrongOnly: false });
  const [phase, setPhase] = useState<"setup" | "run" | "review">("setup");
  const [set, setSet] = useState<Q[]>([]);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [checked, setChecked] = useState<Record<string, Graded>>({});
  const [results, setResults] = useState<Graded[]>([]);
  const [left, setLeft] = useState(0);
  const [onlyWrong, setOnlyWrong] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(0);
  const [wrongBefore, setWrongBefore] = useState<Set<string>>(new Set());
  useEffect(() => {
    const last = new Map<string, boolean>();
    for (const a of loadState().attempts) for (const it of a.items) last.set(it.id, it.correct);
    setWrongBefore(new Set([...last].filter(([, ok]) => !ok).map(([id]) => id)));
  }, [phase]);

  const services = useMemo(() => [...new Set(questions.map((q) => q.service))].sort(), [questions]);
  const pool = useMemo(() => questions.filter((q) =>
    (!f.domain || q.domain === f.domain) && (!f.service || q.service.toLowerCase() === f.service.toLowerCase()) &&
    (!f.cert || (q.certifications ?? []).includes(f.cert)) && (!f.level || q.difficulty === f.level) && (!f.wrongOnly || wrongBefore.has(q.id))), [questions, f, wrongBefore]);

  const start = (custom?: Q[]) => {
    let chosen = custom ?? (mode === "daily" ? dailyIds.map((id) => questions.find((q) => q.id === id)!).filter(Boolean) : shuffle(pool).slice(0, f.count === "all" ? pool.length : Number(f.count)));
    if (!chosen.length) return setErr("No questions match those filters.");
    // Options appear in a new order each time (true/false stays as written); grading is by option id.
    chosen = chosen.map((x) => (x.kind === "truefalse" ? x : { ...x, options: shuffle(x.options) }));
    setErr(null); setSet(chosen); setIdx(0); setAnswers({}); setChecked({}); setResults([]); setOnlyWrong(false);
    setLeft(chosen.length * SECONDS_PER_Q); started.current = Date.now(); setPhase("run");
  };

  const finish = async (graded?: Graded[]) => {
    setBusy(true); setErr(null);
    try {
      const res = graded ?? await grade(set.map((q) => ({ id: q.id, picked: answers[q.id] ?? [] })));
      setResults(res); setPhase("review");
      const byId = new Map(set.map((q) => [q.id, q]));
      const attempt: QuizAttempt = { at: new Date().toISOString(), mode, seconds: Math.round((Date.now() - started.current) / 1000),
        items: res.map((r) => { const q = byId.get(r.id)!; return { id: r.id, service: q.service, domain: q.domain, difficulty: q.difficulty, certs: q.certifications ?? [], correct: r.correct }; }) };
      update((s) => ({ ...s, attempts: [...s.attempts, attempt] }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (x) { setErr(x instanceof Error ? x.message : "Could not check your answers."); } finally { setBusy(false); }
  };

  // Timed exams submit themselves when time runs out.
  const finishRef = useRef(finish); finishRef.current = finish;
  useEffect(() => {
    if (phase !== "run" || mode === "practice") return;
    const t = setInterval(() => setLeft((l) => { if (l <= 1) { clearInterval(t); void finishRef.current(); return 0; } return l - 1; }), 1000);
    return () => clearInterval(t);
  }, [phase, mode]);

  const q = set[idx];
  const pick = (optId: string, multi: boolean) => setAnswers((a) => {
    const cur = a[q!.id] ?? [];
    return { ...a, [q!.id]: multi ? (cur.includes(optId) ? cur.filter((x) => x !== optId) : [...cur, optId]) : [optId] };
  });
  const checkOne = async () => {
    if (!q || !(answers[q.id] ?? []).length) return setErr("Choose an answer first.");
    setBusy(true); setErr(null);
    try { const [g] = await grade([{ id: q.id, picked: answers[q.id]! }]); if (g) setChecked((c) => ({ ...c, [q.id]: g })); }
    catch (x) { setErr(x instanceof Error ? x.message : "Could not check."); } finally { setBusy(false); }
  };

  /* ---------- setup ---------- */
  if (phase === "setup") {
    const sel = (k: "domain" | "service" | "cert" | "level" | "count", label: string, opts: Array<[string, string]>) => (
      <div><label htmlFor={`qz-${k}`} className="mb-1 block text-sm text-ink-muted">{label}</label>
        <select id={`qz-${k}`} className="ac-select w-full" value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
    );
    return (
      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <fieldset className="grid content-start gap-2">
          <legend className="mb-2 text-sm text-ink-muted">Mode</legend>
          {([["practice", "Practice", "Check each answer as you go."], ["timed", "Timed exam", `${SECONDS_PER_Q} seconds per question; results at the end.`], ["daily", "Daily challenge", `Today's five (${today}), the same for everyone.`]] as const).map(([v, l, d]) => (
            <label key={v} className="ac-choice"><input type="radio" name="mode" className="mt-1 accent-[var(--bp-accent)]" checked={mode === v} onChange={() => setMode(v)} /><span><span className="block font-semibold">{l}</span><span className="text-sm text-ink-muted">{d}</span></span></label>
          ))}
        </fieldset>
        <div className="ac-panel grid content-start gap-4 p-5">
          {mode === "daily" ? <p className="text-ink-muted">Five questions picked for {today}. Come back tomorrow for a new set.</p> : <>
            <div className="grid gap-3 sm:grid-cols-2">
              {sel("domain", "Domain", [["", "All domains"], ...Object.entries(DOMAINS)])}
              {sel("service", "Service or topic", [["", "All"], ...services.map((s) => [s, s] as [string, string])])}
              {sel("cert", "Certification", [["", "Any"], ...Object.entries(CERTS)])}
              {sel("level", "Difficulty", [["", "Any"], ...Object.entries(LEVELS)])}
              {sel("count", "Questions", [["5", "5"], ["10", "10"], ["20", "20"], ["all", "All matching"]])}
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[var(--bp-accent)]" checked={f.wrongOnly} onChange={(e) => setF((x) => ({ ...x, wrongOnly: e.target.checked }))} disabled={!wrongBefore.size} />Only questions I got wrong last time ({wrongBefore.size})</label>
            <p className="text-sm text-ink-muted">{pool.length} question{pool.length === 1 ? "" : "s"} match.</p>
          </>}
          {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
          <button className="ac-btn justify-self-start" onClick={() => start()}>Start</button>
        </div>
      </div>
    );
  }

  /* ---------- review ---------- */
  if (phase === "review") {
    const right = results.filter((r) => r.correct).length;
    const pct = Math.round((right / Math.max(1, results.length)) * 100);
    const secs = Math.round((Date.now() - started.current) / 1000);
    const shown = results.filter((r) => !onlyWrong || !r.correct);
    const byId = new Map(set.map((x) => [x.id, x]));
    return (
      <div className="grid gap-5">
        <div className="ac-panel flex flex-wrap items-center gap-6 p-5">
          <div><p className="text-sm text-ink-muted">Score</p><p className="text-4xl font-bold tabular-nums">{right}/{results.length}</p></div>
          <div className="min-w-[200px] flex-1"><div className="h-3 rounded-full bg-tint"><div className="h-3 rounded-full" style={{ width: `${pct}%`, background: pct >= 70 ? "var(--color-ok)" : pct >= 50 ? "var(--color-warn)" : "var(--color-critical)" }} /></div><p className="mt-1 text-sm text-ink-muted">{pct}% accuracy · {mmss(secs)}</p></div>
          <div className="flex flex-wrap gap-2">
            {right < results.length && <button className="ac-btn-quiet" onClick={() => start(set.filter((x) => !results.find((r) => r.id === x.id)?.correct))}>Retry the {results.length - right} I missed</button>}
            <button className="ac-btn" onClick={() => setPhase("setup")}>New quiz</button>
            <Link className="ac-btn-quiet" href="/academy/progress">My progress</Link>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[var(--bp-accent)]" checked={onlyWrong} onChange={(e) => setOnlyWrong(e.target.checked)} />Show only incorrect answers</label>
        <ol className="grid gap-4">{shown.map((r) => {
          const qq = byId.get(r.id)!;
          return (
            <li key={r.id} className={`ac-panel p-5 ${r.correct ? "" : "border-[var(--color-critical)]"}`}>
              <p className="text-xs text-ink-muted">{qq.service} · {LEVELS[qq.difficulty]} · <span style={{ color: r.correct ? "var(--color-ok)" : "var(--color-critical)" }}>{r.correct ? "Correct" : r.picked.length ? "Incorrect" : "Not answered"}</span></p>
              {qq.context && <div className="ac-pre mt-2"><pre>{qq.context}</pre></div>}
              <p className="mt-2 font-semibold">{qq.prompt}</p>
              <ul className="mt-3 grid gap-2">{r.options.map((o) => {
                const mine = r.picked.includes(o.id);
                return (
                  <li key={o.id} className={`ac-choice cursor-default ${o.correct ? "ac-right" : mine ? "ac-wrong" : ""}`}>
                    <span aria-hidden className="w-5 shrink-0">{o.correct ? "✓" : mine ? "✗" : ""}</span>
                    <span><span className="block">{o.text}{mine && <span className="ml-2 text-xs text-ink-muted">(your answer)</span>}</span>{o.why && <span className="mt-1 block text-sm text-ink-muted">{o.why}</span>}</span>
                  </li>
                );
              })}</ul>
              {r.explanation && <p className="mt-3 text-sm">{r.explanation}</p>}
              {r.reference && /^https?:\/\//.test(r.reference) && <a className="mt-2 inline-block text-sm underline" href={r.reference} target="_blank" rel="noopener noreferrer">Documentation</a>}
            </li>
          );
        })}</ol>
      </div>
    );
  }

  /* ---------- running ---------- */
  const multi = q!.kind === "multi";
  const g = checked[q!.id];
  const mine = answers[q!.id] ?? [];
  const answered = Object.values(answers).filter((a) => a.length).length;
  return (
    <div className="ac-panel grid gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-muted">
        <span>Question {idx + 1} of {set.length} · {q!.service} · {LEVELS[q!.difficulty]}</span>
        {mode !== "practice" && <span className={`font-mono tabular-nums ${left < 60 ? "text-[var(--color-critical)]" : ""}`} aria-live="off">⏱ {mmss(left)}</span>}
      </div>
      <div className="h-1.5 rounded-full bg-tint"><div className="h-1.5 rounded-full" style={{ width: `${((idx + 1) / set.length) * 100}%`, background: "var(--bp-accent)" }} /></div>
      {q!.context && <div className="ac-pre"><pre>{q!.context}</pre></div>}
      <fieldset className="grid gap-2" disabled={!!g}>
        <legend className="mb-2 text-lg font-semibold">{q!.prompt}{multi && <span className="ml-2 text-sm font-normal text-ink-muted">(choose all that apply)</span>}</legend>
        {q!.options.map((o) => {
          const st = g ? (g.options.find((x) => x.id === o.id)?.correct ? "ac-right" : mine.includes(o.id) ? "ac-wrong" : "") : "";
          const why = g?.options.find((x) => x.id === o.id)?.why;
          return (
            <label key={o.id} className={`ac-choice ${st}`}>
              <input type={multi ? "checkbox" : "radio"} name={`q-${q!.id}`} className="mt-1 h-4 w-4 accent-[var(--bp-accent)]" checked={mine.includes(o.id)} onChange={() => pick(o.id, multi)} />
              <span><span className="block">{o.text}</span>{why && <span className="mt-1 block text-sm text-ink-muted">{why}</span>}</span>
            </label>
          );
        })}
      </fieldset>
      {g && <p className="text-sm"><b style={{ color: g.correct ? "var(--color-ok)" : "var(--color-critical)" }}>{g.correct ? "Correct." : "Not quite."}</b> {g.explanation}</p>}
      {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
      <div className="flex flex-wrap justify-between gap-2">
        <button className="ac-btn-quiet" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>← Back</button>
        <div className="flex flex-wrap gap-2">
          {mode === "practice" && !g && <button className="ac-btn" disabled={busy} onClick={checkOne}>{busy ? "Checking…" : "Check answer"}</button>}
          {idx < set.length - 1 && (mode !== "practice" || g) && <button className={mode === "practice" ? "ac-btn" : "ac-btn-quiet"} onClick={() => { setErr(null); setIdx(idx + 1); }}>Next →</button>}
          {(idx === set.length - 1 || mode !== "practice") && (mode !== "practice" || g) && (
            <button className={idx === set.length - 1 ? "ac-btn" : "ac-btn-quiet"} disabled={busy} onClick={() => finish(mode === "practice" ? set.map((x) => checked[x.id]).filter(Boolean) as Graded[] : undefined)}>
              {busy ? "Checking…" : mode === "practice" ? "See results" : `Submit (${answered} of ${set.length} answered)`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
