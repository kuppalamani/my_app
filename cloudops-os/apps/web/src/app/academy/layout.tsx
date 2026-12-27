import type { Metadata } from "next";
import { Footer, Header } from "@/components/lwm/Chrome";

export const metadata: Metadata = {
  title: { default: "Learn with Mani · AWS, DevOps and SRE", template: "%s · Learn with Mani" },
  description: "Practical AWS, DevOps, SRE and platform engineering lessons, real-world incident scenarios and quizzes. Free, no sign-up.",
  openGraph: { type: "website", siteName: "Learn with Mani" },
};

/** Public site: no sign-in, no cookies. Learner progress is kept in the learner's own browser. */
export default function AcademyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lwm bp bp-cloud ac">
      <a href="#main" className="sr-only focus:not-sr-only">Skip to content</a>
      <Header />
      <main id="main">{children}</main>
      <Footer />
    </div>
  );
}
