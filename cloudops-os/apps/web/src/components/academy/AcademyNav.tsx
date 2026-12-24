"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [["/academy", "Lessons"], ["/academy/lab", "Scenario Lab"], ["/academy/quiz", "Quizzes"], ["/academy/progress", "My progress"]] as const;

export function AcademyNav() {
  const path = usePathname();
  const on = (href: string) => (href === "/academy" ? path === "/academy" || (!!path && /^\/academy\/(?!lab|quiz|progress)[^/]+$/.test(path)) : path?.startsWith(href));
  return (
    <nav aria-label="Academy" className="-mx-1 flex overflow-x-auto px-1">
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={on(href) ? "page" : undefined} className={`ac-tab ${on(href) ? "ac-tab-on" : ""}`}>{label}</Link>
      ))}
    </nav>
  );
}
