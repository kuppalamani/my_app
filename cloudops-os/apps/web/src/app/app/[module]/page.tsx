import Link from "next/link";
import { notFound } from "next/navigation";
import { MODULES } from "@/components/app/modules";

/** Modules scheduled for later phases explain what's coming instead of showing dead controls. */
export default async function ModulePending({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const m = MODULES.find((x) => x.href === `/app/${module}`);
  if (!m || m.built) notFound();
  return (
    <div className="glass-panel max-w-2xl p-8">
      <h1 className="text-3xl font-semibold">{m.label}</h1>
      <p className="mt-3 text-ink-muted">{m.summary}</p>
      <p className="mt-6">This module ships in <span className="text-signal">phase {m.phase}</span>. Its data model and API are already live, so anything you add through the API today will appear here when the screens land.</p>
      <div className="mt-6 flex gap-3">
        <Link href="/app" className="btn btn-primary">Back to dashboard</Link>
        <Link href="/app/goals" className="btn btn-quiet">Open goals</Link>
      </div>
    </div>
  );
}
