"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV: Array<[string, string]> = [
  ["/academy", "Home"],
  ["/academy#paths", "Learning Paths"],
  ["/academy#services", "AWS Services"],
  ["/academy/lab", "Scenario Lab"],
  ["/academy/quiz", "Quizzes"],
  ["/academy#certifications", "Certifications"],
  ["/store", "eBooks"],
  ["/academy#about", "About"],
];

export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <rect x=".5" y=".5" width="31" height="31" rx="8" fill="#0B1B33" stroke="rgba(255,255,255,.28)" />
      <path d="M7 23V10l5 7 5-7v13" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="20" y="17" width="2.8" height="6" rx="1.2" fill="#FF9900" />
      <rect x="24" y="12" width="2.8" height="11" rx="1.2" fill="#FF9900" />
    </svg>
  );
}

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const on = (href: string) => (href === "/academy" ? path === "/academy" : !href.includes("#") && !!path?.startsWith(href));
  return (
    <header className="lw-top">
      <div className="lw-wrap flex items-center justify-between gap-4 py-3">
        <Link href="/academy" className="flex items-center gap-2.5" aria-label="Learn with Mani home">
          <Mark /><span className="lw-word">Learn with <b>Mani</b></span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 xl:flex">
          {NAV.map(([href, label]) => <Link key={href} href={href} aria-current={on(href) ? "page" : undefined} className="lw-nav">{label}</Link>)}
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/academy/progress" className="lw-nav hidden sm:inline-flex">My progress</Link>
          <Link href="/academy#paths" className="lw-btn lw-btn-primary hidden sm:inline-flex">Start learning</Link>
          <button className="lw-menu xl:hidden" aria-expanded={open} aria-controls="lw-mobile" onClick={() => setOpen(!open)}>
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">{open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
          </button>
        </div>
      </div>
      {open && (
        <nav id="lw-mobile" aria-label="Main" className="lw-wrap grid gap-1 border-t border-[var(--lw-line)] py-3 xl:hidden">
          {NAV.map(([href, label]) => <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={on(href) ? "page" : undefined} className="lw-nav-m">{label}</Link>)}
          <Link href="/academy/progress" className="lw-nav-m">My progress</Link>
          <Link href="/academy#paths" onClick={() => setOpen(false)} className="lw-btn lw-btn-primary mt-2 justify-center">Start learning</Link>
        </nav>
      )}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="lw-foot">
      <div className="lw-wrap grid gap-8 py-12 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
        <div>
          <div className="flex items-center gap-2.5"><Mark /><span className="lw-word">Learn with <b>Mani</b></span></div>
          <p className="mt-3 max-w-[40ch] text-sm text-[var(--lw-muted)]">Learn Cloud. Build Skills. Solve Real Problems. Free lessons, quizzes and incident scenarios. No sign-up, and your progress stays in your own browser.</p>
        </div>
        {[
          ["Learn", [["/academy#paths", "Learning paths"], ["/academy#services", "AWS services"], ["/academy#lessons", "Lessons"]]],
          ["Practise", [["/academy/quiz", "Quizzes"], ["/academy/quiz?mode=daily", "Daily challenge"], ["/academy/lab", "Scenario Lab"]]],
          ["More", [["/store", "eBooks"], ["/academy#about", "About Mani"], ["/academy/progress", "My progress"]]],
        ].map(([h, links]) => (
          <div key={h as string}>
            <p className="text-sm font-semibold">{h as string}</p>
            <ul className="mt-3 grid gap-2 text-sm">{(links as string[][]).map(([href, l]) => <li key={href}><Link href={href!} className="text-[var(--lw-muted)] hover:text-[var(--lw-ink)]">{l}</Link></li>)}</ul>
          </div>
        ))}
      </div>
      <div className="lw-wrap border-t border-[var(--lw-line)] py-6 text-xs leading-relaxed text-[var(--lw-muted)]">
        Learn with Mani is an independent learning site. It is not affiliated with, endorsed by or sponsored by Amazon Web Services. AWS, the AWS service names and the AWS Architecture Icons are trademarks of Amazon.com, Inc. or its affiliates, used here to identify the services being taught. Practice questions are original and are not real exam questions; no study material can guarantee an exam result. All incident scenarios use made-up data.
      </div>
    </footer>
  );
}
