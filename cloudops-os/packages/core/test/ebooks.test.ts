import { describe, expect, it } from "vitest";
import { CERT_OUTLINES, ENTITIES, bookStats, claimIssues, ebookPublicIssues, effectivePrice, nextVersion, parseBlocks, parseInline, starterEbook, toPublicProjection } from "../src/index.js";

describe("store wording", () => {
  it("refuses pass guarantees, endorsements and dumps", () => {
    expect(claimIssues("Guaranteed to pass on your first try")).toHaveLength(1);
    expect(claimIssues("Endorsed by AWS")).toHaveLength(1);
    expect(claimIssues("The official AWS guide")).toHaveLength(1);
    expect(claimIssues("Includes real exam questions")).toHaveLength(1);
  });
  it("allows the disclaimers", () => {
    expect(claimIssues("It is not endorsed by AWS and does not guarantee that you will pass any exam.")).toEqual([]);
    expect(claimIssues("None are real exam questions.")).toEqual([]);
  });
});

describe("store rules", () => {
  const base = { visibility: "public", status: "ready", title: "SAA guide", examGuideUrl: "https://aws.amazon.com/x", examCheckedAt: "2026-12-20" };
  it("needs a recent exam check and a ready book", () => {
    expect(ebookPublicIssues(base, new Date("2026-12-25"))).toEqual([]);
    expect(ebookPublicIssues({ ...base, examCheckedAt: "2026-01-01" }, new Date("2026-12-25")).join()).toMatch(/older than/);
    expect(ebookPublicIssues({ ...base, status: "writing" }, new Date("2026-12-25")).join()).toMatch(/Ready or Published/);
    expect(ebookPublicIssues({ ...base, examCheckedAt: undefined }).join()).toMatch(/Confirm you checked/);
  });
});

describe("helpers", () => {
  it("parses the text subset", () => {
    const b = parseBlocks("## Title\n\nPara one\ncontinues.\n\n- a\n- b\n\n1. x\n2. y\n\n```\ncode here\n```");
    expect(b.map((x) => x.type)).toEqual(["h2", "p", "ul", "ol", "code"]);
    expect(parseInline("a **b** `c`").map((r) => r.style)).toEqual(["plain", "bold", "plain", "code"]);
  });
  it("versions and prices", () => {
    expect(nextVersion(undefined)).toBe("0.1.0");
    expect(nextVersion("1.2.3", "major")).toBe("2.0.0");
    expect(nextVersion("1.2.3", "patch")).toBe("1.2.4");
    expect(effectivePrice(999, 20, "2026-12-31", new Date("2026-12-25"))).toBe(799);
    expect(effectivePrice(999, 20, "2026-12-01", new Date("2026-12-25"))).toBe(999);
  });
  it("counts words and questions", () => {
    const s = bookStats([{ title: "a", body: "one two three", status: "final" }, { title: "b", questions: [{ prompt: "q one", options: [{ text: "x" }, { text: "y" }] }] }]);
    expect(s).toMatchObject({ chapters: 2, words: 7, questions: 1, final: 1 });
  });
});

describe("starter books", () => {
  it("builds valid private drafts for all four exams", () => {
    for (const o of CERT_OUTLINES) {
      const { ebook, chapters } = starterEbook(o, "2026-12-25");
      expect(ENTITIES.Ebook.schema.safeParse(ebook).success).toBe(true);
      for (const c of chapters) expect(ENTITIES.EbookChapter.schema.safeParse({ ...c, ebookId: "e" }).success, c.title).toBe(true);
      expect(chapters.length).toBe(o.domains.length + 5);
      expect(o.domains.reduce((a, [, w]) => a + w, 0)).toBe(100);
      // The intro with its disclaimer passes the store wording check.
      expect(claimIssues(chapters[0]!.body)).toEqual([]);
    }
  });
  it("keeps prices public but drafts and releases private", () => {
    const { ebook } = starterEbook(CERT_OUTLINES[0]!, "2026-12-25");
    const out = toPublicProjection(ENTITIES.Ebook, { id: "e", ...ebook, status: "ready", priceInr: 499, notes: "n", visibility: "public", visibilityApprovedAt: "x" } as never)!;
    expect(out.priceInr).toBe(499);
    expect(out).not.toHaveProperty("notes");
    expect(out).not.toHaveProperty("status");
    expect(ENTITIES.EbookRelease.publicFields).toHaveLength(0);
  });
});

describe("teaching content redaction", () => {
  const pub = { visibility: "public", visibilityApprovedAt: "x" };
  it("keeps example IPs and ARNs without account IDs, still hides account IDs", () => {
    const out = toPublicProjection(ENTITIES.AcademyLesson, { id: "l", slug: "x", title: "X", domain: "aws", service: "EC2", sections: [{ title: "t", body: "IMDS at 169.254.169.254; arn:aws:s3:::demo-bucket; account 123456789012" }], ...pub } as never)!;
    const body = JSON.stringify(out);
    expect(body).toContain("169.254.169.254");
    expect(body).toContain("arn:aws:s3:::demo-bucket");
    expect(body).toContain("[redacted-account]");
  });
  it("links sample chapters to their book", () => {
    const out = toPublicProjection(ENTITIES.EbookChapter, { id: "c", ebookId: "8ca10ba1-db67-41fa-b28a-4f04c3f669a0", title: "Ch", ...pub } as never)!;
    expect(out.ebookId).toBe("8ca10ba1-db67-41fa-b28a-4f04c3f669a0");
  });
  it("still redacts IPs in non-teaching records", () => {
    const out = toPublicProjection(ENTITIES.Project, { id: "p", slug: "p", title: "P", tagline: "host 10.1.2.3", ...pub } as never)!;
    expect(JSON.stringify(out)).toContain("[redacted-ip]");
  });
});

import { PROMPT_GROUPS, PROMPT_LIBRARY, promptLibraryMarkdown } from "../src/index.js";
describe("prompt library", () => {
  it("has unique keys, valid categories and a group for every prompt", () => {
    expect(new Set(PROMPT_LIBRARY.map((p) => p.key)).size).toBe(PROMPT_LIBRARY.length);
    for (const p of PROMPT_LIBRARY) {
      expect(ENTITIES.PromptTemplate.schema.safeParse({ key: p.key, title: p.title, category: p.category, body: p.body }).success, p.key).toBe(true);
      expect(PROMPT_GROUPS).toContain(p.group as never);
    }
    expect(promptLibraryMarkdown()).toContain("## Weekly plan");
  });
});
