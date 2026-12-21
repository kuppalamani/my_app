import Link from "next/link";
import type { Portfolio } from "@/lib/portfolio";
import { Hero } from "./Hero";
import { SiteNav } from "./SiteNav";
import { ContactForm } from "./ContactForm";

function fmtRange(start?: string, end?: string | null) {
  const f = (d: string) => new Date(d).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  return start ? `${f(start)} – ${end ? f(end) : "present"}` : "";
}

/** Shared by the public page and the owner's "Preview as recruiter" mode. */
const WORK_LABEL: Record<string, string> = {
  incident: "Incident", alert: "Alert", deployment: "Deployment", investigation: "Investigation", proactive_ticket: "Proactive fix",
  customer_issue: "Customer issue", infrastructure: "Infrastructure", change: "Change", escalation: "Escalation", automation: "Automation",
  daily: "Operations", monitoring: "Operations", collaboration: "Collaboration", learning: "Learning",
};

export function PortfolioView({ data, preview = false }: { data: Portfolio; preview?: boolean }) {
  const p = data.profile;
  if (!p) {
    return (
      <main id="main" className="mx-auto grid min-h-svh max-w-xl place-items-center px-6 text-center">
        <div className="glass-panel p-8">
          <h1 className="text-3xl font-semibold">Portfolio is being updated</h1>
          <p className="mt-3 text-ink-muted">{preview ? "Nothing is published yet. Publish your profile from Settings to see it here." : "Check back shortly."}</p>
        </div>
      </main>
    );
  }
  return (
    <>
      {!preview && <SiteNav name={p.fullName} />}
      <main id="main" className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
        {data.source === "demo" && (
          <p className="glass-card fixed bottom-4 left-4 z-[80] px-3 py-2 text-sm text-warn">Showing bundled demo content because the API is unreachable (development only).</p>
        )}
        <Hero name={p.fullName} headline={p.headline} skills={p.primarySkills ?? []} resumeHref={p.resumeKey ? `/media/${p.resumeKey}` : undefined}
          projects={data.projects.map((x) => ({ slug: x.slug, title: x.title, tagline: x.tagline }))} />

        <section id="about" aria-labelledby="about-h" className="grid gap-8 py-24 md:grid-cols-[1fr_2fr]">
          <h2 id="about-h" className="text-3xl font-semibold">About</h2>
          <p className="max-w-[62ch] text-lg text-ink-muted">{p.summary}</p>
        </section>

        {data.experience.length > 0 && (
          <section id="experience" aria-labelledby="exp-h" className="py-16">
            <h2 id="exp-h" className="text-3xl font-semibold">Experience</h2>
            <ol className="relative mt-10 border-l border-violet/40 pl-8">
              {data.experience.map((e) => (
                <li key={e.id} className="relative pb-12 last:pb-0">
                  <span aria-hidden className="absolute -left-[2.35rem] top-1.5 h-3 w-3 rounded-full bg-violet shadow-[0_0_0_4px_rgb(139_124_246/0.2)]" />
                  <p className="text-sm text-ink-faint">{fmtRange(e.startDate, e.endDate)}</p>
                  <h3 className="mt-1 text-xl font-semibold">{e.role} <span className="font-normal text-ink-muted">at {e.organization}</span></h3>
                  <ul className="mt-3 max-w-[70ch] list-disc space-y-1 pl-5 text-ink-muted marker:text-violet">
                    {(e.responsibilities ?? []).map((r: string) => <li key={r}>{r}</li>)}
                  </ul>
                  {e.technologies?.length > 0 && <p className="mt-3 text-sm text-ink-faint">Worked with {e.technologies.join(", ")}</p>}
                </li>
              ))}
            </ol>
          </section>
        )}

        {data.achievements.length > 0 && (
          <section aria-labelledby="ach-h" className="py-16">
            <h2 id="ach-h" className="text-3xl font-semibold">Selected outcomes</h2>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {data.achievements.map((a) => (
                <article key={a.id} className="glass-card p-5">
                  <p className="font-display text-xl font-semibold text-signal">{a.sanitizedValue ?? a.metricValue ?? a.metricLabel}</p>
                  <h3 className="mt-3 font-medium">{a.title}</h3>
                  <p className="mt-2 text-sm text-ink-muted">{a.description}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        {data.work.length > 0 && (
          <section aria-labelledby="work-h" className="py-16">
            <h2 id="work-h" className="text-3xl font-semibold">Recent work</h2>
            <ul className="mt-8 grid gap-3">
              {data.work.map((w) => (
                <li key={w.id} className="glass-card grid gap-2 p-5 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-6">
                  <p className="text-sm text-ink-muted">{new Date(`${w.date}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" })}<span className="block text-ink-faint">{WORK_LABEL[w.category] ?? "Operations"}</span></p>
                  <div className="min-w-0">
                    <h3 className="font-medium">{w.title}</h3>
                    {w.achievementValue && <p className="mt-1 text-signal">{w.achievementValue}</p>}
                    {w.technologies?.length > 0 && <p className="mt-2 text-sm text-ink-muted">{w.technologies.join(" · ")}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section id="projects" aria-labelledby="proj-h" className="py-16">
          <h2 id="proj-h" className="text-3xl font-semibold">Case studies</h2>
          <div className="mt-8 grid gap-6">
            {data.projects.map((x) => (
              <article key={x.id} className="glass-panel grid gap-4 p-6 md:grid-cols-[2fr_1fr] md:p-8">
                <div>
                  <h3 className="text-2xl font-semibold">{x.title}</h3>
                  <p className="mt-2 max-w-[60ch] text-ink-muted">{x.tagline}</p>
                  {x.caseStudy?.outcome && <p className="mt-4 max-w-[60ch]"><span className="text-ink-faint">Outcome. </span>{x.caseStudy.outcome}</p>}
                  <Link href={`/projects/${x.slug}`} className="btn btn-quiet mt-6">Read the {x.title} case study</Link>
                </div>
                <div className="text-sm text-ink-muted">
                  <p className="text-ink-faint">AWS services</p>
                  <p className="mt-1">{(x.awsServices ?? []).join(", ")}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="skills" aria-labelledby="skills-h" className="py-16">
          <h2 id="skills-h" className="text-3xl font-semibold">Skills</h2>
          <dl className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
            {(p.skillGroups ?? []).map((g: { category: string; skills: string[] }) => (
              <div key={g.category}>
                <dt className="font-display text-lg font-semibold text-violet">{g.category}</dt>
                <dd className="mt-2 text-ink-muted">{g.skills.join(", ")}</dd>
              </div>
            ))}
          </dl>
        </section>

        {data.learning.length > 0 && (
          <section aria-labelledby="learn-h" className="py-16">
            <h2 id="learn-h" className="text-3xl font-semibold">Currently learning</h2>
            <ul className="mt-6 flex flex-wrap gap-2">{data.learning.map((l) => <li key={l.id} className="glass-card px-3 py-1.5 text-sm">{l.name}</li>)}</ul>
          </section>
        )}

        <section id="contact" aria-labelledby="contact-h" className="grid gap-10 py-24 md:grid-cols-2">
          <div>
            <h2 id="contact-h" className="text-3xl font-semibold">Get in touch</h2>
            <p className="mt-3 max-w-[48ch] text-ink-muted">Hiring for Cloud Operations, DevOps or SRE? Send a note and I’ll reply by email.</p>
            <ul className="mt-6 space-y-2">
              {p.publicEmail && <li><a className="text-signal underline-offset-4 hover:underline" href={`mailto:${p.publicEmail}`}>{p.publicEmail}</a></li>}
              {p.linkedinUrl && <li><a className="text-signal underline-offset-4 hover:underline" href={p.linkedinUrl} rel="noopener">LinkedIn</a></li>}
              {p.githubUrl && <li><a className="text-signal underline-offset-4 hover:underline" href={p.githubUrl} rel="noopener">GitHub</a></li>}
            </ul>
          </div>
          <div className="glass-panel p-6">
            {preview ? <p className="text-ink-muted">The contact form is disabled in preview.</p>
              : <ContactForm apiOrigin={process.env.NEXT_PUBLIC_API_ORIGIN ?? ""} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined} />}
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 py-8 text-sm text-ink-faint">
          <p>© {new Date().getFullYear()} {p.fullName}</p>
          {!preview && <Link href="/app" className="hover:text-ink">Owner sign in</Link>}
        </footer>
      </main>
    </>
  );
}
