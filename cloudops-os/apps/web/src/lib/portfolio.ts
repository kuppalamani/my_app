import "server-only";
import { seedProfile, seedExperience, seedAchievements, seedProjects } from "@cloudops/core";

export interface PublicItem { id: string; entity: string; [k: string]: unknown }
export interface Portfolio {
  profile: Record<string, any> | null;
  experience: Record<string, any>[];
  achievements: Record<string, any>[];
  work: Record<string, any>[];
  projects: Record<string, any>[];
  learning: Record<string, any>[];
  interviewLessons: Record<string, any>[];
  source: "api" | "demo" | "unavailable";
}

export function groupPortfolio(items: PublicItem[], source: Portfolio["source"]): Portfolio {
  const by = (e: string) => items.filter((i) => i.entity === e);
  return {
    profile: by("Profile")[0] ?? null,
    experience: by("Experience").sort((a, b) => String(b.startDate).localeCompare(String(a.startDate))),
    achievements: by("Achievement").sort((a, b) => String(b.date).localeCompare(String(a.date))),
    work: by("WorkRecord").sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 8),
    projects: by("Project").sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0)),
    learning: by("LearningTrack"),
    interviewLessons: by("InterviewExperience"),
    source,
  };
}

/**
 * Reads the public projection only. Cached for 5 minutes (ISR) so the portfolio stays up
 * during short API outages. Bundled demo content is used only in development.
 */
export async function getPortfolio(): Promise<Portfolio> {
  try {
    if (!process.env.API_BASE_URL) {
      // Vercel + Neon: read the PUBLIC partition in-process, cached for 5 minutes.
      const { unstable_cache } = await import("next/cache");
      const { getBackend } = await import("./backend");
      const items = await unstable_cache(async () => (await getBackend()).listPublic(), ["public-portfolio"], { revalidate: 300, tags: ["portfolio"] })();
      return groupPortfolio(items as PublicItem[], "api");
    }
    const res = await fetch(`${process.env.API_BASE_URL}/public/portfolio`, { next: { revalidate: 300, tags: ["portfolio"] } });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const { items } = (await res.json()) as { items: PublicItem[] };
    return groupPortfolio(items, "api");
  } catch {
    if (process.env.NODE_ENV !== "production") {
      const demo: PublicItem[] = [
        { id: "p", entity: "Profile", ...seedProfile },
        ...seedExperience.map((e, i) => ({ id: `e${i}`, entity: "Experience", ...e })),
        ...seedAchievements.map((a, i) => ({ id: `a${i}`, entity: "Achievement", ...a })),
        ...seedProjects.map((p) => ({ id: p.slug, entity: "Project", ...p })),
      ];
      return groupPortfolio(demo, "demo");
    }
    return groupPortfolio([], "unavailable");
  }
}
