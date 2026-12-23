import Link from "next/link";
export default function NotFound() {
  return (
    <main id="main" className="relative z-10 grid min-h-svh place-items-center px-6">
      <div className="glass-panel max-w-md p-8 text-center">
        <h1 className="text-3xl font-semibold">That page doesn’t exist</h1>
        <p className="mt-3 text-ink-muted">The link may be old, or the page may no longer be public.</p>
        <Link href="/app" className="btn btn-primary mt-6">Go to the workspace</Link>
      </div>
    </main>
  );
}
