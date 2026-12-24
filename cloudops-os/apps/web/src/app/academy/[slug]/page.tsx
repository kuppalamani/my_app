import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CERT_LABEL, DOMAIN_LABEL, LEVEL_LABEL, type Cert, type DomainKey, type Level } from "@cloudops/core";
import { getLesson, getLessons, getQuestions } from "@/lib/academy-public";
import { Prose } from "@/components/academy/Prose";
import { youtubeEmbed } from "@/lib/youtube";
import { LessonActions } from "./LessonActions";

export const revalidate = 300;
const anchor = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const l = await getLesson((await params).slug);
  return l ? { title: l.title, description: l.summary, openGraph: { title: l.title, description: l.summary } } : { title: "Lesson not found" };
}

export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [lesson, all, questions] = await Promise.all([getLesson(slug), getLessons(), getQuestions()]);
  if (!lesson) notFound();
  const embed = youtubeEmbed(lesson.videoUrl);
  const practice = questions.filter((q) => q.service.toLowerCase() === lesson.service.toLowerCase()).length;
  const i = all.findIndex((l) => l.slug === slug);
  const next = all[i + 1];
  return (
    <article className="bp-wrap grid gap-8 py-8 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <nav aria-label="On this page" className="sticky top-20 grid gap-1 text-sm">
          <p className="mb-1 text-xs font-semibold text-ink-muted">On this page</p>
          {lesson.sections.map((s) => <a key={s.title} href={`#${anchor(s.title)}`} className="truncate text-ink-muted hover:text-ink">{s.title}</a>)}
        </nav>
      </aside>
      <div className="min-w-0">
        <p className="text-sm text-ink-muted"><Link href="/academy" className="underline">Academy</Link> / {DOMAIN_LABEL[lesson.domain as DomainKey]}</p>
        <h1 className="ac-h1 mt-2">{lesson.title}</h1>
        {lesson.summary && <p className="mt-3 max-w-[64ch] text-lg text-ink-muted">{lesson.summary}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="ac-pill">{lesson.service}</span><span className="ac-pill">{LEVEL_LABEL[lesson.level as Level]}</span>
          {(lesson.certifications ?? []).map((c) => <span key={c} className="ac-pill">{CERT_LABEL[c as Cert]}</span>)}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <LessonActions slug={slug} />
          {practice > 0 && <Link className="ac-btn-quiet" href={`/academy/quiz?service=${encodeURIComponent(lesson.service)}`}>Practise {practice} {lesson.service} questions</Link>}
        </div>
        {embed && (
          <div className="mt-6 aspect-video overflow-hidden rounded-[12px] border border-line">
            <iframe src={embed} title={`${lesson.title} video`} className="h-full w-full" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
          </div>
        )}
        <div className="mt-8 grid gap-10">
          {lesson.sections.map((s, n) => (
            <section key={s.title} id={anchor(s.title)} className="scroll-mt-24">
              <h2 className="bp-h2"><span className="mr-2 text-ink-faint">{String(n + 1).padStart(2, "0")}</span>{s.title}</h2>
              <Prose text={s.body} className="mt-3" />
            </section>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap justify-between gap-3 border-t border-line pt-6">
          <Link href="/academy" className="ac-btn-quiet">← All lessons</Link>
          {next && <Link href={`/academy/${next.slug}`} className="ac-btn">Next: {next.title} →</Link>}
        </div>
      </div>
    </article>
  );
}
