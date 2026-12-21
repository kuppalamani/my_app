"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { dayInTz, INTERVIEW_CATEGORY_LABEL as CAT } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";
import { QuestionDialog, blankQuestion, toDraft } from "./Bank";
import { RESULT_CLASS, RESULT_LABEL, TYPE_LABEL, errText, fmtDate, useInterviews, useQuestions } from "./shared";

type Draft = { company: string; role: string; date: string; round: string; type: string; interviewer: string; topics: string; difficulty: number; confidence: number; result: string; feedback: string; lessonsLearned: string; followUps: string };
const blank = (): Draft => ({ company: "", role: "", date: dayInTz(new Date()), round: "", type: "technical", interviewer: "", topics: "", difficulty: 3, confidence: 3, result: "pending", feedback: "", lessonsLearned: "", followUps: "" });
const toDraft2 = (r: Rec): Draft => ({ ...blank(), ...Object.fromEntries(Object.entries(r).filter(([k, v]) => k in blank() && v != null)), topics: (r.topics ?? []).join(", ") } as Draft);

function InterviewDialog({ draft, rec, onClose }: { draft: Draft | null; rec: Rec | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<Draft>(draft ?? blank());
  const [seed, setSeed] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  if (draft !== seed) { setSeed(draft); if (draft) setF(draft); setErr(null); setConfirmDel(false); }
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: ["difficulty", "confidence"].includes(k) ? Number(e.target.value) : e.target.value }));
  const refresh = () => qc.invalidateQueries({ queryKey: ["interviews"] });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.company.trim() || !f.role.trim()) return setErr("Add the company and the role.");
    if (!f.round.trim()) return setErr("Name the round, for example Technical 1.");
    setBusy(true); setErr(null);
    const data: Record<string, unknown> = { company: f.company.trim(), role: f.role.trim(), date: f.date, round: f.round.trim(), type: f.type, difficulty: f.difficulty, confidence: f.confidence, result: f.result,
      topics: [...new Set(f.topics.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 30) };
    for (const k of ["interviewer", "feedback", "lessonsLearned", "followUps"] as const) if (f[k].trim()) data[k] = f[k].trim();
    try {
      if (rec) await api.update("interviews", rec, data); else await api.create("interviews", data);
      await refresh();
      toast({ kind: "ok", text: rec ? "Interview updated." : "Interview saved. It stays private." });
      onClose();
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!rec) return;
    try { await api.remove("interviews", rec.id); await refresh(); toast({ kind: "info", text: "Interview deleted. Its questions stay in your bank." }); onClose(); }
    catch (x) { setErr(errText(x)); }
  };
  const L = ({ id, children }: { id: string; children: React.ReactNode }) => <label htmlFor={id} className="mb-1 block text-sm text-ink-muted">{children}</label>;

  return (
    <Dialog open={!!draft} onClose={onClose} title={rec ? "Edit interview" : "Log an interview"}>
      <form onSubmit={save} noValidate className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><L id="ir-co">Company</L><input id="ir-co" className="field" value={f.company} onChange={set("company")} /></div>
          <div><L id="ir-ro">Role</L><input id="ir-ro" className="field" value={f.role} onChange={set("role")} /></div>
          <div><L id="ir-rd">Round</L><input id="ir-rd" className="field" placeholder="Technical 1" value={f.round} onChange={set("round")} /></div>
          <div><L id="ir-dt">Date</L><input id="ir-dt" type="date" className="field" value={f.date} onChange={set("date")} /></div>
          <div><L id="ir-ty">Type</L><select id="ir-ty" className="field" value={f.type} onChange={set("type")}>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><L id="ir-rs">Result</L><select id="ir-rs" className="field" value={f.result} onChange={set("result")}>{Object.entries(RESULT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><L id="ir-df">How hard was it?</L><select id="ir-df" className="field" value={f.difficulty} onChange={set("difficulty")}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} of 5</option>)}</select></div>
          <div><L id="ir-cf">How confident did you feel?</L><select id="ir-cf" className="field" value={f.confidence} onChange={set("confidence")}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} of 5</option>)}</select></div>
        </div>
        <div><L id="ir-tp">Topics covered</L><input id="ir-tp" className="field" placeholder="Comma separated: VPC, IAM, Kubernetes" value={f.topics} onChange={set("topics")} /></div>
        <div><L id="ir-iv">Interviewer (optional)</L><input id="ir-iv" className="field" value={f.interviewer} onChange={set("interviewer")} /></div>
        <div><L id="ir-fb">Feedback you got</L><textarea id="ir-fb" rows={2} className="field" value={f.feedback} onChange={set("feedback")} /></div>
        <div><L id="ir-ll">Lessons learned</L><textarea id="ir-ll" rows={2} className="field" value={f.lessonsLearned} onChange={set("lessonsLearned")} /></div>
        <div><L id="ir-fu">Follow-ups</L><textarea id="ir-fu" rows={2} className="field" placeholder="Thank-you note, topics to read, next round date" value={f.followUps} onChange={set("followUps")} /></div>
        {err && <p role="alert" className="text-sm text-[#ff9aa0]">{err}</p>}
        <div className="flex flex-wrap justify-between gap-2">
          {rec ? (confirmDel ? <span className="flex items-center gap-2 text-sm">Delete this interview? <button type="button" className="btn btn-danger" onClick={remove}>Delete</button><button type="button" className="btn btn-quiet" onClick={() => setConfirmDel(false)}>Keep</button></span>
            : <button type="button" className="btn btn-danger" onClick={() => setConfirmDel(true)}>Delete</button>) : <span />}
          <div className="flex gap-2"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
        </div>
      </form>
    </Dialog>
  );
}

