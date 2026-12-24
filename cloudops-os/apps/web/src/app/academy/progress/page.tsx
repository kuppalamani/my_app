import { getLessons, getScenarios } from "@/lib/academy-public";
import { Progress } from "./Progress";

export const revalidate = 300;
export const metadata = { title: "My progress", robots: { index: false } };

export default async function ProgressPage() {
  const [lessons, scenarios] = await Promise.all([getLessons(), getScenarios()]);
  return (
    <section className="bp-wrap py-10">
      <h1 className="ac-h1">My progress</h1>
      <p className="mt-3 max-w-[64ch] text-ink-muted">Saved only in this browser. Nothing is sent to a server, and clearing your browser data removes it.</p>
      <div className="mt-8"><Progress lessons={lessons.map((l) => ({ slug: l.slug, title: l.title, service: l.service }))} scenarios={scenarios.map((s) => ({ slug: s.slug, title: s.title }))} /></div>
    </section>
  );
}
