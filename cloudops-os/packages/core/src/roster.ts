/**
 * Shift roster helpers: CSV parsing, next-shift lookup and month summaries.
 * Times are wall-clock times in the owner's time zone (IST by default).
 */
import { DEFAULT_TZ, dayInTz } from "./learning.js";

export type ShiftKind = "morning" | "afternoon" | "evening" | "night" | "general";
export type ShiftStatus = "working" | "leave" | "holiday" | "on_call" | "week_off";

export interface RosterRow {
  date: string;
  status: ShiftStatus;
  shift?: ShiftKind;
  startTime?: string;
  endTime?: string;
}

/** Times used when a CSV names a shift but gives no times. Edit any day afterwards. */
export const SHIFT_DEFAULTS: Record<ShiftKind, { startTime: string; endTime: string }> = {
  morning: { startTime: "06:00", endTime: "15:00" },
  afternoon: { startTime: "14:00", endTime: "23:00" },
  evening: { startTime: "17:00", endTime: "02:00" },
  night: { startTime: "22:00", endTime: "07:00" },
  general: { startTime: "09:00", endTime: "18:00" },
};

export const MAX_ROSTER_ROWS = 400;

const SHIFT_WORDS: Record<string, ShiftKind> = {
  m: "morning", morning: "morning", am: "morning", s1: "morning", first: "morning",
  a: "afternoon", afternoon: "afternoon", pm: "afternoon", s2: "afternoon", second: "afternoon", mid: "afternoon",
  e: "evening", evening: "evening",
  n: "night", night: "night", s3: "night", third: "night", graveyard: "night",
  g: "general", general: "general", day: "general", gen: "general", regular: "general",
};
const STATUS_WORDS: Record<string, ShiftStatus> = {
  working: "working", work: "working", w: "working", present: "working", on: "working",
  leave: "leave", l: "leave", pl: "leave", cl: "leave", sl: "leave", el: "leave", vacation: "leave",
  holiday: "holiday", h: "holiday", ph: "holiday", "public holiday": "holiday",
  oncall: "on_call", "on call": "on_call", "on-call": "on_call", on_call: "on_call", oc: "on_call", standby: "on_call",
  weekoff: "week_off", "week off": "week_off", "week-off": "week_off", week_off: "week_off", wo: "week_off", off: "week_off", rest: "week_off",
};
const HEADERS: Record<string, keyof RosterRow> = {
  date: "date", day: "date", "shift date": "date",
  shift: "shift", "shift type": "shift", type: "shift", code: "shift",
  status: "status", attendance: "status",
  start: "startTime", "start time": "startTime", from: "startTime", "in time": "startTime",
  end: "endTime", "end time": "endTime", to: "endTime", "out time": "endTime",
};
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Splits one CSV line, honouring double-quoted cells. */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === "," || c === ";" || c === "\t") { out.push(cur.trim()); cur = ""; }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}

const valid = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Accepts 2026-12-14, 14-12-2026, 14/12/2026, 14.12.2026, 14-Dec-2026, 14 Dec 2026. Day comes before month. */
export function parseRosterDate(raw: string): string | null {
  const s = raw.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) { const [y, mo, d] = [+m[1]!, +m[2]!, +m[3]!]; return valid(y, mo, d) ? iso(y, mo, d) : null; }
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s);
  if (m) { const y = m[3]!.length === 2 ? 2000 + +m[3]! : +m[3]!; const [d, mo] = [+m[1]!, +m[2]!]; return valid(y, mo, d) ? iso(y, mo, d) : null; }
  m = /^(\d{1,2})[-\s/]([a-z]{3})[a-z]*[-\s/,]+(\d{2}|\d{4})$/i.exec(s);
  if (m) {
    const mo = MONTHS.indexOf(m[2]!.toLowerCase()) + 1;
    const y = m[3]!.length === 2 ? 2000 + +m[3]! : +m[3]!;
    return mo > 0 && valid(y, mo, +m[1]!) ? iso(y, mo, +m[1]!) : null;
  }
  return null;
}

