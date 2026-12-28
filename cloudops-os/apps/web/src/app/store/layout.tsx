import { Footer, Header } from "@/components/lwm/Chrome";
import type { Metadata } from "next";
import { getStore } from "@/lib/store";

export const metadata: Metadata = {
  title: { default: "eBooks · Learn with Mani", template: "%s · Learn with Mani eBooks" },
  description: "Original, practical study guides for AWS certification exams. With free sample chapters.",
};

/** Public store. Until STORE_OPEN is set with payment keys, books are shown but can't be bought. */
export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const open = !!(await getStore())?.ready();
  return (
    <div className="lwm bp bp-cloud ac">
      <a href="#main" className="sr-only focus:not-sr-only">Skip to content</a>
      <Header />
      {!open && <div className="border-b border-[var(--lw-line)] bg-[var(--lw-soft)]">
        <p className="lw-wrap py-2 text-sm"><b>Coming soon.</b> Books can&apos;t be bought yet. Free samples are available now.</p>
      </div>}
      <main id="main">{children}</main>
      <Footer />
    </div>
  );
}
