import type { Metadata } from "next";

export const metadata: Metadata = { title: "Offline", robots: { index: false, follow: false } };

/** Shown by the service worker when the phone has no connection. Holds no private data. */
export default function Offline() {
  return (
    <main className="grid min-h-dvh place-items-center bg-abyss px-6 text-center">
      <div className="max-w-sm">
        <p className="text-sm font-bold"><span className="text-ok">mani</span><span className="text-ink-faint">@</span><span className="text-signal">cloudops-os</span></p>
        <h1 className="mt-3 text-xl font-bold">You&apos;re offline</h1>
        <p className="mt-2 text-[13px] text-ink-muted">Your workspace needs a connection, so private data is never stored on this phone. It opens again as soon as you&apos;re back online.</p>
        {/* A full page load on purpose: the service worker decides whether the network is back. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/app" className="btn btn-primary mt-5 inline-flex h-11 items-center">Try again</a>
      </div>
    </main>
  );
}
