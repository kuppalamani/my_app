import { describe, it, expect } from "vitest";
import { summarizeCosts, shortServiceName, sampleCostSnapshot, ENTITIES } from "../src/index.js";

const day = (date: string, services: Record<string, number>) => ({ date, services });

describe("summarizeCosts", () => {
  const snap = {
    takenAt: "2026-12-20T05:00:00Z",
    daily: [
      day("2026-11-01", { "AWS Lambda": 1, "Amazon Simple Storage Service": 1 }),
      day("2026-11-02", { "AWS Lambda": 1, "Amazon Simple Storage Service": 1 }),
      day("2026-11-03", { "AWS Lambda": 1 }),
      day("2026-11-30", { "AWS Lambda": 1 }),
      day("2026-12-01", { "AWS Lambda": 2, "Amazon Simple Storage Service": 1 }),
      day("2026-12-02", { "AWS Lambda": 2, "Amazon Simple Storage Service": 1 }),
    ],
    monthly: [
      { month: "2026-11", services: { "AWS Lambda": 10, "Amazon Simple Storage Service": 2 } },
      { month: "2026-12", services: { "AWS Lambda": 4, "Amazon Simple Storage Service": 2 } },
    ],
    forecast: null,
  };

  it("compares month to date with the same days last month", () => {
    const s = summarizeCosts(snap, null, "2026-12-03");
    expect(s.daysSoFar).toBe(2);
    expect(s.mtd).toBe(6);
    expect(s.prevSamePeriod).toBe(4);
    expect(s.change).toBeCloseTo(0.5);
    expect(s.lastMonthTotal).toBe(12);
    expect(s.forecast).toBe(93); // 6 / 2 days × 31
    expect(s.forecastSource).toBe("trend");
  });

  it("lists every service with its own month-to-date and change, biggest first", () => {
    const s = summarizeCosts(snap, null, "2026-12-03");
    expect(s.services.map((r) => r.service)).toEqual(["AWS Lambda", "Amazon Simple Storage Service"]);
    expect(s.services[0]).toMatchObject({ mtd: 4, prevSamePeriod: 2, change: 1, lastMonth: 10, daily: [2, 2] });
    expect(s.services[1]!.share).toBeCloseTo(2 / 6);
  });

  it("uses the AWS forecast for the rest of the month when present, and budget thresholds", () => {
    const s = summarizeCosts({ ...snap, forecast: 20 }, { monthlyLimitUsd: 10, alertThresholdsPct: [50, 80, 100] }, "2026-12-03");
    expect(s.forecast).toBe(26);
    expect(s.forecastSource).toBe("aws");
    expect(s.budget).toMatchObject({ limit: 10, crossed: [50] });
    expect(s.budget!.forecastPct).toBeCloseTo(2.6);
  });

  it("flags a service whose latest day is at least double its usual and 0.50 above it", () => {
    const daily = Array.from({ length: 8 }, (_, i) => day(`2026-12-0${i + 1}`, { "Amazon Virtual Private Cloud": i === 7 ? 1.2 : 0.1, "AWS Lambda": i === 7 ? 0.3 : 0.1 }));
    const s = summarizeCosts({ takenAt: "x", daily, monthly: [] }, null, "2026-12-09");
    expect(s.spikes).toEqual([{ service: "Amazon Virtual Private Cloud", date: "2026-12-08", amount: 1.2, usual: 0.1 }]);
  });

  it("handles an empty snapshot", () => {
    const s = summarizeCosts({ takenAt: "x", daily: [], monthly: [] }, { monthlyLimitUsd: 5 }, "2026-12-01");
    expect(s).toMatchObject({ mtd: 0, forecast: 0, change: null, services: [], spikes: [] });
  });
});

describe("helpers", () => {
  it("shortens AWS service names", () => {
    expect(shortServiceName("Amazon Elastic Compute Cloud - Compute")).toBe("EC2 - Compute");
    expect(shortServiceName("Amazon Bedrock")).toBe("Bedrock");
  });
  it("builds a valid, clearly marked sample snapshot", () => {
    const s = sampleCostSnapshot("2026-12-20");
    expect(s.isSampleData).toBe(true);
    expect(ENTITIES.CostSnapshot.schema.safeParse(s).success).toBe(true);
    expect(summarizeCosts(s, null, "2026-12-20").spikes[0]?.service).toBe("Amazon Virtual Private Cloud");
  });
});
