import { describe, expect, it } from "vitest";
import { ENTITIES, contentItemIssues, toPublicProjection } from "../src/index.js";

describe("brand separation", () => {
  it("accepts a consistent kids item", () => {
    expect(contentItemIssues({ brand: "kids", platform: "youtube", category: "moral_story", stage: "idea" })).toEqual([]);
  });
  it("rejects cloud categories on kids content and vice versa", () => {
    expect(contentItemIssues({ brand: "kids", platform: "youtube", category: "kubernetes" }).join(" ")).toMatch(/other brand/);
    expect(contentItemIssues({ brand: "cloud", platform: "instagram", category: "moral_story" }).join(" ")).toMatch(/other brand/);
  });
  it("keeps kids content off the website and academy", () => {
    expect(contentItemIssues({ brand: "kids", platform: "academy", category: "educational" }).join(" ")).toMatch(/isn't a Kids brand platform/);
  });
  it("needs a link to be published and a date to be scheduled", () => {
    expect(contentItemIssues({ brand: "cloud", platform: "youtube", category: "aws", stage: "published" }).join(" ")).toMatch(/published link/);
    expect(contentItemIssues({ brand: "cloud", platform: "youtube", category: "aws", stage: "scheduled" }).join(" ")).toMatch(/publishing date/);
  });
  it("only shows published content publicly", () => {
    expect(contentItemIssues({ brand: "cloud", platform: "youtube", category: "aws", visibility: "public" }).join(" ")).toMatch(/Only published/);
    expect(contentItemIssues({ brand: "cloud", platform: "youtube", category: "aws", stage: "review", publishedUrl: "https://youtu.be/x", visibility: "public" }).join(" ")).toMatch(/Only published/);
    expect(contentItemIssues({ brand: "cloud", platform: "youtube", category: "aws", stage: "published", publishedUrl: "https://youtu.be/x", visibility: "public" })).toEqual([]);
  });
});

describe("public projection of brand content", () => {
  const rec = {
    id: "c1", brand: "cloud", title: "Why my NAT gateway bill doubled", platform: "youtube", category: "aws", stage: "published",
    description: "A 5-minute walkthrough.", publishedUrl: "https://youtu.be/abc", script: "PRIVATE SCRIPT", aiPrompt: "PRIVATE PROMPT",
    research: "notes", metrics: { views: 1200 }, improvements: "private", visibility: "public", visibilityApprovedAt: "2026-12-24T10:00:00Z",
  };
  it("drops scripts, prompts, research and metrics", () => {
    const out = toPublicProjection(ENTITIES.ContentItem, rec)!;
    expect(out.title).toBe(rec.title);
    expect(out).not.toHaveProperty("script");
    expect(out).not.toHaveProperty("aiPrompt");
    expect(out).not.toHaveProperty("research");
    expect(out).not.toHaveProperty("metrics");
    expect(out).not.toHaveProperty("improvements");
  });
  it("shows nothing without approval", () => {
    expect(toPublicProjection(ENTITIES.ContentItem, { ...rec, visibilityApprovedAt: null })).toBeNull();
    expect(toPublicProjection(ENTITIES.ContentItem, { ...rec, visibility: "private" })).toBeNull();
  });
  it("never shows brand setup progress or posting days", () => {
    const out = toPublicProjection(ENTITIES.Brand, { id: "b", key: "kids", name: "Kids", setupDone: ["x"], postingDays: [1], notes: "n", visibility: "public", visibilityApprovedAt: "2026-12-24T10:00:00Z" })!;
    expect(out).not.toHaveProperty("setupDone");
    expect(out).not.toHaveProperty("postingDays");
    expect(out).not.toHaveProperty("notes");
  });
});
