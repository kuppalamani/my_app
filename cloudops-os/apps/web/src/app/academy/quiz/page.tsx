import { dailyPick } from "@cloudops/core";
import { getQuestionsForPage } from "@/lib/academy-public";
import { Quiz } from "./Quiz";

export const revalidate = 300;
export const metadata = { title: "Quizzes", description: "AWS, DevOps and SRE practice questions, timed exams and a daily challenge, with explanations." };

export default async function QuizPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const questions = await getQuestionsForPage();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const daily = dailyPick(questions, today, 5).map((q) => q.id);
  return (
    <section className="bp-wrap py-10">
      <p className="bp-prompt" aria-hidden>~/academy/quiz $ ./start</p>
      <h1 className="ac-h1 mt-3">Quizzes</h1>
      <p className="mt-3 max-w-[64ch] text-lg text-ink-muted">Practise with instant feedback, sit a timed exam, or take today&apos;s challenge. Every answer comes with an explanation of why each option is right or wrong.</p>
      <div className="mt-8">
        {questions.length ? <Quiz questions={questions} dailyIds={daily} today={today} initialMode={sp.mode === "daily" ? "daily" : sp.mode === "timed" ? "timed" : "practice"} initialService={sp.service ?? ""} />
          : <p className="bp-empty">Questions are being reviewed. Check back soon.</p>}
      </div>
    </section>
  );
}