export function Records() {
  const iv = useInterviews();
  const qs = useQuestions();
  const [editing, setEditing] = useState<{ d: Draft; rec: Rec | null } | null>(null);
  const [asking, setAsking] = useState<{ d: ReturnType<typeof blankQuestion>; rec: Rec | null } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const list = [...(iv.data ?? [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const count = (r: string) => list.filter((x) => x.result === r).length;
  const companies = new Set(list.map((x) => String(x.company).toLowerCase())).size;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <dl className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4">{[["Interviews", list.length, `${companies} compan${companies === 1 ? "y" : "ies"}`], ["Waiting", count("pending"), "results pending"], ["Passed", count("passed") + count("offer"), count("offer") ? `${count("offer")} offer${count("offer") > 1 ? "s" : ""}` : "rounds cleared"], ["Not selected", count("rejected"), "lessons logged"]].map(([k, v, s]) => (
          <div key={String(k)} className="glass-card p-3"><dt className="text-xs text-ink-muted">{k}</dt><dd className="font-display text-2xl font-semibold">{v}</dd><p className="text-xs text-ink-faint">{s}</p></div>
        ))}</dl>
        <button className="btn btn-primary" onClick={() => setEditing({ d: blank(), rec: null })}>Log an interview</button>
      </div>
      {iv.isLoading && <div className="skeleton mt-4 h-48" />}
      {iv.isError && <p role="alert" className="glass-card mt-4 p-4 text-[#ff9aa0]">Interviews could not load: {errText(iv.error)}</p>}
      {iv.data && !list.length && <p className="glass-card mt-4 p-8 text-center text-ink-muted">No interviews logged yet. After each round, write down what was asked while you remember it.</p>}
      <ul className="mt-4 grid gap-3">{list.map((x) => {
        const asked = (qs.data ?? []).filter((q) => q.experienceId === x.id);
        const isOpen = open === x.id;
        return (
          <li key={x.id} className="glass-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <button className="min-w-0 text-left" onClick={() => setOpen(isOpen ? null : x.id)} aria-expanded={isOpen}>
                <span className="block font-display text-lg font-semibold">{x.company} · {x.role}</span>
                <span className="text-sm text-ink-muted">{x.round}{String(TYPE_LABEL[x.type] ?? x.type).toLowerCase() !== String(x.round).toLowerCase() ? ` · ${TYPE_LABEL[x.type] ?? x.type}` : ""} · {fmtDate(x.date)}{asked.length ? ` · ${asked.length} question${asked.length > 1 ? "s" : ""} logged` : ""}</span>
              </button>
              <span className={`text-sm font-medium ${RESULT_CLASS[x.result] ?? ""}`}>{RESULT_LABEL[x.result] ?? x.result}</span>
            </div>
            {x.topics?.length > 0 && <p className="mt-2 flex flex-wrap gap-1.5">{x.topics.map((t: string) => <span key={t} className="rounded-md bg-[#1a1a1a] px-2 py-0.5 text-xs text-ink-muted">{t}</span>)}</p>}
            {isOpen && (
              <div className="mt-4 grid gap-4 border-t border-[#1f1f1f] pt-4 text-sm">
                <p className="text-ink-muted">Difficulty {x.difficulty}/5 · confidence {x.confidence}/5{x.interviewer ? ` · with ${x.interviewer}` : ""}</p>
                {[["Feedback", x.feedback], ["Lessons learned", x.lessonsLearned], ["Follow-ups", x.followUps]].filter(([, v]) => v).map(([k, v]) => <div key={k}><p className="text-xs text-ink-faint">{k}</p><p className="whitespace-pre-wrap">{v}</p></div>)}
                <div>
                  <p className="text-xs text-ink-faint">Questions asked</p>
                  {asked.length ? <ul className="mt-1 grid gap-1">{asked.map((q) => <li key={q.id}><button className="text-left hover:text-signal" onClick={() => setAsking({ d: toDraft(q), rec: q })}>{q.question} <span className="text-ink-faint">· {CAT[q.category] ?? q.category}</span></button></li>)}</ul> : <p className="mt-1 text-ink-muted">None logged yet.</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className="btn btn-quiet" onClick={() => setAsking({ d: blankQuestion(x.id), rec: null })}>Add a question asked</button>
                  <button className="btn btn-quiet" onClick={() => setEditing({ d: toDraft2(x), rec: x })}>Edit</button>
                </div>
              </div>
            )}
          </li>
        );
      })}</ul>
      <p className="mt-4 text-xs text-ink-faint">Interview records are private: company, interviewer, result and feedback never appear on your portfolio.</p>
      <InterviewDialog draft={editing?.d ?? null} rec={editing?.rec ?? null} onClose={() => setEditing(null)} />
      <QuestionDialog draft={asking?.d ?? null} rec={asking?.rec ?? null} onClose={() => setAsking(null)} />
    </div>
  );
}
