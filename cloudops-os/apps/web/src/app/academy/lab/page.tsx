import Link from "next/link";
import { LEVEL_LABEL, type Level } from "@cloudops/core";
import { getScenarios } from "@/lib/academy-public";
import { LabScores } from "./LabScores";

export const revalidate = 300;
export const metadata = { title: "CloudOps Scenario Lab", description: "Realistic production incidents to troubleshoot: logs, metrics, alerts and full root cause analysis." };

export default async function LabIndex() {
  const scenarios = await getScenarios();
  return (
    <section className="bp-wrap py-10">
      <p className="bp-prompt" aria-hidden>~/academy/lab $ tail -f incidents.log</p>
      <h1 className="ac-h1 mt-3">CloudOps Scenario Lab</h1>
      <p className="mt-3 max-w-[64ch] text-lg text-ink-muted">Each incident gives you the business impact, architecture, symptoms, logs and metrics. Decide what is really wrong, submit, then read the full analysis: root cause, mitigation, permanent fix and how to prevent it.</p>
      {!scenarios.length && <p className="bp-empty mt-8">The first incidents are being reviewed. Check back soon.</p>}
      <ul className="mt-8 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))]">
        {scenarios.map((s) => (
          <li key={s.id}>
            <Link href={`/academy/lab/${s.slug}`} className="ac-panel flex h-full flex-col p-5 hover:border-[var(--bp-accent)]">
              <span className="flex flex-wrap gap-2"><span className="ac-pill">{LEVEL_LABEL[s.level as Level]}</span>{(s.services ?? []).slice(0, 3).map((x) => <span key={x} className="ac-pill">{x}</span>)}</span>
              <span className="mt-3 text-lg font-semibold">{s.title}</span>
              {s.summary && <span className="mt-1 text-sm text-ink-muted">{s.summary}</span>}
              <LabScores slug={s.slug} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
