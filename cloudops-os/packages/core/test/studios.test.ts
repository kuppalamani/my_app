import { describe, expect, it } from "vitest";
import { checkPost, parseHashtags, characterRightsIssue, famousCharacterMatch, stageBlockers, seedPromptTemplates, seedSocialAccounts, ENTITIES } from "../src/index.js";

describe("social posts", () => {
  it("parses hashtags", () => {
    expect(parseHashtags("#AWS, devops  #SRE #aws ##k8s bad-tag")).toEqual(["AWS", "devops", "SRE", "aws", "k8s"]);
  });
  it("enforces platform limits and readiness", () => {
    expect(checkPost({ platform: "instagram", caption: "x".repeat(2201), status: "draft" })[0]!.message).toMatch(/2,200/);
    expect(checkPost({ platform: "instagram", caption: "hi", hashtags: Array.from({ length: 31 }, (_, i) => `t${i}`) }).some((c) => c.level === "error")).toBe(true);
    expect(checkPost({ platform: "linkedin", caption: "hi", hashtags: ["a", "b", "c", "d", "e", "f"] })).toEqual([{ level: "warn", message: expect.stringMatching(/6 hashtags/) }]);
    expect(checkPost({ platform: "linkedin", caption: "", status: "approved", accountId: "a" }).map((c) => c.message)).toContain("Write the caption before moving past draft.");
    expect(checkPost({ platform: "linkedin", caption: "ok", status: "scheduled", accountId: "a" }).map((c) => c.message)).toContain("Pick a date and time to schedule it.");
    expect(checkPost({ platform: "linkedin", caption: "ok", status: "published", accountId: "a", publishedAt: "2026-12-20T10:00:00.000Z" })).toEqual([]);
  });
  it("blocks invalid posts on the server", () => {
    expect(ENTITIES.SocialPost.validate!({ platform: "linkedin", caption: "", status: "scheduled" })).toMatch(/caption/);
    expect(ENTITIES.SocialPost.validate!({ platform: "linkedin", caption: "hello", status: "draft" })).toBeNull();
  });
});

describe("creator rights and compliance", () => {
  it("spots famous characters", () => {
    expect(famousCharacterMatch("Peppa Pig")).toBe("peppa");
    expect(famousCharacterMatch("Captain Spider-Man jr")).toBe("spider-man");
    expect(famousCharacterMatch("Pip the Pangolin")).toBeNull();
  });
  it("requires rights proof for famous or licensed characters", () => {
    expect(characterRightsIssue({ name: "Pip", rights: "original" })).toBeNull();
    expect(characterRightsIssue({ name: "Bluey", rights: "original" })).toMatch(/well-known/);
    expect(characterRightsIssue({ name: "Bluey", rights: "licensed", rightsConfirmed: true })).toMatch(/Note where/);
    expect(characterRightsIssue({ name: "Bluey", rights: "licensed", rightsConfirmed: true, rightsEvidence: "Licence 2026-04, signed PDF in Drive" })).toBeNull();
    expect(ENTITIES.Character.validate!({ name: "Elsa", rights: "original" })).toMatch(/well-known/);
    expect(ENTITIES.Character.validate!({ name: "Pip", rights: "rights_not_confirmed" })).toBeNull();
  });
  it("blocks approval until compliance passes and rights are clean", () => {
    const done = { status: "done", checklist: [{ done: true }, { done: true }] };
    expect(stageBlockers("script", { madeForKids: true, characters: [] })).toEqual([]);
    expect(stageBlockers("approval", { madeForKids: true, characters: [] })).toEqual(["Finish the kids-content compliance checklist first."]);
    expect(stageBlockers("approval", { madeForKids: true, characters: [], compliance: { status: "todo", checklist: [{ done: true }, { done: false }] } })).toEqual(["Finish the kids-content compliance checklist first (1 item left)."]);
    expect(stageBlockers("approval", { madeForKids: true, characters: [], compliance: { status: "todo", checklist: [{ done: true }] } })).toEqual(["Mark the compliance review done first."]);
    expect(stageBlockers("approval", { madeForKids: true, characters: [], compliance: { status: "done", checklist: [{ done: true }] } })).toEqual([]);
    expect(stageBlockers("approval", { madeForKids: true, compliance: { status: "done", checklist: [{ done: true }, { done: false }] }, characters: [] })).toHaveLength(1);
    expect(stageBlockers("published", { madeForKids: true, compliance: done, characters: [{ name: "Pip", rights: "rights_not_confirmed" }] })[0]).toMatch(/Pip/);
    expect(stageBlockers("approval", { madeForKids: true, compliance: done, characters: [{ name: "Pip", rights: "original" }] })).toEqual([]);
  });
});

describe("seeds", () => {
  it("are valid records", () => {
    expect(seedPromptTemplates).toHaveLength(26);
    for (const t of seedPromptTemplates) ENTITIES.PromptTemplate.schema.parse(t);
    expect(seedPromptTemplates.find((t) => t.key === "script")!.variables).toEqual(["minutes", "outline", "age_group"]);
    for (const a of seedSocialAccounts) ENTITIES.SocialAccount.schema.parse(a);
  });
});
