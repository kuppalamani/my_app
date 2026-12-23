"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { INTERVIEW_CATEGORY_LABEL as CAT, dayInTz, isDue, masteryOf } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";
import { MASTERY_COL, MASTERY_LABEL, errText, fmtDate, useInterviews, useQuestions } from "./shared";

type Draft = { question: string; category: string; difficulty: number; myAnswer: string; recommendedAnswer: string; experienceId: string };
export const blankQuestion = (experienceId = ""): Draft => ({ question: "", category: "aws", difficulty: 3, myAnswer: "", recommendedAnswer: "", experienceId });

export function QuestionDialog({ draft, rec, onClose }: { draft: Draft | null; rec: Rec | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const interviews = useInterviews();
  const [f, setF] = useState<Draft>(draft ?? blankQuestion());
  const [seed, setSeed] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  if (draft !== seed) { setSeed(draft); if (draft) setF(draft); setErr(null); setConfirmDel(false); }
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: k === "difficulty" ? Number(e.target.value) : e.target.value }));
  const refresh = () => qc.invalidateQueries({ queryKey: ["interview-questions"] });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.question.trim().length < 5) return setErr("Write the question as it was asked.");
    setBusy(true); setErr(null);
    const data: Record<string, unknown> = { question: f.question.trim(), category: f.category, difficulty: f.difficulty };
    for (const k of ["myAnswer", "recommendedAnswer", "experienceId"] as const) if (f[k].trim()) data[k] = f[k].trim();
    try {
      if (rec) await api.update("interview-questions", rec, data); else await api.create("interview-questions", data);
      await refresh();
      toast({ kind: "ok", text: rec ? "Question updated." : "Question added. It's due for practice today." });
      onClose();
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!rec) return;
    try { await api.remove("interview-questions", rec.id); await refresh(); toast({ kind: "info", text: "Question deleted." }); onClose(); }
    catch (x) { setErr(errText(x)); }
  };

  return (
    <Dialog open={!!draft} onClose={onClose} title={rec ? "Edit question" : "Add a question"}>
      <form onSubmit={save} noValidate className="grid gap-3">
        <div><label htmlFor="iq-q" className="mb-1 block text-sm text-ink-muted">Question</label><textarea id="iq-q" rows={2} className="field" value={f.question} onChange={set("question")} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label htmlFor="iq-c" className="mb-1 block text-sm text-ink-muted">Topic</label><select id="iq-c" className="field" value={f.category} onChange={set("category")}>{Object.entries(CAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><label htmlFor="iq-d" className="mb-1 block text-sm text-ink-muted">Difficulty</label><select id="iq-d" className="field" value={f.difficulty} onChange={set("difficulty")}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} · {["Basic", "Easy", "Medium", "Hard", "Expert"][n - 1]}</option>)}</select></div>
        </div>
        <div><label htmlFor="iq-m" className="mb-1 block text-sm text-ink-muted">Your answer</label><textarea id="iq-m" rows={3} className="field" placeholder="What you said, or would say" value={f.myAnswer} onChange={set("myAnswer")} /></div>
        <div><label htmlFor="iq-r" className="mb-1 block text-sm text-ink-muted">Model answer</label><textarea id="iq-r" rows={4} className="field" placeholder="The strongest answer you can write, for practice" value={f.recommendedAnswer} onChange={set("recommendedAnswer")} /></div>
        <div><label htmlFor="iq-e" className="mb-1 block text-sm text-ink-muted">Asked in</label>
          <select id="iq-e" className="field" value={f.experienceId} onChange={set("experienceId")}><option value="">Not from a specific interview</option>
            {(interviews.data ?? []).sort((a, b) => String(b.date).localeCompare(String(a.date))).map((i) => <option key={i.id} value={i.id}>{i.company} · {i.round} · {fmtDate(i.date)}</option>)}</select></div>
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        <div className="flex flex-wrap justify-between gap-2">
          {rec ? (confirmDel ? <span className="flex items-center gap-2 text-sm">Delete this question? <button type="button" className="btn btn-danger" onClick={remove}>Delete</button><button type="button" className="btn btn-quiet" onClick={() => setConfirmDel(false)}>Keep</button></span>
            : <button type="button" className="btn btn-danger" onClick={() => setConfirmDel(true)}>Delete</button>) : <span />}
          <div className="flex gap-2"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
        </div>
      </form>
    </Dialog>
  );
}

