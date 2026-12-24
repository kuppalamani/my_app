import "server-only";

export interface PublicBrand { key: "kids" | "cloud"; name: string; tagline?: string; about?: string; accent?: string; instagramUrl?: string; youtubeUrl?: string; linkedinUrl?: string }
export interface PublicContent { id: string; brand: string; title: string; platform: string; category: string; description?: string; publishedUrl?: string; thumbnailUrl?: string; publishDate?: string }

const DEFAULTS: Record<"kids" | "cloud", PublicBrand> = {
  kids: { key: "kids", name: "Kids Studio", tagline: "Short, kind stories and fun facts for curious kids.", accent: "#F59E0B" },
  cloud: { key: "cloud", name: "Cloud Engineering", tagline: "Real cloud operations, explained from the on-call seat.", accent: "#3FB950" },
};

/**
 * Reads only the PUBLIC partition: records the owner approved, cut down to their public fields.
 * Nothing private (scripts, prompts, metrics, setup progress) can reach these pages.
 */
export async function getBrandPage(key: "kids" | "cloud"): Promise<{ brand: PublicBrand; items: PublicContent[] }> {
  let all: Array<Record<string, unknown>> = [];
  try {
    if (!process.env.API_BASE_URL) {
      const { unstable_cache } = await import("next/cache");
      const { getBackend } = await import("./backend");
      all = await unstable_cache(async () => (await getBackend()).listPublic(), ["public-brands"], { revalidate: 300, tags: ["public"] })() as never;
    } else {
      const res = await fetch(`${process.env.API_BASE_URL}/public/portfolio`, { next: { revalidate: 300, tags: ["public"] } });
      if (res.ok) all = ((await res.json()) as { items: never[] }).items;
    }
  } catch { all = []; }
  const brand = all.find((i) => i.entity === "Brand" && i.key === key) as unknown as PublicBrand | undefined;
  const items = (all.filter((i) => i.entity === "ContentItem" && i.brand === key) as unknown as PublicContent[])
    .filter((i) => i.publishedUrl)
    .sort((a, b) => String(b.publishDate ?? "").localeCompare(String(a.publishDate ?? "")));
  return { brand: { ...DEFAULTS[key], ...(brand ?? {}) }, items };
}

/** Only http(s) links leave the server; anything else is dropped. */
export const safeHref = (u?: string) => (u && /^https?:\/\//i.test(u) ? u : undefined);
