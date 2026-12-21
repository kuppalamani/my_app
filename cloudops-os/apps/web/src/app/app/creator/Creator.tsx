"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ROADMAP_STEPS } from "@cloudops/core";
import { api } from "@/lib/api";
import { Channel, NewChannel } from "./Channel";
import { Characters } from "./Characters";
import { Production } from "./Production";
import { Prompts } from "./Prompts";

const TABS = [["channel", "Channel"], ["characters", "Characters"], ["production", "Production"], ["prompts", "Prompts"]] as const;

export function Creator() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = TABS.find(([k]) => k === params.get("tab"))?.[0] ?? "production";
  const channels = useQuery({ queryKey: ["creator-channels"], queryFn: () => api.listAll("creator-channels") });
  const [chosen, setChosen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const list = channels.data ?? [];
  const ch = list.find((c) => c.id === chosen) ?? list[0];
  const go = (k: string) => router.push(k === "production" ? "/app/creator" : `/app/creator?tab=${k}`);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">{ch ? `${ch.name} · ${ch.platform === "youtube" ? "YouTube" : "Instagram"} · roadmap ${(ch.roadmapDone ?? []).length} of ${ROADMAP_STEPS.length}` : channels.isLoading ? "Loading…" : "Kids channel production"}</p>
          <h1 className="text-4xl font-semibold">Creator studio</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {list.length > 1 && <><label className="sr-only" htmlFor="cr-ch">Channel</label><select id="cr-ch" className="field w-auto" value={ch?.id} onChange={(e) => setChosen(e.target.value)}>{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></>}
          <button className="btn btn-quiet" onClick={() => setAdding(true)}>New channel</button>
        </div>
      </div>
      <div role="tablist" aria-label="Creator studio" className="mt-5 inline-flex flex-wrap rounded-xl border border-[#1f1f1f] p-1">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => go(k)} className={`rounded-lg px-4 py-2 text-sm ${tab === k ? "bg-[#1a1a1a] font-semibold text-ink" : "text-ink-muted"}`}>{l}</button>)}
      </div>
      <div className="mt-5" role="tabpanel">
        {tab === "prompts" ? <Prompts />
          : channels.isLoading ? <div className="skeleton h-60" />
          : !ch ? <div className="glass-card p-8 text-center"><p className="text-ink-muted">No channel yet. Add your kids channel to start the setup roadmap.</p><button className="btn btn-primary mt-4" onClick={() => setAdding(true)}>New channel</button></div>
          : tab === "channel" ? <Channel channel={ch} /> : tab === "characters" ? <Characters channelId={ch.id} /> : <Production key={ch.id} channelId={ch.id} />}
      </div>
      <p className="mt-6 text-xs text-ink-faint">Use original characters, or ones you have a licence or written permission for. Famous characters belong to their studios.</p>
      <NewChannel open={adding} onClose={() => setAdding(false)} onCreated={setChosen} />
    </div>
  );
}
