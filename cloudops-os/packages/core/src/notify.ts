/**
 * Works out which WhatsApp messages are due, and what they say. Pure: no I/O, no clock.
 *
 * Business-initiated WhatsApp messages must use templates pre-approved by Meta. Three are used:
 *   daily_briefing  "Your schedule for {{1}}. Shift: {{2}}. Plans: {{3}}. Have a good day."
 *   reminder        "Reminder: {{1}} at {{2}}. You set this reminder in your CloudOps OS workspace."
 *   roster_upload   "Your roster for the week of {{1}} isn't uploaded yet. Upload it in CloudOps OS to keep your shift alerts going."
 * Template parameters may not contain new lines or tabs, so lists are joined with "; ".
 */
import { DEFAULT_TZ, dayInTz } from "./learning.js";
import { shiftWindow } from "./roster.js";

export const WHATSAPP_TEMPLATES = {
  daily_briefing: { params: 3, body: "Your schedule for {{1}}. Shift: {{2}}. Plans: {{3}}. Have a good day." },
  reminder: { params: 2, body: "Reminder: {{1}} at {{2}}. You set this reminder in your CloudOps OS workspace." },
  roster_upload: { params: 1, body: "Your roster for the week of {{1}} isn't uploaded yet. Upload it in CloudOps OS to keep your shift alerts going." },
} as const;
export type TemplateName = keyof typeof WHATSAPP_TEMPLATES;

export interface NotifyPrefs {
  paused?: boolean;
  briefingEnabled?: boolean; briefingTime?: string; briefingFor?: "today" | "tomorrow";
  shiftReminderMinutes?: number; planReminderMinutes?: number;
  rosterNudgeEnabled?: boolean; rosterNudgeDay?: string; rosterNudgeTime?: string;
  timezone?: string;
}
export interface NotifyShift { date: string; status?: string; shift?: string; startTime?: string; endTime?: string; remindBeforeMinutes?: number }
export interface NotifyPlan { id: string; title: string; dueDate?: string; dueTime?: string; remindBeforeMinutes?: number; status?: string; archived?: boolean }

export interface PlannedMessage {
  key: string;
  type: "daily_briefing" | "shift_reminder" | "plan_reminder" | "roster_upload";
  template: TemplateName;
  params: string[];
  text: string;
  fireAt: Date;
}

const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** WhatsApp template parameters: no new lines or tabs, no runs of 4+ spaces, not empty. */
export function cleanParam(s: string, max = 600): string {
  const t = s.replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim();
  return (t.length > max ? `${t.slice(0, max - 1)}…` : t) || "-";
}
export function renderTemplate(name: TemplateName, params: string[]): string {
  return WHATSAPP_TEMPLATES[name].body.replace(/\{\{(\d)\}\}/g, (_, i) => params[Number(i) - 1] ?? "");
}

const addDays = (iso: string, n: number) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);
const dowOf = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
export const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const at = (date: string, hhmm: string, tz: string) => shiftWindow({ date, startTime: hhmm }, tz)!.start;

export function describeShift(s: NotifyShift | undefined): string {
  if (!s) return "Not in your roster";
  const time = s.startTime ? ` ${s.startTime}–${s.endTime ?? "?"}` : "";
  switch (s.status ?? "working") {
    case "working": return `${s.shift ? `${cap(s.shift)} shift` : "Working"}${time}`;
    case "on_call": return `On call${time}`;
    case "week_off": return "Week off";
    case "leave": return "Leave";
    case "holiday": return "Holiday";
    default: return cap(String(s.status));
  }
}

