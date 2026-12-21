import { describe, expect, it } from "vitest";
import { ENTITIES, toPublicProjection, redactString } from "../src/index.js";

const approved = "2026-01-01T00:00:00.000Z";

describe("toPublicProjection", () => {
  it("returns null for private records", () => {
    expect(toPublicProjection(ENTITIES.Achievement, { id: "1", visibility: "private", visibilityApprovedAt: approved, title: "x" })).toBeNull();
  });

  it("returns null when visibility was set but never approved", () => {
    expect(toPublicProjection(ENTITIES.Achievement, { id: "1", visibility: "public", visibilityApprovedAt: null, title: "x" })).toBeNull();
  });

  it("returns null for archived or deleted records", () => {
    expect(toPublicProjection(ENTITIES.Project, { id: "1", visibility: "public", visibilityApprovedAt: approved, archived: true })).toBeNull();
    expect(toPublicProjection(ENTITIES.Project, { id: "1", visibility: "public", visibilityApprovedAt: approved, deletedAt: approved })).toBeNull();
  });

  it("never publishes entities that are private by design, even if visibility says public", () => {
    for (const name of ["RosterShift", "AwsAccount", "SocialAccount", "CostRecord", "NotificationPreference", "Reminder", "InterviewQuestion"] as const) {
      expect(toPublicProjection(ENTITIES[name], { id: "1", visibility: "public", visibilityApprovedAt: approved, accountId: "123456789012" })).toBeNull();
    }
  });

  it("copies only allowlisted fields", () => {
    const out = toPublicProjection(ENTITIES.InterviewExperience, {
      id: "i1", visibility: "public_sanitized", visibilityApprovedAt: approved,
      company: "Acme", interviewer: "Jane", feedback: "weak on BGP", result: "rejected",
      role: "SRE", type: "sre", topics: ["SLOs"], lessonsLearned: "Practice error budgets",
    });
    expect(out).toEqual({ id: "i1", entity: "InterviewExperience", role: "SRE", type: "sre", topics: ["SLOs"], lessonsLearned: "Practice error budgets" });
  });

  it("drops exact metric values for sanitized achievements", () => {
    const out = toPublicProjection(ENTITIES.Achievement, {
      id: "a1", visibility: "public_sanitized", visibilityApprovedAt: approved,
      title: "Cut API calls", metricValue: "412,903 calls/day", sanitizedValue: "~40% fewer calls", date: "2026-02-01",
    });
    expect(out).not.toHaveProperty("metricValue");
    expect(out?.sanitizedValue).toBe("~40% fewer calls");
  });

  it("redacts identifiers and denylisted customer names in nested content", () => {
    const out = toPublicProjection(
      ENTITIES.Project,
      {
        id: "p1", visibility: "public", visibilityApprovedAt: approved, title: "Dashboard",
        caseStudy: { problem: "Contoso tenant id: t-8812 on account 123456789012 at 10.0.0.12, mail ops@contoso.com" },
      },
      { denylist: ["Contoso"] },
    ) as { caseStudy: { problem: string } };
    expect(out.caseStudy.problem).not.toMatch(/Contoso|123456789012|10\.0\.0\.12|t-8812|ops@/i);
  });

  it("keeps the owner's public contact email", () => {
    const out = toPublicProjection(ENTITIES.Profile, {
      id: "me", visibility: "public", visibilityApprovedAt: approved, fullName: "Manikanta Kuppala", publicEmail: "hello@example.dev",
    });
    expect(out?.publicEmail).toBe("hello@example.dev");
  });
});

describe("redactString", () => {
  it("redacts ARNs and access key ids", () => {
    expect(redactString("arn:aws:iam::123456789012:role/x AKIAABCDEFGHIJKLMNOP")).toBe("[redacted-arn] [redacted-key]");
  });
});
