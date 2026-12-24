import Link from "next/link";
import { ACADEMY_DOMAINS, DOMAIN_LABEL, LEVEL_LABEL, type DomainKey, type Level } from "@cloudops/core";
import { getLessons, getQuestions, getScenarios } from "@/lib/academy-public";

export const revalidate = 300;
export const metadata = { title: { absolute: "Cloud Academy · AWS, DevOps and SRE" } };

export default async function AcademyHome() {
  const [lessons, scenarios, questions] = await Promise.all([getLessons(), getScenarios(), getQuestions()]);
  const domains = ACADEMY_DOMAINS.filter((d) => lessons.some((l) => l.domain === d));
  return (
    <>
      <section className="bp-wrap grid gap-8 py-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <p className="bp-prompt" aria-hidden>~/academy $ ls</p>
          <h1 className="ac-h1 mt-3">Learn cloud operations the way production teaches it.</h1>
          <p className="mt-4 max-w-[56ch] text-lg text-ink-muted">Service lessons, real-world incident scenarios and quizzes for AWS, DevOps, SRE and platform engineering. Free, no sign-up.</p>
        </div>
        <ul className="grid grid-cols-3 gap-3">
          {[["lessons", lessons.length, "/academy"], ["incidents", scenarios.length, "/academy/lab"], ["questions", questions.length, "/academy/quiz"]].map(([l, n, href]) => (
            <li key={l as string}><Link href={href as string} className="ac-panel block p-4 hover:border-[var(--bp-accent)]"><span className="block text-3xl font-bold tabular-nums">{n}</span><span className="text-sm text-ink-muted">{l}</span></Link></li>
          ))}
        </ul>
      </section>

      <section className="bp-wrap grid gap-4 pb-10 md:grid-cols-2">
        <Link href="/academy/lab" className="ac-panel block p-5 hover:border-[var(--bp-accent)]">
          <h2 className="bp-h2">CloudOps Scenario Lab</h2>
          <p className="mt-2 text-sm text-ink-muted">A production incident with logs, metrics and alerts. Work out the root cause, submit your answer, then compare with the full analysis.</p>
          <span className="mt-3 inline-block text-sm font-semibold" style={{ color: "var(--bp-accent)" }}>Start an incident →</span>
        </Link>
        <Link href="/academy/quiz?mode=daily" className="ac-panel block p-5 hover:border-[var(--bp-accent)]">
          <h2 className="bp-h2">Daily challenge</h2>
          <p className="mt-2 text-sm text-ink-muted">Five questions, the same for everyone today. Practice mode, timed exams and certification filters are on the quiz page.</p>
          <span className="mt-3 inline-block text-sm font-semibold" style={{ color: "var(--bp-accent)" }}>Take today&apos;s five →</span>
        </Link>
      </section>

      <section className="bp-wrap pb-12" aria-labelledby="lessons">
        <h2 id="lessons" className="bp-h2">Lessons</h2>
        {!lessons.length && <p className="bp-empty mt-4">The first lessons are being reviewed. The Scenario Lab and quizzes are open.</p>}
        {domains.map((d) => (
          <div key={d} className="mt-6">
            <h3 className="text-sm font-semibold text-ink-muted">{DOMAIN_LABEL[d as DomainKey]}</h3>
            <ul className="mt-3 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr))]">
              {lessons.filter((l) => l.domain === d).map((l) => (
                <li key={l.id}>
                  <Link href={`/academy/${l.slug}`} className="ac-panel flex h-full flex-col p-4 hover:border-[var(--bp-accent)]">
                    <span className="flex flex-wrap gap-2"><span className="ac-pill">{l.service}</span><span className="ac-pill">{LEVEL_LABEL[l.level as Level] ?? l.level}</span></span>
                    <span className="mt-3 text-lg font-semibold">{l.title}</span>
                    {l.summary && <span className="mt-1 text-sm text-ink-muted">{l.summary}</span>}
                    <span className="mt-auto pt-3 text-xs text-ink-faint">{l.sections?.length ?? 0} sections</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </>
  );
}
