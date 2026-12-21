import { describe, expect, it } from "vitest";
import { planNotifications, cleanParam, describeShift, describePlans, renderTemplate } from "../src/notify.js";

// IST = UTC+5:30. 2026-12-11 is a Friday.
const ist = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);
const shifts = [
  { date: "2026-12-11", status: "working", shift: "morning", startTime: "06:00", endTime: "15:00" },
  { date: "2026-12-12", status: "working", shift: "night", startTime: "22:00", endTime: "07:00" },
  { date: "2026-12-13", status: "week_off" },
  { date: "2026-12-14", status: "on_call", startTime: "09:00", endTime: "21:00", remindBeforeMinutes: 0 },
];
const plans = [
  { id: "p1", title: "Gym", dueDate: "2026-12-12", dueTime: "17:30" },
  { id: "p2", title: "Pay electricity bill", dueDate: "2026-12-12" },
  { id: "p3", title: "Done thing", dueDate: "2026-12-12", dueTime: "08:00", status: "done" },
  { id: "p4", title: "Call bank", dueDate: "2026-12-12", dueTime: "10:00", remindBeforeMinutes: 120 },
];

describe("planNotifications", () => {
  it("sends tomorrow's briefing at 21:00 with shift and plans in time order", () => {
    const out = planNotifications({ from: ist("2026-12-11", "20:58"), to: ist("2026-12-11", "21:00"), prefs: {}, shifts, plans });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ key: "briefing:2026-12-12", template: "daily_briefing" });
    expect(out[0]!.params).toEqual(["Sat, 12 Dec", "Night shift 22:00–07:00", "10:00 Call bank; 17:30 Gym; Pay electricity bill"]);
    expect(out[0]!.text).toBe("Your schedule for Sat, 12 Dec. Shift: Night shift 22:00–07:00. Plans: 10:00 Call bank; 17:30 Gym; Pay electricity bill. Have a good day.");
  });

  it("can send the briefing for today in the morning instead", () => {
    const out = planNotifications({ from: ist("2026-12-13", "05:00"), to: ist("2026-12-13", "05:00"), prefs: { briefingTime: "05:00", briefingFor: "today" }, shifts, plans });
    expect(out[0]!.params).toEqual(["Sun, 13 Dec", "Week off", "None"]);
  });

  it("reminds before shifts, using per-day overrides, and skips days off", () => {
    const day = planNotifications({ from: ist("2026-12-11", "00:00"), to: ist("2026-12-15", "00:00"), prefs: { briefingEnabled: false, rosterNudgeEnabled: false, planReminderMinutes: 0 }, shifts, plans });
    // p4 still fires: its own remindBeforeMinutes overrides the global "off".
    expect(day.filter((m) => m.type === "plan_reminder").map((m) => m.key)).toEqual(["plan:p4:2026-12-12T10:00"]);
    const shiftMsgs = day.filter((m) => m.type === "shift_reminder");
    expect(shiftMsgs.map((m) => [m.key, m.fireAt.toISOString()])).toEqual([
      ["shift:2026-12-11:06:00", ist("2026-12-11", "05:00").toISOString()],
      ["shift:2026-12-12:22:00", ist("2026-12-12", "21:00").toISOString()],
    ]);
    expect(shiftMsgs[1]!.text).toBe("Reminder: Your night shift (22:00–07:00) at 22:00 today. You set this reminder in your CloudOps OS workspace.");
  });

  it("reminds before timed plans that aren't done", () => {
    const out = planNotifications({ from: ist("2026-12-12", "00:00"), to: ist("2026-12-12", "23:59"), prefs: { briefingEnabled: false, shiftReminderMinutes: 0, rosterNudgeEnabled: false }, shifts, plans });
    expect(out.map((m) => [m.key, m.fireAt.toISOString()])).toEqual([
      ["plan:p4:2026-12-12T10:00", ist("2026-12-12", "08:00").toISOString()],
      ["plan:p1:2026-12-12T17:30", ist("2026-12-12", "17:00").toISOString()],
    ]);
  });

  it("nudges on Saturday when next week's roster is missing, not when it's there", () => {
    const prefs = { briefingEnabled: false, shiftReminderMinutes: 0, planReminderMinutes: 0 };
    const sat = { from: ist("2026-12-12", "17:59"), to: ist("2026-12-12", "18:01") };
    const thisWeek = shifts.filter((s) => s.date < "2026-12-14");
    const missing = planNotifications({ ...sat, prefs, shifts: thisWeek, plans });
    expect(missing).toHaveLength(1);
    expect(missing[0]).toMatchObject({ key: "roster:2026-12-14", params: ["Mon, 14 Dec to Sun, 20 Dec"] });
    expect(planNotifications({ ...sat, prefs, shifts: [...thisWeek, { date: "2026-12-16", status: "working", shift: "general", startTime: "09:00" }], plans })).toHaveLength(0);
  });

  it("sends nothing when paused, and keys are stable across runs", () => {
    const w = { from: ist("2026-12-10", "00:00"), to: ist("2026-12-16", "00:00"), shifts, plans };
    expect(planNotifications({ ...w, prefs: { paused: true } })).toEqual([]);
    expect(planNotifications({ ...w, prefs: {} }).map((m) => m.key)).toEqual(planNotifications({ ...w, prefs: {} }).map((m) => m.key));
  });
});

describe("message text", () => {
  it("cleans template parameters", () => {
    expect(cleanParam("a\nb\t\tc      d")).toBe("a b c   d");
    expect(cleanParam("   ")).toBe("-");
    expect(cleanParam("x".repeat(10), 5)).toBe("xxxx…");
  });
  it("describes shifts and plans", () => {
    expect(describeShift(undefined)).toBe("Not in your roster");
    expect(describeShift({ date: "x", status: "leave" })).toBe("Leave");
    expect(describeShift({ date: "x", status: "working", startTime: "09:00", endTime: "18:00" })).toBe("Working 09:00–18:00");
    expect(describePlans([], "2026-12-12")).toBe("None");
    expect(renderTemplate("roster_upload", ["Mon"])).toMatch(/^Your roster for the week of Mon isn't/);
  });
});
