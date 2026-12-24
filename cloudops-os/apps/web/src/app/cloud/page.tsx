import Link from "next/link";
import type { Metadata } from "next";
import { BRAND_CATEGORIES, CATEGORY_LABEL } from "@cloudops/core";
import { getBrandPage } from "@/lib/brands-public";
import { ContentGrid, SocialLinks } from "@/components/brand/BrandParts";
import { VisitBeacon } from "@/components/brand/VisitBeacon";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const { brand } = await getBrandPage("cloud");
  return {
    title: { absolute: `${brand.name} · AWS, SRE and DevOps` }, description: brand.tagline,
    openGraph: { title: brand.name, description: brand.tagline, type: "website", url: "/cloud" },
    twitter: { card: "summary", title: brand.name, description: brand.tagline },
  };
}

const TOPICS = ["aws", "sre", "kubernetes", "terraform", "observability", "ci_cd", "troubleshooting", "agentic_ai"];

export default async function CloudPage() {
  const { brand, items } = await getBrandPage("cloud");
  const used = new Set(items.map((i) => i.category));
  const topics = [...TOPICS, ...BRAND_CATEGORIES.cloud.filter((c) => used.has(c) && !TOPICS.includes(c))];
  return (
    <main id="main" className="bp bp-cloud" style={{ ["--bp-accent" as string]: brand.accent }}>
      <VisitBeacon page="cloud" />
      <header className="bp-hero">
        <div className="bp-wrap">
          <p className="bp-prompt" aria-hidden>~/cloud $ whoami</p>
          <h1 className="bp-title mt-3">{brand.name}</h1>
          {brand.tagline && <p className="mt-4 max-w-[52ch] text-lg">{brand.tagline}</p>}
          <SocialLinks brand={brand} className="mt-6" />
          <ul className="mt-8 flex flex-wrap gap-2" aria-label="Topics">
            {topics.map((t) => <li key={t} className="bp-chip">{CATEGORY_LABEL[t] ?? t}</li>)}
          </ul>
        </div>
      </header>
      <section className="bp-wrap py-10" aria-labelledby="latest">
        <h2 id="latest" className="bp-h2">Latest posts and videos</h2>
        <div className="mt-5"><ContentGrid items={items} empty="First posts are being prepared. Follow along on the links above." /></div>
      </section>
      <section className="bp-wrap grid gap-4 pb-14 md:grid-cols-2" aria-label="Coming soon">
        <Link href="/academy" className="bp-panel block hover:border-[var(--bp-accent)]"><h2 className="bp-h2">Cloud Academy →</h2><p className="mt-2 text-sm">Service lessons, real-world incident scenarios and quizzes for AWS, DevOps and SRE. Free, no sign-up.</p></Link>
        <Link href="/store" className="bp-panel block hover:border-[var(--bp-accent)]"><h2 className="bp-h2">eBooks →</h2><p className="mt-2 text-sm">AWS certification study guides from real operations work. Coming soon, free samples now.</p></Link>
      </section>
      {brand.about && <section className="bp-wrap pb-14"><div className="bp-panel"><h2 className="bp-h2">About</h2><p className="mt-2">{brand.about}</p></div></section>}
      <footer className="bp-wrap pb-10 text-xs opacity-70">© {new Date().getFullYear()} {brand.name} · <a className="underline" href="https://kuppalamani.github.io">Portfolio</a></footer>
    </main>
  );
}
