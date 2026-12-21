"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { GRADES, INTERVIEW_CATEGORY_LABEL as CAT, dayInTz, isDue, masteryOf, nextInterval, type Grade } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { useToast } from "@/components/app/Toaster";
import { MASTERY_COL, MASTERY_LABEL, daysWord, errText, useQuestions } from "./shared";

const GRADE_LABEL: Record<Grade, string> = { again: "Missed it", hard: "Hard", good: "Good", easy: "Easy" };
type Mode = "due" | "weak" | "all";

function MasteryByTopic({ qs, picked, toggle }: { qs: Rec[]; picked: Set<string>; toggle: (c: string) => void }) {
  const cats = [...new Set(qs.map((q) => String(q.category)))].sort((a, b) => (CAT[a] ?? a).localeCompare(CAT[b] ?? b));
  const levels = ["mastered", "strong", "learning", "new"] as const;
  return (
    <section className="glass-panel p-5" aria-labelledby="mt-h">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="mt-h" className="font-display text-lg font-semibold">Mastery by topic</h2>
        <div className="flex flex-wrap gap-3 text-xs text-ink-muted">{levels.map((l) => <span key={l} className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: MASTERY_COL[l] }} />{MASTERY_LABEL[l]}</span>)}</div>
      </div>
      <p className="mt-1 text-sm text-ink-muted">Tap topics to practise only those.</p>
      <ul className="mt-4 grid gap-2.5">{cats.map((c) => {
        const inCat = qs.filter((q) => q.category === c);
        const on = picked.size === 0 || picked.has(c);
        return (
          <li key={c}>
            <button onClick={() => toggle(c)} aria-pressed={picked.has(c)} className={`grid w-full grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-[#161616] ${on ? "" : "opacity-40"} ${picked.has(c) ? "bg-[#161616] ring-1 ring-[#5c1a17]" : ""}`}>
              <span className="truncate">{CAT[c] ?? c}</span>
              <span className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[#1a1a1a]">
                {levels.map((l) => { const n = inCat.filter((q) => masteryOf(q) === l).length; return n ? <i key={l} style={{ width: `${(n / inCat.length) * 100}%`, background: MASTERY_COL[l] }} /> : null; })}
              </span>
              <span className="tabular-nums text-ink-muted">{inCat.filter((q) => masteryOf(q) === "mastered").length}/{inCat.length}</span>
            </button>
          </li>
        );
      })}</ul>
    </section>
  );
}