/** Accepts 06:00, 6:00, 0600, 6am, 6:30 PM. */
export function parseRosterTime(raw: string): string | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, "");
  const m = /^(\d{1,2})(?::?(\d{2}))?(am|pm)?$/.exec(s);
  if (!m) return null;
  let h = +m[1]!;
  const min = m[2]! ? +m[2]! : 0;
  if (m[3]!) { if (h < 1 || h > 12) return null; h = (h % 12) + (m[3]! === "pm" ? 12 : 0); }
  if (h > 23 || min > 59 || (!m[2]! && !m[3]! && m[1]!.length > 2)) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

export interface RosterParseResult {
  rows: Array<RosterRow & { line: number }>;
  errors: Array<{ line: number; message: string }>;
}

/**
 * Parses a roster CSV. Needs a header row with a Date column; Shift, Status, Start and End are optional.
 * A shift cell may also hold a status code (WO, L, H, OC). Later rows for the same date replace earlier ones.
 */
export function parseRosterCsv(text: string): RosterParseResult {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const errors: RosterParseResult["errors"] = [];
  const headerIdx = lines.findIndex((l) => l.trim() !== "");
  if (headerIdx < 0) return { rows: [], errors: [{ line: 1, message: "The file is empty." }] };

  const header = splitCsvLine(lines[headerIdx]!).map((h) => HEADERS[h.toLowerCase().replace(/[_]+/g, " ").trim()]);
  if (!header.includes("date")) return { rows: [], errors: [{ line: headerIdx + 1, message: "The first row must be a header with a Date column, for example: Date,Shift,Start,End" }] };

  const byDate = new Map<string, RosterRow & { line: number }>();
  let count = 0;
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const text = lines[i] ?? "";
    if (!text.trim()) continue;
    const line = i + 1;
    if (++count > MAX_ROSTER_ROWS) { errors.push({ line, message: `Only ${MAX_ROSTER_ROWS} rows can be imported at once. Split the file.` }); break; }
    const cells = splitCsvLine(text);
    const get = (k: keyof RosterRow) => { const j = header.indexOf(k); return j >= 0 ? (cells[j] ?? "").trim() : ""; };

    const date = parseRosterDate(get("date"));
    if (!date) { errors.push({ line, message: `“${get("date") || "(blank)"}” isn't a date. Use 2026-12-14 or 14-12-2026.` }); continue; }

    const shiftRaw = get("shift").toLowerCase();
    const statusRaw = get("status").toLowerCase();
    let shift: ShiftKind | undefined;
    let status: ShiftStatus | undefined;
    if (shiftRaw) {
      if (SHIFT_WORDS[shiftRaw]) shift = SHIFT_WORDS[shiftRaw];
      else if (STATUS_WORDS[shiftRaw]) status = STATUS_WORDS[shiftRaw];
      else { errors.push({ line, message: `Unknown shift “${get("shift")}”. Use Morning, Afternoon, Evening, Night, General, WO, L, H or OC.` }); continue; }
    }
    if (statusRaw) {
      if (!STATUS_WORDS[statusRaw]) { errors.push({ line, message: `Unknown status “${get("status")}”. Use Working, Leave, Holiday, On call or Week off.` }); continue; }
      status = STATUS_WORDS[statusRaw];
    }
    status ??= "working";

    const row: RosterRow & { line: number } = { line, date, status };
    if (status === "working" || status === "on_call") {
      const startRaw = get("startTime"), endRaw = get("endTime");
      const start = startRaw ? parseRosterTime(startRaw) : null;
      const end = endRaw ? parseRosterTime(endRaw) : null;
      if (startRaw && !start) { errors.push({ line, message: `Start time “${startRaw}” isn't a time. Use 06:00.` }); continue; }
      if (endRaw && !end) { errors.push({ line, message: `End time “${endRaw}” isn't a time. Use 15:00.` }); continue; }
      if (status === "working" && !shift && !start) { errors.push({ line, message: "A working day needs a shift name or a start time." }); continue; }
      if (shift) row.shift = shift;
      const def = shift ? SHIFT_DEFAULTS[shift] : undefined;
      const s = start ?? def?.startTime, e = end ?? def?.endTime;
      if (s) row.startTime = s;
      if (e) row.endTime = e;
    }
    byDate.set(date, row);
  }
  const rows = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { rows, errors };
}

