import { describe, expect, it } from "vitest";
import { parseRosterCsv, parseRosterDate, parseRosterTime, nextShift, shiftHours, rosterMonthSummary, shiftWindow, ROSTER_CSV_TEMPLATE } from "../src/roster.js";

describe("roster dates and times", () => {
  it("reads common date formats, day before month", () => {
    expect(parseRosterDate("2026-12-14")).toBe("2026-12-14");
    expect(parseRosterDate("14-12-2026")).toBe("2026-12-14");
    expect(parseRosterDate("14/12/26")).toBe("2026-12-14");
    expect(parseRosterDate("4.1.2027")).toBe("2027-01-04");
    expect(parseRosterDate("14-Dec-2026")).toBe("2026-12-14");
    expect(parseRosterDate("14 December 2026")).toBe("2026-12-14");
    expect(parseRosterDate("31-02-2026")).toBeNull();
    expect(parseRosterDate("tomorrow")).toBeNull();
  });
  it("reads common time formats", () => {
    expect(parseRosterTime("06:00")).toBe("06:00");
    expect(parseRosterTime("6:30")).toBe("06:30");
    expect(parseRosterTime("2200")).toBe("22:00");
    expect(parseRosterTime("6pm")).toBe("18:00");
    expect(parseRosterTime("12:15 AM")).toBe("00:15");
    expect(parseRosterTime("25:00")).toBeNull();
    expect(parseRosterTime("13pm")).toBeNull();
  });
});

describe("parseRosterCsv", () => {
  it("parses the template, filling default times and status codes", () => {
    const { rows, errors } = parseRosterCsv(ROSTER_CSV_TEMPLATE);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(7);
    expect(rows[3]).toMatchObject({ date: "2026-12-17", status: "working", shift: "general", startTime: "09:00", endTime: "18:00" });
    expect(rows[4]).toMatchObject({ status: "on_call" });
    expect(rows[5]).toEqual({ line: 7, date: "2026-12-19", status: "week_off" });
  });
  it("handles quotes, a Status column, BOM, CRLF and duplicate dates (last wins)", () => {
    const csv = '﻿Date;Shift;Status;Start Time\r\n"14-12-2026";M;;\r\n15-12-2026;;Leave;\r\n14-12-2026;Night;;\r\n';
    const { rows, errors } = parseRosterCsv(csv);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { line: 4, date: "2026-12-14", status: "working", shift: "night", startTime: "22:00", endTime: "07:00" },
      { line: 3, date: "2026-12-15", status: "leave" },
    ]);
  });
  it("reports bad rows by line and keeps the good ones", () => {
    const { rows, errors } = parseRosterCsv("Date,Shift,Start\n2026-12-14,Morning,\nnot-a-date,Morning,\n2026-12-15,Brunch,\n2026-12-16,,\n2026-12-17,Morning,99:00");
    expect(rows.map((r) => r.date)).toEqual(["2026-12-14"]);
    expect(errors.map((e) => e.line)).toEqual([3, 4, 5, 6]);
    expect(errors[1].message).toMatch(/Unknown shift/);
    expect(errors[2].message).toMatch(/needs a shift name or a start time/);
  });
  it("needs a header with a Date column", () => {
    expect(parseRosterCsv("2026-12-14,Morning").errors[0].message).toMatch(/header/);
    expect(parseRosterCsv("   \n").errors[0].message).toMatch(/empty/);
  });
});

describe("shift timing", () => {
  it("runs night shifts past midnight in IST", () => {
    const w = shiftWindow({ date: "2026-12-14", startTime: "22:00", endTime: "07:00" })!;
    expect(w.start.toISOString()).toBe("2026-12-14T16:30:00.000Z");
    expect(w.end.toISOString()).toBe("2026-12-15T01:30:00.000Z");
    expect(shiftHours({ date: "2026-12-14", startTime: "22:00", endTime: "07:00" })).toBe(9);
    expect(shiftHours({ date: "2026-12-14", status: "leave" })).toBe(0);
  });
  it("finds the shift in progress, else the next one, skipping days off", () => {
    const shifts = [
      { id: "a", date: "2026-12-14", status: "working", startTime: "22:00", endTime: "07:00" },
      { id: "b", date: "2026-12-15", status: "week_off" },
      { id: "c", date: "2026-12-16", status: "working", startTime: "06:00", endTime: "15:00" },
    ];
    const during = nextShift(shifts, new Date("2026-12-15T00:00:00Z"))!; // 05:30 IST on the 15th
    expect(during.shift.id).toBe("a");
    expect(during.inProgress).toBe(true);
    const after = nextShift(shifts, new Date("2026-12-15T03:00:00Z"))!;
    expect(after.shift.id).toBe("c");
    expect(after.inProgress).toBe(false);
    expect(nextShift(shifts, new Date("2026-12-17T00:00:00Z"))).toBeNull();
  });
  it("summarises a month", () => {
    const { rows } = parseRosterCsv(ROSTER_CSV_TEMPLATE);
    expect(rosterMonthSummary(rows, "2026-12")).toEqual({ working: 4, onCall: 1, leave: 0, holiday: 0, weekOff: 2, nights: 1, hours: 36 });
  });
});
