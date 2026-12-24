import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "eBooks · AWS certification study guides", template: "%s · eBooks" },
  description: "Original, practical study guides for AWS certification exams. Coming soon, with free samples now.",
};

/** Public store: coming soon. No cart, no checkout, no cookies until payments are approved. */
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bp bp-cloud ac" style={{ ["--bp-accent" as string]: "#3FB950" }}>
      <header className="ac-top">
        <div className="bp-wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
          <Link href="/store" className="ac-brand"><span aria-hidden>~/</span>ebooks</Link>
          <nav aria-label="Site" className="flex gap-1 text-sm"><Link className="ac-tab" href="/academy">Academy</Link><Link className="ac-tab" href="/cloud">Cloud Engineering</Link></nav>
        </div>
      </header>
      <div className="border-b border-line" style={{ background: "color-mix(in srgb, var(--bp-accent) 10%, transparent)" }}>
        <p className="bp-wrap py-2 text-sm"><b>Coming soon.</b> Books can&apos;t be bought yet. Free samples are available now.</p>
      </div>
      <main id="main">{children}</main>
      <footer className="bp-wrap py-10 text-xs opacity-70">Independent study material. Not affiliated with, endorsed by or sponsored by Amazon Web Services. AWS and related marks are trademarks of Amazon.com, Inc. or its affiliates. No book can guarantee an exam result.</footer>
    </div>
  );
}