/** Offset of a zone at a moment, in minutes (IST = 330). */
function tzOffsetMinutes(at: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    .formatToParts(at).reduce<Record<string, number>>((o, p) => ((o[p.type] = Number(p.value)), o), {});
  const asUtc = Date.UTC(parts.year ?? 0, (parts.month ?? 1) - 1, parts.day ?? 1, parts.hour ?? 0, parts.minute ?? 0);
  return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/** Start and end instants of a shift. An end at or before the start runs past midnight. */
export function shiftWindow(s: { date: string; startTime?: string; endTime?: string }, tz = DEFAULT_TZ): { start: Date; end: Date } | null {
  if (!s.startTime) return null;
  const [y = 0, mo = 1, d = 1] = s.date.split("-").map(Number);
  const toInstant = (dayShift: number, hhmm: string) => {
    const [h = 0, m = 0] = hhmm.split(":").map(Number);
    const naive = Date.UTC(y, mo - 1, d + dayShift, h, m);
    return new Date(naive - tzOffsetMinutes(new Date(naive), tz) * 60000);
  };
  const start = toInstant(0, s.startTime);
  let end = s.endTime ? toInstant(0, s.endTime) : new Date(start.getTime() + 9 * 3600000);
  if (end <= start) end = toInstant(1, s.endTime!);
  return { start, end };
}

export function shiftHours(s: { date: string; startTime?: string; endTime?: string; status?: string }): number {
  if (s.status && s.status !== "working") return 0;
  const w = shiftWindow(s, "UTC");
  return w ? Math.round(((w.end.getTime() - w.start.getTime()) / 3600000) * 10) / 10 : 0;
}

/** The shift in progress, or the next one to start. Only working and on-call days with times count. */
export function nextShift<T extends { date: string; status?: string; startTime?: string; endTime?: string }>(
  shifts: T[], now: Date, tz = DEFAULT_TZ,
): { shift: T; start: Date; end: Date; inProgress: boolean } | null {
  const yesterday = dayInTz(new Date(now.getTime() - 86400000), tz);
  let best: { shift: T; start: Date; end: Date; inProgress: boolean } | null = null;
  for (const s of shifts) {
    if (s.date < yesterday || !["working", "on_call", undefined].includes(s.status)) continue;
    const w = shiftWindow(s, tz);
    if (!w || w.end <= now) continue;
    if (!best || w.start < best.start) best = { shift: s, ...w, inProgress: w.start <= now };
  }
  return best;
}

export interface MonthSummary { working: number; onCall: number; leave: number; holiday: number; weekOff: number; nights: number; hours: number }

/** Counts for one month, month given as "2026-12". */
export function rosterMonthSummary(shifts: Array<{ date: string; status?: string; shift?: string; startTime?: string; endTime?: string }>, month: string): MonthSummary {
  const out: MonthSummary = { working: 0, onCall: 0, leave: 0, holiday: 0, weekOff: 0, nights: 0, hours: 0 };
  for (const s of shifts) {
    if (!s.date.startsWith(month)) continue;
    const st = s.status ?? "working";
    if (st === "working") { out.working++; out.hours += shiftHours(s); if (s.shift === "night") out.nights++; }
    else if (st === "on_call") out.onCall++;
    else if (st === "leave") out.leave++;
    else if (st === "holiday") out.holiday++;
    else out.weekOff++;
  }
  out.hours = Math.round(out.hours * 10) / 10;
  return out;
}

export const ROSTER_CSV_TEMPLATE = [
  "Date,Shift,Start,End",
  "2026-12-14,Morning,06:00,15:00",
  "2026-12-15,Afternoon,14:00,23:00",
  "2026-12-16,Night,22:00,07:00",
  "2026-12-17,General,,",
  "2026-12-18,OC,,",
  "2026-12-19,WO,,",
  "2026-12-20,WO,,",
].join("\n");