export function Practice() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuestions();
  const today = dayInTz(new Date());
  const all = useMemo(() => (q.data ?? []).filter((x) => !x.archived), [q.data]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<Mode>("due");
  const [deck, setDeck] = useState<Rec[] | null>(null);
  const [pos, setPos] = useState(0);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tally, setTally] = useState<Record<Grade, number>>({ again: 0, hard: 0, good: 0, easy: 0 });
  const [requeued, setRequeued] = useState<Set<string>>(new Set());

  const pool = all.filter((x) => picked.size === 0 || picked.has(String(x.category)));
  const due = pool.filter((x) => isDue(x, today));
  const count = mode === "due" ? due.length : mode === "weak" ? Math.min(15, pool.length) : pool.length;
  const weakest = all.filter((x) => x.reviewCount).sort((a, b) => Number(a.answerScore ?? 0) - Number(b.answerScore ?? 0)).slice(0, 4);
  const toggle = (c: string) => setPicked((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n; });

  const start = () => {
    let list = mode === "due" ? due : [...pool];
    if (mode === "weak") list = [...pool].sort((a, b) => Number(a.answerScore ?? 0) - Number(b.answerScore ?? 0) || Number(b.lapses ?? 0) - Number(a.lapses ?? 0)).slice(0, 15);
    else list = [...list].sort(() => Math.random() - 0.5);
    setDeck(list); setPos(0); setShown(false); setTally({ again: 0, hard: 0, good: 0, easy: 0 }); setRequeued(new Set());
  };
  const card = deck?.[pos];

  const grade = useCallback(async (g: Grade) => {
    if (!card || busy) return;
    setBusy(true);
    try {
      const updated = await api.interviews.review(card.id, g);
      setTally((t) => ({ ...t, [g]: t[g] + 1 }));
      // A missed card comes back once at the end of this session.
      if (g === "again" && !requeued.has(card.id)) { setDeck((d) => (d ? [...d, updated] : d)); setRequeued((s) => new Set(s).add(card.id)); }
      setPos((p) => p + 1); setShown(false);
      void qc.invalidateQueries({ queryKey: ["interview-questions"] });
    } catch (e) { toast({ kind: "error", text: errText(e) }); } finally { setBusy(false); }
  }, [card, busy, requeued, qc, toast]);

  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,select")) return;
      if (e.key === " " && !shown) { e.preventDefault(); setShown(true); }
      if (shown && ["1", "2", "3", "4"].includes(e.key)) void grade(GRADES[Number(e.key) - 1]!);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, shown, grade]);

  if (q.isError) return <p role="alert" className="glass-card p-4 text-[#ff9aa0]">Questions could not load: {errText(q.error)}</p>;
  if (q.isLoading) return <div className="skeleton h-80" />;

  if (deck && card) return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-center justify-between gap-3 text-sm text-ink-muted">
        <span>Card {pos + 1} of {deck.length}</span>
        <button className="underline" onClick={() => setDeck(null)}>End session</button>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#1a1a1a]"><div className="h-full rounded-full bg-signal transition-[width]" style={{ width: `${(pos / deck.length) * 100}%` }} /></div>
      <article className="glass-panel mt-5 p-6 sm:p-8" aria-live="polite">
        <p className="text-sm text-ink-muted">{CAT[card.category] ?? card.category} · difficulty {card.difficulty}/5{masteryOf(card) !== "new" ? ` · ${MASTERY_LABEL[masteryOf(card)]}` : ""}</p>
        <h2 className="mt-3 font-display text-2xl font-semibold leading-snug sm:text-3xl">{card.question}</h2>
        {!shown ? (
          <div className="mt-8">
            <p className="text-sm text-ink-muted">Answer out loud first, as you would in the interview. Then check.</p>
            <button className="btn btn-primary mt-4" onClick={() => setShown(true)}>Show answer <span className="ml-2 text-xs opacity-60">Space</span></button>
          </div>
        ) : (
          <div className="mt-6 grid gap-5">
            {card.myAnswer && <div><h3 className="text-sm font-semibold text-ink-muted">Your answer</h3><p className="mt-1 whitespace-pre-wrap">{card.myAnswer}</p></div>}
            <div><h3 className="text-sm font-semibold text-ink-muted">Model answer</h3><p className="mt-1 whitespace-pre-wrap">{card.recommendedAnswer || <span className="text-ink-faint">No model answer yet. Add one in the question bank.</span>}</p></div>
            <div>
              <p className="text-sm text-ink-muted">How well did you answer?</p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{GRADES.map((g, i) => (
                <button key={g} disabled={busy} onClick={() => grade(g)} className={`rounded-xl border px-3 py-3 text-left transition-colors hover:border-[#4a4a4a] ${g === "good" ? "border-[#5c1a17] bg-[#1a0d0c]" : "border-[#2c2c2c]"}`}>
                  <span className="block font-medium">{GRADE_LABEL[g]} <span className="text-xs text-ink-faint">{i + 1}</span></span>
                  <span className="text-xs text-ink-muted">Again in {daysWord(nextInterval(card, g))}</span>
                </button>
              ))}</div>
            </div>
          </div>
        )}
      </article>
    </div>
  );

  if (deck && !card) {
    const done = Object.values(tally).reduce((a, b) => a + b, 0);
    const nextDue = all.filter((x) => x.nextReviewAt && x.nextReviewAt > today).map((x) => String(x.nextReviewAt)).sort()[0];
    return (
      <div className="glass-panel mx-auto max-w-2xl p-8 text-center">
        <h2 className="font-display text-3xl font-semibold">Session done</h2>
        <p className="mt-2 text-ink-muted">{done} answer{done === 1 ? "" : "s"} reviewed{nextDue ? `. Next questions are due on ${new Date(`${nextDue}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}.` : "."}</p>
        <dl className="mx-auto mt-6 grid max-w-md grid-cols-4 gap-2">{GRADES.map((g) => <div key={g} className="rounded-lg bg-[#141414] p-3"><dt className="text-xs text-ink-muted">{GRADE_LABEL[g]}</dt><dd className="font-display text-2xl font-semibold">{tally[g]}</dd></div>)}</dl>
        <div className="mt-6 flex justify-center gap-2"><button className="btn btn-quiet" onClick={() => setDeck(null)}>Back</button><button className="btn btn-primary" onClick={start} disabled={!count}>Practise again</button></div>
      </div>
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
      <section className="glass-panel p-6" aria-labelledby="pr-h">
        <h2 id="pr-h" className="font-display text-2xl font-semibold">{due.length ? `${due.length} question${due.length === 1 ? "" : "s"} due today` : "Nothing due today"}</h2>
        <p className="mt-1 text-ink-muted">Questions you miss come back tomorrow; ones you know come back less often, from days to months apart.</p>
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm text-ink-muted">Practise</legend>
          <div className="grid gap-2 sm:grid-cols-3">{([["due", "Due now", `${due.length} questions`], ["weak", "Weakest first", "Lowest scores, up to 15"], ["all", "Everything", `${pool.length} questions, shuffled`]] as const).map(([m, l, d]) => (
            <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={`rounded-xl border p-3 text-left ${mode === m ? "border-ink bg-[#161616]" : "border-[#2c2c2c] hover:border-[#4a4a4a]"}`}>
              <span className="block font-medium">{l}</span><span className="text-sm text-ink-muted">{d}</span>
            </button>
          ))}</div>
        </fieldset>
        <p className="mt-4 text-sm text-ink-muted">{picked.size ? `Topics: ${[...picked].map((c) => CAT[c] ?? c).join(", ")}` : "All topics."} {picked.size > 0 && <button className="underline" onClick={() => setPicked(new Set())}>Clear</button>}</p>
        <button className="btn btn-accent mt-4" disabled={!count} onClick={start}>{count ? `Start · ${count} card${count === 1 ? "" : "s"}` : "Nothing to practise"}</button>
        {!all.length && <p className="mt-4 text-sm text-ink-muted">Add questions in the question bank to start practising.</p>}
        <dl className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">{(["mastered", "strong", "learning", "new"] as const).map((l) => (
          <div key={l} className="rounded-lg bg-[#141414] p-3"><dt className="text-xs text-ink-muted">{MASTERY_LABEL[l]}</dt><dd className="font-display text-2xl font-semibold">{all.filter((x) => masteryOf(x) === l).length}</dd></div>
        ))}</dl>
        {weakest.length > 0 && (
          <div className="mt-6">
            <h3 className="text-sm font-semibold">Weakest answers</h3>
            <ul className="mt-2 grid gap-1.5">{weakest.map((x) => (
              <li key={x.id} className="flex items-baseline justify-between gap-3 border-b border-[#1a1a1a] pb-1.5 text-sm last:border-0">
                <span className="min-w-0 truncate">{x.question}</span>
                <span className="shrink-0 tabular-nums text-ink-muted">{Number(x.answerScore).toFixed(1)}/10{Number(x.lapses) ? ` · missed ${x.lapses}×` : ""}</span>
              </li>))}</ul>
          </div>
        )}
      </section>
      <MasteryByTopic qs={all} picked={picked} toggle={toggle} />
    </div>
  );
}
