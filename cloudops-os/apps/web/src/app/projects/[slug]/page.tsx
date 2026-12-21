import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CASE_STUDY_SECTIONS } from "@cloudops/core";
import { getPortfolio } from "@/lib/portfolio";

export const revalidate = 300;

const SECTIONS = CASE_STUDY_SECTIONS.map((s) => [s.key, s.label] as const);

async function find(slug: string) {
  return (await getPortfolio()).projects.find((p) => p.slug === slug);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await find((await params).slug);
  return p ? { title: p.title, description: p.tagline } : {};
}

export default async function CaseStudy({ params }: { params: Promise<{ slug: string }> }) {
  const p = await find((await params).slug);
  if (!p) notFound();
  const cs = p.caseStudy ?? {};
  return (
    <main id="main" className="relative z-10 mx-auto max-w-4xl px-4 py-16 sm:px-6">
      <Link href="/#projects" className="text-sm text-ink-muted hover:text-ink">Back to all projects</Link>
      <header className="mt-6">
        <h1 className="text-[clamp(2.2rem,4.5vw,3.6rem)] font-semibold">{p.title}</h1>
        <p className="mt-4 max-w-[60ch] text-lg text-ink-muted">{p.tagline}</p>
        {(cs.technologies?.length || p.awsServices?.length) && (
          <p className="mt-4 text-sm text-ink-faint">Built with {[...(p.awsServices ?? []), ...(cs.technologies ?? [])].filter((v, i, a) => a.indexOf(v) === i).join(", ")}</p>
        )}
        <div className="mt-6 flex gap-3">
          {p.demoUrl && <a className="btn btn-primary" href={p.demoUrl} rel="noopener">Open the demo</a>}
          {p.githubUrl && <a className="btn btn-quiet" href={p.githubUrl} rel="noopener">View the code</a>}
        </div>
      </header>
      <article className="glass-panel mt-10 p-6 sm:p-10">
        {SECTIONS.filter(([k]) => cs[k]).map(([k, label]) => (
          <section key={k} className="grid gap-2 border-b border-white/5 py-6 first:pt-0 last:border-0 last:pb-0 md:grid-cols-[12rem_1fr] md:gap-8">
            <h2 className="text-lg font-semibold text-violet">{label}</h2>
            <p className="max-w-[65ch] text-ink-muted">{cs[k]}</p>
          </section>
        ))}
      </article>
    </main>
  );
}
