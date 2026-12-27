import { Footer, Header } from "@/components/lwm/Chrome";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "eBooks · Learn with Mani", template: "%s · Learn with Mani eBooks" },
  description: "Original, practical study guides for AWS certification exams. Coming soon, with free samples now.",
};

/** Public store: coming soon. No cart, no checkout, no cookies until payments are approved. */
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lwm bp bp-cloud ac">
      <a href="#main" className="sr-only focus:not-sr-only">Skip to content</a>
      <Header />
      <div className="border-b border-[var(--lw-line)] bg-[var(--lw-soft)]">
        <p className="lw-wrap py-2 text-sm"><b>Coming soon.</b> Books can&apos;t be bought yet. Free samples are available now.</p>
      </div>
      <main id="main">{children}</main>
      <Footer />
    </div>
  );
}
