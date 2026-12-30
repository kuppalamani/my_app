import { describe, expect, it } from "vitest";
import { buildKidsYear, kidsDayPrompt, PROMPT_LIBRARY } from "../src/index.js";

describe("Kids 2027 daily plan", () => {
  const year = buildKidsYear(2027);
  it("has one video for every day, all different, none left as filler", () => {
    expect(year).toHaveLength(365);
    expect(new Set(year.map((d) => d.date)).size).toBe(365);
    expect(new Set(year.map((d) => `${d.series}|${d.title}`)).size).toBe(365);
    expect(year.some((d) => d.title.includes("favourites revision"))).toBe(false);
  });
  it("puts festival specials on their day and keeps fixed languages", () => {
    expect(year.find((d) => d.date === "2027-01-15")).toMatchObject({ series: "festival", title: "Makara Sankranti", language: "Telugu" });
    expect(year.find((d) => d.date === "2027-08-25")?.series).toBe("festival");
    for (const d of year) {
      if (d.series === "bamma" || d.series === "rhymes_te") expect(d.language).toBe("Telugu");
      if (d.series === "rhymes_en") expect(d.language).toBe("English");
    }
  });
  it("fills every placeholder and carries the welcome, goodbye and safety rules", () => {
    for (const d of year) {
      const p = kidsDayPrompt(d);
      expect(p, d.date).not.toMatch(/\{\{\w+\}\}/);
      expect(p).toContain("4 to 5 minutes");
      expect(p).toContain("Welcome to Chitti Kathalu TV");
      expect(p).toContain("Never ask children to comment");
    }
    expect(kidsDayPrompt(year[10]!, { language: "Hindi" })).toContain("LANGUAGE: Hindi");
    expect(PROMPT_LIBRARY.filter((p) => p.group === "Kids video series")).toHaveLength(11);
  });
});
