"use client";

import { useState } from "react";
import { Prose } from "@/components/academy/Prose";
import { update } from "@/lib/academy-local";

type Result = { score: number; max: number; picked: number[]; solution: Record<string, any> };
const SOLUTION: Array<[string, string]> = [["rca", "Root cause analysis"], ["mitigation", "Immediate mitigation"], ["resolution", "Permanent resolution"], ["verification", "Verification"], ["prevention", "Prevention"], ["securityCost", "Security and cost"]];

/** The learner commits to an answer first; only then does the server send the analysis. */
export function LabAttempt({ slug, causes }: { slug: string; causes: Array<{ i: number; cause: string }> }) {
  const [picked, setPicked] = useState<number[]>([]);
  const [notes, setNotes] = useState("");
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!picked.length) return setErr("Pick at least one cause first.");
    setBusy(true); setErr(null);
    try {
      const r = await fetch(`/api/academy/lab/${slug}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ picked }), credentials: "omit" });
      const body = await r.json();
      if (!r.ok) throw new Error(body?.error?.message ?? "Could not check your answer.");
      setRes(body);
      update((s) => ({ ...s, labs: { ...s.labs, [slug]: { at: new Date().toISOString(), score: Math.max(body.score, s.labs[slug]?.score ?? 0), max: body.max } } }));
      setTimeout(() => document.getElementById("analysis")?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (x) { setErr(x instanceof Error ? x.message : "Could not check your answer."); } finally { setBusy(false); }
  };
  const rc: Array<{ cause: string; correct: boolean; why: string }> = res?.solution.rootCauses ?? [];
  return (
    <section className="mt-8" aria-labelledby="your-answer">
      <form onSubmit={submit} className="ac-panel grid gap-4 p-5">
        <h2 id="your-answer" className="bp-h2">Your diagnosis</h2>
        <fieldset className="grid gap-2" disabled={!!res}>
          <legend className="mb-2 text-sm text-ink-muted">Which is the real root cause? Pick every one you think applies.</legend>
          {causes.map(({ i, cause: c }) => {
            const state = res ? (rc[i]?.correct ? "ac-right" : picked.includes(i) ? "ac-wrong" : "") : "";
            return (
              <label key={i} className={`ac-choice ${state}`}>
                <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--bp-accent)]" checked={picked.includes(i)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, i] : p.filter((x) => x !== i)))} />
                <span><span className="block">{c}</span>{res && rc[i]?.why && <span className="mt-1 block text-sm text-ink-muted">{rc[i]!.correct ? "Root cause. " : "Not the cause. "}{rc[i]!.why}</span>}</span>
              </label>
            );
          })}
        </fieldset>
        <div>
          <label htmlFor="lab-notes" className="mb-1 block text-sm text-ink-muted">Your reasoning and next commands (only for you, not sent anywhere)</label>
          <textarea id="lab-notes" rows={3} className="field" value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!!res} />
        </div>
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        {!res ? <button className="ac-btn justify-self-start" disabled={busy}>{busy ? "Checking…" : "Submit and reveal the analysis"}</button>
          : <div className="flex flex-wrap items-center gap-3"><p className="text-lg font-semibold">Score: {res.score} of {res.max}</p><button type="button" className="ac-btn-quiet" onClick={() => { setRes(null); setPicked([]); }}>Try again</button></div>}
      </form>
      {res && (
        <div id="analysis" className="mt-8 grid gap-6">
          {res.solution.commands && <section><h2 className="bp-h2">Troubleshooting commands</h2><div className="ac-pre mt-3"><pre>{res.solution.commands}</pre></div></section>}
          {SOLUTION.map(([k, l]) => res.solution[k] ? <section key={k} className="ac-panel p-5"><h2 className="bp-h2">{l}</h2><Prose text={res.solution[k]} className="mt-2" /></section> : null)}
        </div>
      )}
    </section>
  );
}
