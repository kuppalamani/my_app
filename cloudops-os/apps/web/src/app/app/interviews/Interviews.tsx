"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { dayInTz, isDue, masteryOf } from "@cloudops/core";
import { Practice } from "./Practice";
import { Bank } from "./Bank";
import { Records } from "./Records";
import { useInterviews, useQuestions } from "./shared";

const TABS = [["practice", "Practice"], ["questions", "Question bank"], ["interviews", "Interviews"]] as const;

export function Interviews() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([k]) => k === params.get("tab"))?.[0]) ?? "practice";
  const qs = useQuestions();
  const iv = useInterviews();
  const today = dayInTz(new Date());
  const all = (qs.data ?? []).filter((q) => !q.archived);
  const due = all.filter((q) => isDue(q, today)).length;
  const mastered = all.filter((q) => masteryOf(q) === "mastered").length;
  const waiting = (iv.data ?? []).filter((x) => x.result === "pending").length;

  return (
    <div>
      <p className="text-sm text-ink-muted">{qs.data ? `${due} due today · ${mastered} of ${all.length} mastered${waiting ? ` · ${waiting} result${waiting > 1 ? "s" : ""} pending` : ""}` : "Loading…"}</p>
      <h1 className="text-4xl font-semibold">Interview vault</h1>
      <div role="tablist" aria-label="Interview vault" className="mt-5 inline-flex rounded-xl border border-[#1f1f1f] p-1">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => router.push(k === "practice" ? "/app/interviews" : `/app/interviews?tab=${k}`)}
            className={`rounded-lg px-4 py-2 text-sm ${tab === k ? "bg-[#1a1a1a] font-semibold text-ink" : "text-ink-muted"}`}>
            {l}{k === "practice" && due > 0 && <span className="ml-2 rounded-full bg-[#d02c27] px-1.5 text-[11px] font-semibold text-white">{due}</span>}
          </button>
        ))}
      </div>
      <div className="mt-5" role="tabpanel">{tab === "practice" ? <Practice /> : tab === "questions" ? <Bank /> : <Records />}</div>
    </div>
  );
}
