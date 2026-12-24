import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { LEVEL_LABEL, type Level } from "@cloudops/core";
import { getScenarioProblem } from "@/lib/academy-public";
import { Prose } from "@/components/academy/Prose";
import { MetricChart } from "@/components/academy/MetricChart";
import { LabAttempt } from "./LabAttempt";

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = await getScenarioProblem((await params).slug);
  return s ? { title: s.title, description: s.summary } : { title: "Scenario not found" };
}

export default async function LabPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await getScenarioProblem(slug);
  if (!s) notFound();
  return (
    <article className="bp-wrap py-8">
      <p className="text-sm text-ink-muted"><Link href="/academy/lab" className="underline">Scenario Lab</Link> / incident</p>
      <h1 className="ac-h1 mt-2">{s.title}</h1>
      <div className="mt-3 flex flex-wrap gap-2"><span className="ac-pill">{LEVEL_LABEL[s.level as Level]}</span>{(s.services ?? []).map((x) => <span key={x} className="ac-pill">{x}</span>)}</div>
      {s.alert && <div className="ac-panel mt-6 border-[var(--color-critical)] p-4"><p className="text-xs font-semibold" style={{ color: "var(--color-critical)" }}>ALERT</p><p className="mt-1 font-mono text-sm">{s.alert}</p></div>}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {s.businessImpact && <section className="ac-panel p-5"><h2 className="bp-h2">Business impact</h2><Prose text={s.businessImpact} className="mt-2" /></section>}
        {s.architecture && <section className="ac-panel p-5"><h2 className="bp-h2">Architecture</h2><Prose text={s.architecture} className="mt-2" /></section>}
      </div>
      {!!s.symptoms?.length && <section className="mt-6"><h2 className="bp-h2">Symptoms</h2><ul className="ac-ul mt-3">{s.symptoms.map((x) => <li key={x}>{x}</li>)}</ul></section>}
      {!!s.metrics?.length && <section className="mt-6"><h2 className="bp-h2">Metrics</h2><div className="mt-3 grid gap-4 lg:grid-cols-2">{s.metrics.map((m) => <MetricChart key={m.name} {...m} />)}</div></section>}
      {s.logs && <section className="mt-6"><h2 className="bp-h2">Logs</h2><div className="ac-pre mt-3"><pre>{s.logs}</pre></div></section>}
      {!!s.questions?.length && <section className="mt-6"><h2 className="bp-h2">Think about</h2><ol className="ac-ol mt-3">{s.questions.map((q) => <li key={q}>{q}</li>)}</ol></section>}
      <LabAttempt slug={slug} causes={s.causes} />
      <p className="mt-8 text-xs text-ink-faint">All names, addresses, IDs and log lines in this scenario are made up for practice.</p>
    </article>
  );
}
