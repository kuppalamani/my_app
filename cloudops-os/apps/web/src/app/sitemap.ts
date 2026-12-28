import type { MetadataRoute } from "next";
import { getLessons, getScenarios } from "@/lib/academy-public";
import { getPublicBooks } from "@/lib/ebooks/load";
import { learnOrigin } from "@/lib/learn-origin";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [lessons, labs, books] = await Promise.all([getLessons(), getScenarios(), getPublicBooks()]);
  const o = learnOrigin();
  return ["/academy", "/academy/quiz", "/academy/lab", "/store", ...lessons.map((l) => `/academy/${l.slug}`), ...labs.map((l) => `/academy/lab/${l.slug}`), ...books.map((b) => `/store/${b.slug}`)].map((p) => ({ url: o + p }));
}
