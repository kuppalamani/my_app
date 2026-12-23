"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { characterRightsIssue, famousCharacterMatch } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";
import { errText } from "./Channel";

export const RIGHTS: Record<string, [string, string]> = {
  original: ["Original", "You created it. Best choice."],
  public_domain: ["Public domain", "Out of copyright, using the original version only (not a studio's later redesign)."],
  licensed: ["Licensed", "You hold a licence from the owner."],
  permission_received: ["Permission received", "The owner gave written permission."],
  rights_not_confirmed: ["Rights not confirmed", "Saved as a draft; videos using it can't be approved."],
};
type Draft = { name: string; personality: string; appearance: string; bible: string; rights: string; rightsConfirmed: boolean; rightsEvidence: string };
const blank = (): Draft => ({ name: "", personality: "", appearance: "", bible: "", rights: "original", rightsConfirmed: false, rightsEvidence: "" });
export const useCharacters = (channelId: string) => useQuery({ queryKey: ["characters", channelId], queryFn: () => api.listAll("characters", { parentId: channelId }) });

function CharacterDialog({ draft, rec, channelId, onClose }: { draft: Draft | null; rec: Rec | null; channelId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<Draft>(draft ?? blank());
  const [seed, setSeed] = useState(draft);
  const [err, setErr] = useState<string | null>(null);
  if (draft !== seed) { setSeed(draft); if (draft) setF(draft); setErr(null); }
  const famous = f.name ? famousCharacterMatch(f.name) : null;
  const needsProof = ["licensed", "permission_received"].includes(f.rights);
  const issue = characterRightsIssue(f);
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return setErr("Name the character.");
    if (issue && f.rights !== "rights_not_confirmed") return setErr(issue);
    const data: Record<string, unknown> = { channelId, name: f.name.trim(), rights: f.rights, rightsConfirmed: needsProof ? f.rightsConfirmed : false };
    for (const k of ["personality", "appearance", "bible", "rightsEvidence"] as const) if (f[k].trim()) data[k] = f[k].trim();
    try {
      if (rec) await api.update("characters", rec, data); else await api.create("characters", data);
      await qc.invalidateQueries({ queryKey: ["characters", channelId] });
      toast({ kind: "ok", text: rec ? "Character updated." : "Character added to the bible." }); onClose();
    } catch (x) { setErr(errText(x)); }
  };
  return (
    <Dialog open={!!draft} onClose={onClose} title={rec ? `Edit ${rec.name}` : "New character"} wide>
      <form onSubmit={save} noValidate className="grid gap-3">
        <div><label htmlFor="cc-n" className="mb-1 block text-sm text-ink-muted">Name</label><input id="cc-n" className="field" value={f.name} onChange={set("name")} /></div>
        {famous && (
          <div role="alert" className="rounded-xl border border-danger-line bg-danger-bg p-3 text-sm">
            <p className="font-semibold text-signal">This looks like a well-known character.</p>
            <p className="mt-1 text-ink-muted">Famous characters belong to their studios. Use an original character, or choose Licensed or Permission received below and record the proof you hold. Changing the colours or name of someone else&apos;s character doesn&apos;t make it yours.</p>
          </div>
        )}
        <fieldset>
          <legend className="mb-2 text-sm text-ink-muted">Content rights</legend>
          <div className="grid gap-2 sm:grid-cols-2">{Object.entries(RIGHTS).map(([k, [l, d]]) => (
            <label key={k} className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${f.rights === k ? "border-ink bg-sunken" : "border-line-strong"}`}>
              <input type="radio" name="rights" className="mt-1 accent-signal" checked={f.rights === k} onChange={() => setF((x) => ({ ...x, rights: k }))} />
              <span><span className="block text-sm font-medium">{l}</span><span className="text-xs text-ink-muted">{d}</span></span>
            </label>
          ))}</div>
        </fieldset>
        {needsProof && (
          <div className="grid gap-2 rounded-xl border border-line-strong p-3">
            <div><label htmlFor="cc-e" className="mb-1 block text-sm text-ink-muted">Where the licence or permission is recorded</label><input id="cc-e" className="field" placeholder="Agreement dated 4 Mar 2026, PDF in Drive › Licences" value={f.rightsEvidence} onChange={set("rightsEvidence")} /></div>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-signal" checked={f.rightsConfirmed} onChange={(e) => setF((x) => ({ ...x, rightsConfirmed: e.target.checked }))} />I confirm I hold this licence or permission for use in my videos.</label>
          </div>
        )}
        <div><label htmlFor="cc-p" className="mb-1 block text-sm text-ink-muted">Personality</label><textarea id="cc-p" rows={2} className="field" value={f.personality} onChange={set("personality")} /></div>
        <div><label htmlFor="cc-a" className="mb-1 block text-sm text-ink-muted">Appearance</label><textarea id="cc-a" rows={2} className="field" value={f.appearance} onChange={set("appearance")} /></div>
        <div><label htmlFor="cc-b" className="mb-1 block text-sm text-ink-muted">Character bible</label><textarea id="cc-b" rows={4} className="field" placeholder="Backstory, catchphrase, words they always or never use, friends" value={f.bible} onChange={set("bible")} /></div>
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary">Save character</button></div>
      </form>
    </Dialog>
  );
}

export function Characters({ channelId }: { channelId: string }) {
  const q = useCharacters(channelId);
  const [editing, setEditing] = useState<{ d: Draft; rec: Rec | null } | null>(null);
  const list = q.data ?? [];
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[65ch] text-ink-muted">Your character bible. Original characters are safest; a character marked “Rights not confirmed” can be planned but blocks its videos from approval.</p>
        <button className="btn btn-primary" onClick={() => setEditing({ d: blank(), rec: null })}>New character</button>
      </div>
      {q.isLoading && <div className="skeleton mt-4 h-40" />}
      {q.data && !list.length && <p className="glass-card mt-4 p-8 text-center text-ink-muted">No characters yet. Start with one original character and their bible.</p>}
      <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{list.map((c) => {
        const issue = characterRightsIssue(c as never);
        return (
          <li key={c.id}><button className="glass-card h-full w-full p-5 text-left transition-colors hover:border-line-hover" onClick={() => setEditing({ rec: c, d: { ...blank(), ...Object.fromEntries(Object.entries(c).filter(([k, v]) => k in blank() && v != null)) } as Draft })}>
            <span className="flex items-start justify-between gap-2"><span className="font-display text-lg font-semibold">{c.name}</span>
              <span className={`shrink-0 text-xs ${issue ? "text-danger-ink" : "text-ok"}`}>{RIGHTS[c.rights]?.[0] ?? c.rights}</span></span>
            {c.personality && <span className="mt-1 line-clamp-2 block text-sm text-ink-muted">{c.personality}</span>}
            {issue && <span className="mt-2 block text-xs text-danger-ink">{issue}</span>}
          </button></li>
        );
      })}</ul>
      <CharacterDialog draft={editing?.d ?? null} rec={editing?.rec ?? null} channelId={channelId} onClose={() => setEditing(null)} />
    </div>
  );
}
