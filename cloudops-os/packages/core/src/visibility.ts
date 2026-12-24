import type { EntityDef } from "./entities.js";

export interface StoredRecord {
  id: string;
  visibility?: string;
  visibilityApprovedAt?: string | null;
  archived?: boolean;
  deletedAt?: string | null;
  [k: string]: unknown;
}

export interface RedactionOptions {
  /** Owner-maintained list of customer / tenant / internal names that must never appear publicly. */
  denylist?: readonly string[];
  /** Field names whose values are intentionally public contact details (skip email redaction). */
  contactFields?: readonly string[];
  /** Teaching content: keep example IPs, ARNs without account IDs and IDs. */
  teaching?: boolean;
}

const PATTERNS: Array<[RegExp, string]> = [
  [/arn:aws[a-z-]*:[^\s"']+/gi, "[redacted-arn]"],
  [/\b\d{12}\b/g, "[redacted-account]"],
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[redacted-id]"],
  [/\btenant[\s_-]?id\s*[:=#]?\s*[\w-]+/gi, "[redacted-tenant]"],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[redacted-ip]"],
  [/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, "[redacted-key]"],
];
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const TEACHING_KEEP = new Set(["[redacted-arn]", "[redacted-id]", "[redacted-ip]"]);

export function redactString(value: string, opts: RedactionOptions = {}, allowEmail = false): string {
  let out = value;
  for (const [re, rep] of PATTERNS) if (!(opts.teaching && TEACHING_KEEP.has(rep))) out = out.replace(re, rep);
  if (!allowEmail) out = out.replace(EMAIL, "[redacted-email]");
  for (const term of opts.denylist ?? []) {
    if (term.trim().length < 2) continue;
    out = out.replace(new RegExp(`\\b${escapeRegExp(term.trim())}\\b`, "gi"), "[redacted]");
  }
  return out;
}

function redactDeep(value: unknown, opts: RedactionOptions, allowEmail: boolean): unknown {
  if (typeof value === "string") return redactString(value, opts, allowEmail);
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, opts, allowEmail));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactDeep(v, opts, allowEmail)]));
  }
  return value;
}

/**
 * Builds the only shape of a record that is ever written to the PUBLIC partition.
 * Returns null whenever the record must not be public. This is a pure function and is
 * covered by tests; the public Lambda additionally has no IAM permission to read owner items.
 */
export function toPublicProjection(
  def: EntityDef,
  rec: StoredRecord,
  opts: RedactionOptions = {},
): Record<string, unknown> | null {
  if (def.publicFields.length === 0) return null;
  if (rec.visibility !== "public" && rec.visibility !== "public_sanitized") return null;
  if (!rec.visibilityApprovedAt) return null;
  if (rec.archived || rec.deletedAt) return null;

  let picked: Record<string, unknown> = {};
  for (const f of def.publicFields) if (rec[f] !== undefined) picked[f] = rec[f];

  if (rec.visibility === "public_sanitized" && def.sanitize) picked = def.sanitize(picked);

  const contact = new Set(opts.contactFields ?? ["publicEmail"]);
  const out: Record<string, unknown> = { id: rec.id, entity: def.name };
  const o = def.teaching ? { ...opts, teaching: true } : opts;
  const verbatim = new Set(def.verbatimFields ?? []);
  for (const [k, v] of Object.entries(picked)) out[k] = verbatim.has(k) ? v : redactDeep(v, o, contact.has(k));
  return out;
}
