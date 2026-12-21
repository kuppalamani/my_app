import { describe, expect, it } from "vitest";
import { scanPublicText, slugify, projectReadiness, ENTITIES } from "../src/index.js";

describe("scanPublicText", () => {
  it("blocks keys, secrets and account-scoped ARNs", () => {
    const f = scanPublicText({ caseStudy: { security: "Used AKIAABCDEFGHIJKLMNOP once. password: hunter22x. Role arn:aws:iam::123456789012:role/Ops" } });
    expect(f.filter((x) => x.severity === "block").map((x) => x.kind)).toEqual(["aws_key", "password", "arn_account"]);
    expect(f.find((x) => x.kind === "arn_account")!.field).toBe("caseStudy.security");
  });
  it("warns on emails, IPs, 12-digit numbers, internal hosts and listed words", () => {
    const f = scanPublicText({ tagline: "Reach ops@example.com at 10.0.4.12 on db1.corp, account 123456789012, for Contoso" }, undefined, ["contoso"]);
    expect(f.map((x) => [x.kind, x.severity])).toEqual([["account_id", "warn"], ["ip", "warn"], ["email", "warn"], ["internal_host", "warn"], ["term", "warn"]]);
  });
  it("passes ordinary case-study text", () => {
    expect(scanPublicText({ caseStudy: { architecture: "EventBridge triggers a Lambda that writes to DynamoDB; costs about $3 a month at 99.9% uptime." } })).toEqual([]);
  });
});

describe("project guard", () => {
  const def = ENTITIES.Project;
  it("refuses a public project that contains a key, allows it when private", () => {
    const rec = { visibility: "public", title: "X", tagline: "Y", caseStudy: { security: "key AKIAABCDEFGHIJKLMNOP" } };
    expect(def.validate!(rec)).toMatch(/AWS access key in caseStudy.security/);
    expect(def.validate!({ ...rec, visibility: "private" })).toBeNull();
    expect(def.validate!({ ...rec, caseStudy: { security: "IAM roles only" } })).toBeNull();
  });
});

describe("helpers", () => {
  it("slugifies titles", () => {
    expect(slugify("ADP API Calls — Monitoring Dashboard!")).toBe("adp-api-calls-monitoring-dashboard");
    expect(slugify("Café Ops")).toBe("cafe-ops");
    expect(slugify("!!!")).toBe("project");
  });
  it("reports readiness", () => {
    expect(projectReadiness({ tagline: "", caseStudy: { problem: "p" } })).toEqual({ filled: 1, total: 11, missing: ["tagline", "architecture", "outcome"], ready: false });
    expect(projectReadiness({ tagline: "t", caseStudy: { problem: "p", architecture: "a", outcome: "o", context: " " } }).ready).toBe(true);
  });
});

describe("profile privacy", () => {
  it("never publishes the never-publish list", () => {
    expect(ENTITIES.Profile.publicFields).not.toContain("neverPublishTerms");
  });
});
