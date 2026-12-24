import { CATEGORY_LABEL, PLATFORM_LABEL } from "@cloudops/core";
import { safeHref, type PublicBrand, type PublicContent } from "@/lib/brands-public";
import { youtubeThumb } from "@/lib/youtube";

/** Only YouTube thumbnails are allowed by the page's security policy; other links fall back to a coloured tile. */
const thumbFor = (i: PublicContent) => {
  const t = safeHref(i.thumbnailUrl);
  if (t && new URL(t).hostname === "i.ytimg.com") return t;
  return youtubeThumb(i.publishedUrl);
};

const fmt = (d?: string) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");

export function SocialLinks({ brand, className = "" }: { brand: PublicBrand; className?: string }) {
  const links = [["YouTube", brand.youtubeUrl], ["Instagram", brand.instagramUrl], ["LinkedIn", brand.linkedinUrl]]
    .map(([l, u]) => [l, safeHref(u)] as const).filter(([, u]) => u);
  if (!links.length) return null;
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {links.map(([l, u]) => <li key={l}><a href={u} target="_blank" rel="noopener noreferrer" className="bp-btn">{l}</a></li>)}
    </ul>
  );
}

/** `thirdParty={false}` (the kids page) loads nothing from other sites, not even thumbnails. */
export function ContentGrid({ items, empty, thirdParty = true }: { items: PublicContent[]; empty: string; thirdParty?: boolean }) {
  if (!items.length) return <p className="bp-empty">{empty}</p>;
  return (
    <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))]">
      {items.map((i) => {
        const href = safeHref(i.publishedUrl);
        const thumb = thirdParty ? thumbFor(i) : null;
        return (
          <li key={i.id} className="bp-card">
            <a href={href} target="_blank" rel="noopener noreferrer" className="block h-full">
              {thumb
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-video w-full rounded-[10px] object-cover" />
                : <span aria-hidden className="bp-thumb">{(PLATFORM_LABEL[i.platform] ?? "").split(" ")[0]}</span>}
              <span className="mt-3 block text-xs opacity-75">{PLATFORM_LABEL[i.platform] ?? i.platform} · {CATEGORY_LABEL[i.category] ?? i.category}{i.publishDate ? ` · ${fmt(i.publishDate)}` : ""}</span>
              <span className="mt-1 block font-semibold leading-snug">{i.title}</span>
              {i.description && <span className="mt-1 block text-sm opacity-80">{i.description}</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