export const toDraft = (q: Rec): Draft => ({ question: q.question, category: q.category, difficulty: q.difficulty ?? 3, myAnswer: q.myAnswer ?? "", recommendedAnswer: q.recommendedAnswer ?? "", experienceId: q.experienceId ?? "" });

export function Bank() {
  const q = useQuestions();
  const today = dayInTz(new Date());
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("all");
  const [mastery, setMastery] = useState("all");
  const [editing, setEditing] = useState<{ d: Draft; rec: Rec | null } | null>(null);
  const items = useMemo(() => (q.data ?? [])
    .filter((x) => cat === "all" || x.category === cat)
    .filter((x) => mastery === "all" || (mastery === "due" ? isDue(x, today) : masteryOf(x) === mastery))
    .filter((x) => !search || `${x.question} ${x.myAnswer ?? ""} ${x.recommendedAnswer ?? ""}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => String(a.nextReviewAt ?? "0").localeCompare(String(b.nextReviewAt ?? "0"))), [q.data, cat, mastery, search, today]);
  const cats = [...new Set((q.data ?? []).map((x) => String(x.category)))];

  return (
    <div>
      <div className="glass-card flex flex-wrap items-center gap-3 p-3">
        <label className="sr-only" htmlFor="qb-s">Search questions</label>
        <input id="qb-s" className="field w-full sm:w-auto sm:max-w-xs sm:flex-1" placeholder="Search questions and answers" value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="sr-only" htmlFor="qb-c">Topic</label>
        <select id="qb-c" className="field flex-1 sm:w-auto sm:flex-none" value={cat} onChange={(e) => setCat(e.target.value)}><option value="all">All topics</option>{cats.map((c) => <option key={c} value={c}>{CAT[c] ?? c}</option>)}</select>
        <label className="sr-only" htmlFor="qb-m">Mastery</label>
        <select id="qb-m" className="field flex-1 sm:w-auto sm:flex-none" value={mastery} onChange={(e) => setMastery(e.target.value)}><option value="all">Any mastery</option><option value="due">Due now</option>{Object.entries(MASTERY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button className="btn btn-primary sm:ml-auto" onClick={() => setEditing({ d: blankQuestion(), rec: null })}>Add question</button>
      </div>
      {q.isLoading && <div className="skeleton mt-4 h-60" />}
      {q.isError && <p role="alert" className="glass-card mt-4 p-4 text-danger-ink">Questions could not load: {errText(q.error)}</p>}
      {q.data && items.length === 0 && <p className="glass-card mt-4 p-8 text-center text-ink-muted">{q.data.length ? "No questions match these filters." : "No questions yet. Add the ones you were asked, or want to be ready for."}</p>}
      <ul className="mt-4 grid gap-2">{items.map((x) => {
        const m = masteryOf(x), due = isDue(x, today);
        return (
          <li key={x.id}>
            <button className="glass-card grid w-full gap-2 p-4 text-left transition-colors hover:border-line-hover sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" onClick={() => setEditing({ d: toDraft(x), rec: x })}>
              <span className="min-w-0">
                <span className="block font-medium">{x.question}</span>
                <span className="mt-1 block text-sm text-ink-muted">{CAT[x.category] ?? x.category} · difficulty {x.difficulty}/5{x.recommendedAnswer ? "" : " · no model answer yet"}</span>
              </span>
              <span className="flex items-center gap-3 text-sm sm:justify-end">
                <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: MASTERY_COL[m] }} />{MASTERY_LABEL[m]}</span>
                <span className={due ? "text-signal" : "text-ink-muted"}>{due ? "Due now" : `Next ${new Date(`${x.nextReviewAt}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}`}</span>
              </span>
            </button>
          </li>
        );
      })}</ul>
      <QuestionDialog draft={editing?.d ?? null} rec={editing?.rec ?? null} onClose={() => setEditing(null)} />
    </div>
  );
}
