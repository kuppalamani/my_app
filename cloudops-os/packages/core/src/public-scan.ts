/**
 * Checks text that is about to be public for things that should never leave the private side.
 * "block" findings stop a public save on the server; "warn" findings need the owner's review in the editor.
 */
export interface ScanFinding { severity: "block" | "warn"; kind: string; label: string; match: string; field: string }

const RULES: Array<{ kind: string; severity: "block" | "warn"; label: string; re: RegExp }> = [
  { kind: "aws_key", severity: "block", label: "AWS access key", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { kind: "aws_secret", severity: "block", label: "Possible AWS secret key", re: /aws_secret_access_key\s*[:=]\s*\S+/gi },
  { kind: "private_key", severity: "block", label: "Private key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { kind: "password", severity: "block", label: "Password or secret value", re: /\b(?:password|passwd|secret|api[_-]?key|token)\s*[:=]\s*["']?[^\s"']{6,}/gi },
  { kind: "arn_account", severity: "block", label: "ARN with an AWS account ID", re: /\barn:aws[a-z-]*:[a-z0-9-]*:[a-z0-9-]*:\d{12}:\S+/g },
  { kind: "account_id", severity: "warn", label: "12-digit number (AWS account ID?)", re: /(?<![\d.])\d{12}(?![\d.])/g },
  { kind: "ip", severity: "warn", label: "IP address", re: /\b(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}\b/g },
  { kind: "email", severity: "warn", label: "Email address", re: /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g },
  { kind: "internal_host", severity: "warn", label: "Internal hostname", re: /\b[\w-]+(?:\.[\w-]+)*\.(?:internal|corp|local|lan|intranet)\b/gi },
];

function walk(value: unknown, field: string, out: Array<[string, string]>) {
  if (typeof value === "string") out.push([field, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${field}[${i}]`, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, field ? `${field}.${k}` : k, out);
}

/** Scans every string in `rec` (only the given fields, if listed). Each distinct match is reported once. */
export function scanPublicText(rec: Record<string, unknown>, fields?: string[], extraTerms: string[] = []): ScanFinding[] {
  const texts: Array<[string, string]> = [];
  for (const [k, v] of Object.entries(rec)) if (!fields || fields.includes(k)) walk(v, k, texts);
  const seen = new Set<string>();
  const out: ScanFinding[] = [];
  const terms = extraTerms.map((t) => t.trim()).filter((t) => t.length >= 3);
  for (const [field, text] of texts) {
    for (const r of RULES) {
      for (const m of text.matchAll(r.re)) {
        const k = `${r.kind}|${m[0]}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ severity: r.severity, kind: r.kind, label: r.label, match: m[0].length > 60 ? `${m[0].slice(0, 57)}…` : m[0], field });
      }
    }
    for (const term of terms) {
      if (!text.toLowerCase().includes(term.toLowerCase()) || seen.has(`term|${term.toLowerCase()}`)) continue;
      seen.add(`term|${term.toLowerCase()}`);
      out.push({ severity: "warn", kind: "term", label: "Word on your never-publish list", match: term, field });
    }
  }
  return out;
}
