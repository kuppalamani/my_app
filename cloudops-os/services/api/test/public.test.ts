import { afterEach, describe, expect, it } from "vitest";
import { clientIp, fromTrustedEdge } from "../src/handlers/public.js";

const ev = (headers: Record<string, string>) => ({ headers, requestContext: { http: { sourceIp: "130.176.1.1" } } }) as any;

describe("clientIp", () => {
  it("prefers the CloudFront viewer address", () => expect(clientIp(ev({ "cloudfront-viewer-address": "203.0.113.9:51544" }))).toBe("203.0.113.9"));
  it("handles IPv6 viewer addresses", () => expect(clientIp(ev({ "cloudfront-viewer-address": "2001:db8::1:443" }))).toBe("2001:db8::1"));
  it("falls back to the source IP", () => expect(clientIp(ev({}))).toBe("130.176.1.1"));
});

describe("fromTrustedEdge", () => {
  afterEach(() => { delete process.env.ORIGIN_VERIFY_SECRET; });
  it("rejects requests that bypass CloudFront", () => {
    process.env.ORIGIN_VERIFY_SECRET = "s3cret-value";
    expect(fromTrustedEdge(ev({}))).toBe(false);
    expect(fromTrustedEdge(ev({ "x-origin-verify": "wrong-value!" }))).toBe(false);
    expect(fromTrustedEdge(ev({ "x-origin-verify": "s3cret-value" }))).toBe(true);
  });
});
