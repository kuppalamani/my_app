import Link from "next/link";
import type { Metadata } from "next";
import { AcademyNav } from "@/components/academy/AcademyNav";

export const metadata: Metadata = {
  title: { default: "Cloud Academy · AWS, DevOps and SRE", template: "%s · Cloud Academy" },
  description: "Practical AWS, DevOps, SRE and platform engineering lessons, real-world incident scenarios and quizzes.",
  openGraph: { type: "website", siteName: "Cloud Academy" },
};

/** Public Academy: no sign-in, no cookies. Progress is kept in the learner's own browser. */
export default function AcademyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bp bp-cloud ac" style={{ ["--bp-accent" as string]: "#3FB950" }}>
      <header className="ac-top">
        <div className="bp-wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
          <Link href="/academy" className="ac-brand"><span aria-hidden>~/</span>cloud-academy</Link>
          <AcademyNav />
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="bp-wrap py-10 text-xs opacity-70">
        Practice material, not affiliated with AWS. All scenarios use made-up data. · <Link className="underline" href="/cloud">Cloud Engineering</Link>
      </footer>
    </div>
  );
}
