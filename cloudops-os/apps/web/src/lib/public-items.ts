import "server-only";

export type PublicRecord = Record<string, any> & { id: string; entity: string };

/**
 * Everything the owner approved as public, from the PUBLIC partition only. Cached for 5 minutes
 * and refreshed straight away when the owner changes something (tag "public").
 */
export async function getPublicItems(): Promise<PublicRecord[]> {
  try {
    if (!process.env.API_BASE_URL) {
      const { unstable_cache } = await import("next/cache");
      const { getBackend } = await import("./backend");
      return (await unstable_cache(async () => (await getBackend()).listPublic(), ["public-items"], { revalidate: 300, tags: ["public"] })()) as PublicRecord[];
    }
    const res = await fetch(`${process.env.API_BASE_URL}/public/portfolio`, { next: { revalidate: 300, tags: ["public"] } });
    return res.ok ? ((await res.json()) as { items: PublicRecord[] }).items : [];
  } catch {
    return [];
  }
}