const openPlans = (plans: NotifyPlan[], date: string) => plans
  .filter((p) => p.dueDate === date && p.status !== "done" && !p.archived)
  .sort((a, b) => (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99") || a.title.localeCompare(b.title));

export function describePlans(plans: NotifyPlan[], date: string): string {
  const list = openPlans(plans, date);
  if (!list.length) return "None";
  return list.map((p) => (p.dueTime ? `${p.dueTime} ${p.title}` : p.title)).join("; ");
}

function relativeDay(date: string, fireAt: Date, tz: string) {
  const d = dayInTz(fireAt, tz);
  return date === d ? "today" : date === addDays(d, 1) ? "tomorrow" : dayLabel(date);
}

/** Every message whose send time falls in [from, to]. Sorted by send time. */
export function planNotifications(input: {
  from: Date; to: Date; prefs: NotifyPrefs; shifts: NotifyShift[]; plans: NotifyPlan[];
}): PlannedMessage[] {
  const { from, to, prefs, shifts, plans } = input;
  if (prefs.paused) return [];
  const tz = prefs.timezone || DEFAULT_TZ;
  const out: PlannedMessage[] = [];
  const inRange = (d: Date) => d >= from && d <= to;
  const byDate = new Map(shifts.map((s) => [s.date, s]));
  const firstDay = addDays(dayInTz(from, tz), -1);
  const lastDay = addDays(dayInTz(to, tz), 1);
  const days: string[] = [];
  for (let d = firstDay; d <= lastDay; d = addDays(d, 1)) days.push(d);

  // Daily briefing: today's or tomorrow's shift and plans.
  if (prefs.briefingEnabled ?? true) {
    for (const d of days) {
      const fireAt = at(d, prefs.briefingTime ?? "21:00", tz);
      if (!inRange(fireAt)) continue;
      const subject = (prefs.briefingFor ?? "tomorrow") === "tomorrow" ? addDays(d, 1) : d;
      const params = [dayLabel(subject), describeShift(byDate.get(subject)), describePlans(plans, subject)].map((p) => cleanParam(p));
      out.push({ key: `briefing:${subject}`, type: "daily_briefing", template: "daily_briefing", params, text: renderTemplate("daily_briefing", params), fireAt });
    }
  }

  // Before each shift.
  for (const s of shifts) {
    if (s.date < firstDay || s.date > lastDay || !s.startTime) continue;
    if (!["working", "on_call", undefined].includes(s.status)) continue;
    const minutes = s.remindBeforeMinutes ?? prefs.shiftReminderMinutes ?? 60;
    if (!minutes) continue;
    const start = shiftWindow(s, tz)!.start;
    const fireAt = new Date(start.getTime() - minutes * 60000);
    if (!inRange(fireAt)) continue;
    const what = s.status === "on_call" ? "Your on-call duty" : `Your ${s.shift ? `${s.shift} ` : ""}shift`;
    const params = [cleanParam(`${what} (${s.startTime}–${s.endTime ?? "?"})`), cleanParam(`${s.startTime} ${relativeDay(s.date, fireAt, tz)}`)];
    out.push({ key: `shift:${s.date}:${s.startTime}`, type: "shift_reminder", template: "reminder", params, text: renderTemplate("reminder", params), fireAt });
  }

  // Before each timed plan.
  for (const p of plans) {
    if (!p.dueDate || !p.dueTime || p.status === "done" || p.archived) continue;
    if (p.dueDate < firstDay || p.dueDate > lastDay) continue;
    const minutes = p.remindBeforeMinutes ?? prefs.planReminderMinutes ?? 30;
    if (!minutes) continue;
    const fireAt = new Date(at(p.dueDate, p.dueTime, tz).getTime() - minutes * 60000);
    if (!inRange(fireAt)) continue;
    const params = [cleanParam(p.title, 300), cleanParam(`${p.dueTime} ${relativeDay(p.dueDate, fireAt, tz)}`)];
    out.push({ key: `plan:${p.id}:${p.dueDate}T${p.dueTime}`, type: "plan_reminder", template: "reminder", params, text: renderTemplate("reminder", params), fireAt });
  }

  // Weekly nudge when next week has no roster.
  if (prefs.rosterNudgeEnabled ?? true) {
    const nudgeDow = DOW.indexOf(prefs.rosterNudgeDay ?? "sat");
    for (const d of days) {
      if (dowOf(d) !== nudgeDow) continue;
      const fireAt = at(d, prefs.rosterNudgeTime ?? "18:00", tz);
      if (!inRange(fireAt)) continue;
      const nextMon = addDays(d, ((8 - dowOf(d)) % 7) || 7);
      const nextSun = addDays(nextMon, 6);
      if (shifts.some((s) => s.date >= nextMon && s.date <= nextSun)) continue;
      const params = [cleanParam(`${dayLabel(nextMon)} to ${dayLabel(nextSun)}`)];
      out.push({ key: `roster:${nextMon}`, type: "roster_upload", template: "roster_upload", params, text: renderTemplate("roster_upload", params), fireAt });
    }
  }

  return out.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
}
