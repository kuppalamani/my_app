import type { Metadata } from "next";
import { getBrandPage } from "@/lib/brands-public";
import { ContentGrid, SocialLinks } from "@/components/brand/BrandParts";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const { brand } = await getBrandPage("kids");
  return {
    title: { absolute: brand.name }, description: brand.tagline,
    openGraph: { title: brand.name, description: brand.tagline, type: "website", url: "/kids" },
  };
}

/**
 * Public kids page. Built for parents: no sign-up, no comments, no forms, no cookies, no
 * analytics and no service worker. It shows only videos the owner approved as public.
 */
export default async function KidsPage() {
  const { brand, items } = await getBrandPage("kids");
  return (
    <main id="main" className="bp bp-kids" style={{ ["--bp-accent" as string]: brand.accent }}>
      <header className="bp-hero">
        <div className="bp-wrap grid items-center gap-8 md:grid-cols-[1.2fr_1fr]">
          <div>
            <h1 className="bp-title">{brand.name}</h1>
            {brand.tagline && <p className="mt-4 max-w-[46ch] text-lg">{brand.tagline}</p>}
            <SocialLinks brand={brand} className="mt-6" />
          </div>
          <svg viewBox="0 0 320 220" className="w-full max-w-[420px] justify-self-center" aria-hidden>
            <circle cx="250" cy="52" r="30" fill="#FDE68A" />
            <path d="M0 170 Q80 120 160 165 T320 150 V220 H0Z" fill="#86EFAC" />
            <path d="M0 190 Q90 160 180 192 T320 182 V220 H0Z" fill="#4ADE80" />
            <g transform="translate(96 96)">
              <rect x="0" y="22" width="96" height="62" rx="14" fill="var(--bp-accent)" />
              <rect x="10" y="32" width="76" height="42" rx="8" fill="#FFF7ED" />
              <path d="M40 42l18 11-18 11z" fill="var(--bp-accent)" />
              <path d="M30 22 14 2M66 22 82 2" stroke="#7C2D12" strokeWidth="5" strokeLinecap="round" />
            </g>
            <circle cx="60" cy="70" r="6" fill="#F472B6" /><circle cx="285" cy="120" r="5" fill="#60A5FA" /><circle cx="35" cy="130" r="4" fill="#A78BFA" />
          </svg>
        </div>
      </header>

      <section className="bp-wrap py-10" aria-labelledby="latest">
        <h2 id="latest" className="bp-h2">Latest videos</h2>
        <div className="mt-5"><ContentGrid items={items} thirdParty={false} empty="The first stories are on their way. Check back soon." /></div>
      </section>

      <section className="bp-wrap pb-14" aria-labelledby="parents">
        <div className="bp-panel grid gap-6 md:grid-cols-2">
          <div>
            <h2 id="parents" className="bp-h2">For parents</h2>
            <p className="mt-3">{brand.about ?? "Every video is original, made for young children, and checked before it goes out. Stories are short, gentle and teach something small: a kind habit, a fun fact, a new word."}</p>
          </div>
          <ul className="grid gap-2 text-sm">
            <li className="bp-check">No sign-up, comments or messages on this page</li>
            <li className="bp-check">No cookies, tracking or ads here</li>
            <li className="bp-check">Original characters only</li>
            <li className="bp-check">YouTube videos are set as made for kids</li>
          </ul>
        </div>
      </section>
      <footer className="bp-wrap pb-10 text-xs opacity-70">© {new Date().getFullYear()} {brand.name}</footer>
    </main>
  );
}
