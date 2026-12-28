"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CERT_OUTLINES, CHAPTER_QUESTION_LIMIT, answerPrompt, classifyQuestion, coverage, intakeIssues, originalsPrompt, parseQuestions, similarQuestion,
  type Classified, type Exam, type IntakeQuestion,
} from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { useToast } from "@/components/app/Toaster";

type Source = "own" | "licensed" | "unknown";
type Item = IntakeQuestion & Classified & { id: string; pick: boolean };
const KEY = "cos-intake-v1";
const LEVELS = ["beginner", "intermediate", "advanced"] as const;
const examName = (k: Exam) => CERT_OUTLINES.find((o) => o.key === k)!;
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
let seq = 0;

const SOURCES: Array<[Source, string, string]> = [
  ["own", "I wrote these", "Your own questions, or ones written for you."],
  ["licensed", "I have written permission", "A licence or agreement lets you sell them."],
  ["unknown", "Exam dumps, or I'm not sure", "Used only to see which topics to cover. The questions can't go into a book."],
];

export function Intake() {
  const qc = useQueryClient();
  const toast = useToast();
  const books = useQuery({ queryKey: ["ebooks"], queryFn: () => api.listAll("ebooks") });
  const chapters = useQuery({ queryKey: ["ebook-chapters-all"], queryFn: () => api.listAll("ebook-chapters") });
  const [source, setSource] = useState<Source | null>(null);
  const [text, setText] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [show, setShow] = useState<"all" | "todo" | "ready">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(50);
  const [busy, setBusy] = useState<string | null>(null);
  const loaded = useRef(false);

  // Unfinished work stays in this browser until it is added to a book.
  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as { source: Source; items: Item[] } | null; if (s?.items?.length) { setSource(s.source); setItems(s.items); seq = Math.max(0, ...s.items.map((x) => Number(x.id.slice(1)) || 0)); } } catch { /* start empty */ }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try { if (items.length && source !== "unknown") localStorage.setItem(KEY, JSON.stringify({ source, items })); else localStorage.removeItem(KEY); } catch { /* too large or blocked: still usable */ }
  }, [items, source]);

  const inBooks = useMemo(() => (chapters.data ?? []).flatMap((c) => ((c.questions ?? []) as Array<{ prompt: string }>).map((q) => q.prompt)), [chapters.data]);
  const repeats = useMemo(() => {
    const out = new Map<string, string>();
    items.forEach((x, i) => {
      if (inBooks.some((p) => similarQuestion(p, x.prompt))) out.set(x.id, "Already in one of your books.");
      else { const e = items.slice(0, i).find((y) => similarQuestion(y.prompt, x.prompt)); if (e) out.set(x.id, `Same as question ${e.n}.`); }
    });
    return out;
  }, [items, inBooks]);
  const issuesOf = (x: Item) => [...intakeIssues(x), ...(repeats.has(x.id) ? [repeats.get(x.id)!] : [])];
  const ready = items.filter((x) => !issuesOf(x).length), chosen = ready.filter((x) => x.pick);
  const noAnswer = items.filter((x) => !x.copied && x.options.length >= 2 && (!x.options.some((o) => o.correct) || x.explanation.trim().length < 20));
  const shown = items.filter((x) => show === "all" || (show === "ready") === !issuesOf(x).length);
  const patch = (id: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const read = () => {
    const found = parseQuestions(text);
    if (!found.length) return toast({ kind: "error", text: "No questions found. Start each one with a number, and each option with a letter." });
    // Pasting back answered questions fills in the ones already here.
    let filled = 0;
    const next = [...items], fresh: Item[] = [];
    for (const q of found) {
      const k = next.findIndex((x) => similarQuestion(x.prompt, q.prompt) && x.options.length === q.options.length);
      if (k >= 0 && q.options.some((o) => o.correct)) { next[k] = { ...next[k]!, options: q.options, explanation: q.explanation || next[k]!.explanation, problems: q.problems }; filled++; }
      else if (k < 0) fresh.push({ ...q, ...classifyQuestion(q), id: `q${++seq}`, pick: true });
    }
    setItems([...next, ...fresh]); setText(""); setShow("all");
    toast({ kind: "ok", text: [fresh.length ? `${fresh.length} question${fresh.length === 1 ? "" : "s"} read` : "", filled ? `${filled} answer${filled === 1 ? "" : "s"} filled in` : ""].filter(Boolean).join(", ") || "Those questions are already in the list." });
  };
  const copy = async (what: string, done: string) => { try { await navigator.clipboard.writeText(what); toast({ kind: "ok", text: done }); } catch { toast({ kind: "error", text: "Your browser blocked copying." }); } };

  const bookFor = (exam: Exam) => (books.data ?? []).find((b) => b.cert === exam && !b.archived);
  const addAll = async () => {
    if (source !== "own" && source !== "licensed") return;
    const done = new Set<string>();
    let failure: string | null = null;
    try {
      for (const exam of [...new Set(chosen.map((x) => x.exam))]) {
        const book = bookFor(exam);
        if (!book) continue;
        setBusy(`Adding to ${book.title}…`);
        let rest = chosen.filter((x) => x.exam === exam).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
        // Read again just before writing, so edits made in another tab aren't lost.
        const chs = (await api.listAll("ebook-chapters", { parentId: book.id })).filter((c) => c.kind === "questions").sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        const maxOrder = Math.max(0, ...(chapters.data ?? []).filter((c) => c.ebookId === book.id && c.kind !== "mock").map((c) => c.order ?? 0));
        const rec = (x: Item) => ({ prompt: x.prompt, options: x.options, explanation: x.explanation, domain: x.domain });
        for (const c of chs) {
          const take = rest.slice(0, CHAPTER_QUESTION_LIMIT - (c.questions?.length ?? 0));
          if (!take.length) continue;
          // New questions mean the chapter needs another read before it is sold.
          await api.update("ebook-chapters", c, { questions: [...(c.questions ?? []), ...take.map(rec)], ...(c.status === "final" ? { status: "review" } : {}) });
          take.forEach((x) => done.add(x.id)); rest = rest.slice(take.length);
        }
        for (let n = chs.length + 1; rest.length; n++) {
          const take = rest.slice(0, CHAPTER_QUESTION_LIMIT);
          await api.create("ebook-chapters", { ebookId: book.id, kind: "questions", title: `Practice questions ${n}`, status: "draft", order: Math.min(9999, maxOrder + n), body: "Answer each question before turning to the answers at the end of the chapter.", questions: take.map(rec) });
          take.forEach((x) => done.add(x.id)); rest = rest.slice(take.length);
        }
      }
    } catch (e) { failure = errText(e); }
    setBusy(null);
    setItems((xs) => xs.filter((x) => !done.has(x.id)));
    await qc.invalidateQueries({ queryKey: ["ebook-chapters-all"] });
    toast(failure ? { kind: "error", text: `${done.size} added, then: ${failure}` } : { kind: "ok", text: `${done.size} question${done.size === 1 ? "" : "s"} added. Read the chapters before you mark them final.` });
  };

  const missing = [...new Set(chosen.map((x) => x.exam))].filter((e) => !bookFor(e));
  const topics = source === "unknown" ? coverage(items) : [];

  return (
    <div className="grid grid-cols-1 gap-5">
      <header>
        <p className="text-sm text-ink-muted"><Link href="/app/ebooks" className="hover:underline">eBooks</Link></p>
        <h1 className="text-2xl font-semibold">Question intake</h1>
        <p className="mt-1 max-w-[68ch] text-ink-muted">Paste questions. Each one is sorted into the right book by exam, topic and level. You check the answers before anything is added.</p>
      </header>

      <section className="glass-panel p-5" aria-labelledby="src-h">
        <h2 id="src-h" className="font-semibold">Where do these questions come from?</h2>
        <div role="radiogroup" aria-labelledby="src-h" className="mt-3 grid gap-2 md:grid-cols-3">
          {SOURCES.map(([k, t, d]) => (
            <label key={k} className={`flex cursor-pointer gap-3 rounded-[14px] border p-4 ${source === k ? "border-signal bg-m-blue-bg/50" : "border-line hover:border-line-strong"}`}>
              <input type="radio" name="src" checked={source === k} onChange={() => { if (items.length && (k === "unknown") !== (source === "unknown") && source) { if (!window.confirm("Changing this clears the questions on this page. Continue?")) return; setItems([]); } setSource(k); }} className="mt-1 accent-[var(--color-signal)]" />
              <span><span className="block font-medium">{t}</span><span className="block text-sm text-ink-muted">{d}</span></span>
            </label>
          ))}
        </div>
        {source === "unknown" && <p className="mt-3 rounded-[14px] bg-tint p-4 text-sm">Leaked exam questions belong to AWS, and candidates agree to keep them secret. Selling them can get the book removed, your certification cancelled and your payment account closed. Paste them here to count topics only, then write new questions on the same topics. Nothing you paste is saved.</p>}
        {source && <>
          <label htmlFor="in-t" className="mt-5 block font-medium">Paste questions</label>
          <textarea id="in-t" className="field mt-2 min-h-44 font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder={"1. Which service runs code without servers?\nA. Amazon EC2\nB. AWS Lambda\nAnswer: B\nExplanation: Lambda runs code when an event arrives."} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button className="btn btn-primary" disabled={!text.trim()} onClick={read}>Read questions</button>
            <label className="btn btn-quiet cursor-pointer">Open a text file<input type="file" accept=".txt,.md,text/plain" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; if (f.size > 5_000_000) return toast({ kind: "error", text: "That file is over 5 MB. Split it into parts." }); setText(await f.text()); }} /></label>
            {items.length > 0 && <button className="btn btn-quiet" onClick={() => { if (window.confirm(`Remove all ${items.length} questions from this page? Your books aren't changed.`)) setItems([]); }}>Clear list</button>}
          </div>
        </>}
      </section>

      {source === "unknown" && items.length > 0 && (
        <section className="glass-panel p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Topics in {items.length} questions</h2>
            <button className="btn btn-primary" onClick={() => copy(originalsPrompt(topics), "Copied. Paste it into Claude to draft original questions, then bring them back here as your own.")}>Copy a request for original questions</button></div>
          <div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-ink-muted"><th className="py-2 pr-4 font-medium">Book</th><th className="pr-4 font-medium">Exam domain</th><th className="pr-4 font-medium">Service</th><th className="text-right font-medium">Questions</th></tr></thead>
            <tbody>{topics.map((t) => <tr key={`${t.exam}${t.domain}${t.service}`} className="border-t border-line"><td className="py-2 pr-4">{examName(t.exam).examCode}</td><td className="pr-4">{t.domain}</td><td className="pr-4">{t.service}</td><td className="text-right tabular-nums">{t.n}</td></tr>)}</tbody></table></div>
        </section>
      )}

      {source !== "unknown" && items.length > 0 && (
        <>
          <section className="glass-panel p-5" aria-labelledby="sum-h">
            <h2 id="sum-h" className="font-semibold">Where they will go</h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {CERT_OUTLINES.map((o) => {
                const mine = items.filter((x) => x.exam === o.key), b = bookFor(o.key);
                return <li key={o.key} className="rounded-[14px] border border-line p-4"><span className="text-sm text-ink-muted">{o.examCode}</span><span className="block text-2xl font-semibold tabular-nums">{mine.length}</span>
                  <span className="block text-sm text-ink-muted">{LEVELS.map((l) => `${mine.filter((x) => x.level === l).length} ${l}`).join(", ")}</span>
                  {!b && books.data && <Link href="/app/ebooks" className="mt-1 block text-sm font-medium text-signal hover:underline">Create this book first</Link>}</li>;
              })}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button className="btn btn-primary" disabled={!!busy || !chosen.length || missing.length === new Set(chosen.map((x) => x.exam)).size || !books.data} onClick={addAll}>{busy ?? `Add ${chosen.filter((x) => bookFor(x.exam)).length} to books`}</button>
              {noAnswer.length > 0 && <button className="btn btn-quiet" onClick={() => copy(answerPrompt(noAnswer.slice(0, 25)), `Copied ${Math.min(25, noAnswer.length)} questions. Paste them into Claude, then paste the reply above.`)}>Copy {Math.min(25, noAnswer.length)} that need answers</button>}
              <span className="text-sm text-ink-muted">{ready.length} ready, {items.length - ready.length} need work</span>
            </div>
          </section>

          <div role="group" aria-label="Filter" className="flex flex-wrap gap-2">{([["all", `All ${items.length}`], ["todo", `Need work ${items.length - ready.length}`], ["ready", `Ready ${ready.length}`]] as const).map(([k, l]) => <button key={k} aria-pressed={show === k} onClick={() => { setShow(k); setLimit(50); }} className={`btn ${show === k ? "btn-primary" : "btn-quiet"}`}>{l}</button>)}</div>
          <ul className="grid gap-3">{shown.slice(0, limit).map((x) => <Row key={x.id} x={x} issues={issuesOf(x)} open={open === x.id} onOpen={() => setOpen(open === x.id ? null : x.id)} patch={(p) => patch(x.id, p)} remove={() => setItems(items.filter((y) => y.id !== x.id))} book={bookFor(x.exam)} />)}</ul>
          {shown.length > limit && <button className="btn btn-quiet justify-self-center" onClick={() => setLimit(limit + 50)}>Show 50 more of {shown.length}</button>}
        </>
      )}
    </div>
  );
}

