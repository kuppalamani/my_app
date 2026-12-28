import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { explainerByKey, CERT_LABEL, DOMAIN_LABEL, LEVEL_LABEL, type Cert, type DomainKey, type Level } from "@cloudops/core";
import { getLesson, getLessons, getQuestionsForPage } from "@/lib/academy-public";
import { Prose } from "@/components/academy/Prose";
import { youtubeEmbed } from "@/lib/youtube";
import { AWS_SERVICES, matchesService } from "@/lib/aws-icons";
import { AwsIcon } from "@/components/lwm/AwsIcon";
import { ExplainerPlayer } from "@/components/lwm/ExplainerPlayer";
import { LessonQuiz } from "@/components/lwm/LessonQuiz";
import { LessonActions } from "./LessonActions";

export const revalidate = 300;
const anchor = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const l = await getLesson((await params).slug);
  return l ? { title: l.title, description: l.summary, openGraph: { title: l.title, description: l.summary } } : { title: "Lesson not found" };
}

export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [lesson, all, questions] = await Promise.all([getLesson(slug), getLessons(), getQuestionsForPage()]);
  if (!lesson) notFound();
  const embed = youtubeEmbed(lesson.videoUrl);
  const svc = AWS_SERVICES.find((s) => matchesService(s, lesson.service));
  const explainer = lesson.domain === "aws" || lesson.domain === "ai" ? explainerByKey(svc?.key) : null;
  const rank = { beginner: 0, intermediate: 1, advanced: 2, expert: 3 } as Record<string, number>;
  // Easiest first, up to eight, so the quiz takes a few minutes.
  const pool = questions.filter((q) => (svc ? matchesService(svc, q.service) : q.service.toLowerCase() === lesson.service.toLowerCase()));
  const quiz = [...pool].sort((a, b) => (rank[a.difficulty] ?? 1) - (rank[b.difficulty] ?? 1)).slice(0, 8);
  const watch = !!(embed || explainer);
  const words = lesson.sections.reduce((n, s) => n + s.body.split(/\s+/).length, 0);
  const i = all.findIndex((l) => l.slug === slug);
  const next = all[i + 1];
  return (
    <article className="bp-wrap grid gap-8 py-8 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <nav aria-label="On this page" className="sticky top-20 grid gap-1 text-sm">
          <p className="mb-1 text-xs font-semibold text-ink-muted">On this page</p>
          {watch && <a href="#watch" className="font-medium text-ink hover:underline">Watch</a>}
          {lesson.sections.map((s) => <a key={s.title} href={`#${anchor(s.title)}`} className="truncate text-ink-muted hover:text-ink">{s.title}</a>)}
          {quiz.length > 0 && <a href="#quiz" className="font-medium text-ink hover:underline">Quiz</a>}
        </nav>
      </aside>
      <div className="min-w-0">
        <p className="text-sm text-ink-muted"><Link href="/academy" className="underline">Academy</Link> / {DOMAIN_LABEL[lesson.domain as DomainKey]}</p>
        <div className="mt-3 flex items-center gap-4">{svc && <AwsIcon k={svc.key} size={52} />}<h1 className="ac-h1">{lesson.title}</h1></div>
        {lesson.summary && <p className="mt-3 max-w-[64ch] text-lg text-ink-muted">{lesson.summary}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="ac-pill">{LEVEL_LABEL[lesson.level as Level]}</span><span className="ac-pill">{Math.max(1, Math.round(words / 200))} min read</span>
          {(lesson.certifications ?? []).map((c) => <span key={c} className="ac-pill">{CERT_LABEL[c as Cert]}</span>)}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <LessonActions slug={slug} />
          {quiz.length > 0 && <a className="ac-btn-quiet" href="#quiz">Go to the quiz ({quiz.length} questions)</a>}
        </div>
        {watch && (
          <section id="watch" className="mt-8 scroll-mt-24" aria-labelledby="watch-h">
            <h2 id="watch-h" className="bp-h2">Watch</h2>
            {embed && (
              <div className="mt-3 aspect-video overflow-hidden rounded-[14px] border border-line">
                <iframe src={embed} title={`${lesson.title} video`} className="h-full w-full" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
              </div>
            )}
            {explainer && <><p className={`${embed ? "mt-6" : "mt-1"} text-ink-muted`}>{explainer.title}</p><div className="mt-3"><ExplainerPlayer explainer={explainer} /></div></>}
          </section>
        )}
        <div className="mt-8 grid gap-10">
          {lesson.sections.map((s) => (
            <section key={s.title} id={anchor(s.title)} className="scroll-mt-24">
              <h2 className="bp-h2">{s.title}</h2>
              <Prose text={s.body} className="mt-3" />
            </section>
          ))}
        </div>
        {quiz.length > 0 && (
          <section id="quiz" className="mt-14 scroll-mt-24" aria-labelledby="quiz-h">
            <h2 id="quiz-h" className="bp-h2">Check what you learned</h2>
            <p className="mb-4 mt-1 text-ink-muted">Every answer is explained, right or wrong.</p>
            <LessonQuiz questions={quiz} slug={slug} service={lesson.service} next={next ? { slug: next.slug, title: next.title } : null} />
            {pool.length > quiz.length && <p className="mt-3 text-sm"><Link className="underline" href={`/academy/quiz?service=${encodeURIComponent(lesson.service)}`}>All {pool.length} questions on this topic</Link></p>}
          </section>
        )}
        <div className="mt-12 flex flex-wrap justify-between gap-3 border-t border-line pt-6">
          <Link href="/academy" className="ac-btn-quiet">← All lessons</Link>
          {next && <Link href={`/academy/${next.slug}`} className="ac-btn">Next: {next.title} →</Link>}
        </div>
      </div>
    </article>
  );
}