function Row({ x, issues, open, onOpen, patch, remove, book }: { x: Item; issues: string[]; open: boolean; onOpen: () => void; patch: (p: Partial<Item>) => void; remove: () => void; book?: Rec }) {
  const setPrompt = (prompt: string) => patch({ prompt, copied: parseQuestions(`1. ${prompt}\nA. a\nB. b`)[0]?.copied ?? null });
  return (
    <li className="glass-card">
      <div className="flex items-start gap-3 p-4">
        <input type="checkbox" aria-label={`Include question ${x.n}`} checked={x.pick && !issues.length} disabled={!!issues.length} onChange={() => patch({ pick: !x.pick })} className="mt-1.5 h-4 w-4 accent-[var(--color-signal)]" />
        <button className="min-w-0 flex-1 text-left" aria-expanded={open} onClick={onOpen}>
          <span className={`block font-medium ${open ? "" : "line-clamp-2"}`}>{x.n}. {x.prompt || "No question text"}</span>
          <span className="mt-1 block text-sm text-ink-muted">{examName(x.exam).examCode} · {x.domain} · {x.level} · {x.service}{x.sure ? "" : " · check this"}</span>
          {issues.length > 0 && <span className="mt-1 block text-sm text-m-amber">{issues.join(" ")}</span>}
        </button>
      </div>
      {open && (
        <div className="grid gap-4 border-t border-line p-4">
          <p className="text-sm text-ink-muted">Sorted by: {x.why}.{book ? ` Goes to ${book.title}.` : ""}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-sm">Book<select className="field" value={x.exam} onChange={(e) => { const exam = e.target.value as Exam; patch({ exam, domain: examName(exam).domains[0]![0], sure: true }); }}>{CERT_OUTLINES.map((o) => <option key={o.key} value={o.key}>{o.examCode}</option>)}</select></label>
            <label className="grid gap-1 text-sm">Exam domain<select className="field" value={x.domain} onChange={(e) => patch({ domain: e.target.value, sure: true })}>{examName(x.exam).domains.map(([d]) => <option key={d}>{d}</option>)}</select></label>
            <label className="grid gap-1 text-sm">Level<select className="field" value={x.level} onChange={(e) => patch({ level: e.target.value as Item["level"] })}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>
          </div>
          <label className="grid gap-1 text-sm">Question<textarea className="field min-h-24" value={x.prompt} onChange={(e) => setPrompt(e.target.value)} /></label>
          <fieldset className="grid gap-2"><legend className="mb-1 text-sm">Options. Tick every correct one.</legend>
            {x.options.map((o, i) => (
              <div key={i} className="flex items-center gap-3"><input type="checkbox" aria-label={`Option ${"ABCDEFGH"[i]} is correct`} checked={o.correct} onChange={() => patch({ options: x.options.map((p, k) => (k === i ? { ...p, correct: !p.correct } : p)) })} className="h-4 w-4 accent-[var(--color-signal)]" />
                <input aria-label={`Option ${"ABCDEFGH"[i]}`} className="field" value={o.text} onChange={(e) => patch({ options: x.options.map((p, k) => (k === i ? { ...p, text: e.target.value } : p)) })} /></div>
            ))}
          </fieldset>
          <label className="grid gap-1 text-sm">Explanation<textarea className="field min-h-24" value={x.explanation} onChange={(e) => patch({ explanation: e.target.value })} placeholder="Why the answer is right, and why the others are wrong" /></label>
          <button className="btn btn-quiet justify-self-start text-danger-ink" onClick={remove}>Remove question</button>
        </div>
      )}
    </li>
  );
}
