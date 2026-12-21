/** The eleven case-study sections, in reading order, with the prompt shown in the editor. */
export const CASE_STUDY_SECTIONS = [
  { key: "problem", label: "Problem", prompt: "What was going wrong, and for whom? One or two sentences a recruiter understands." },
  { key: "context", label: "Context", prompt: "The team, the scale and the constraints you worked within." },
  { key: "architecture", label: "Architecture", prompt: "The main parts and how data moves between them." },
  { key: "implementation", label: "Implementation", prompt: "What you built and the key decisions you made." },
  { key: "security", label: "Security", prompt: "Access, secrets, data handling. Keep it general: no account IDs or internal names." },
  { key: "reliability", label: "Reliability", prompt: "Retries, failure handling, recovery." },
  { key: "monitoring", label: "Observability", prompt: "Alarms, dashboards and logs that tell you it's healthy." },
  { key: "costConsiderations", label: "Cost considerations", prompt: "What it costs to run and how you kept that low." },
  { key: "challenges", label: "Challenges", prompt: "What was hard and how you got past it." },
  { key: "outcome", label: "Outcome", prompt: "The result, with a rounded figure if you can share one." },
  { key: "futureImprovements", label: "Future improvements", prompt: "What you'd do next." },
] as const;

/** The sections a case study needs before it reads well in public. */
export const REQUIRED_SECTIONS = ["problem", "architecture", "outcome"] as const;

export function slugify(title: string): string {
  return title.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "") || "project";
}

export function projectReadiness(p: { tagline?: string; caseStudy?: Record<string, unknown> }) {
  const cs = p.caseStudy ?? {};
  const filled = CASE_STUDY_SECTIONS.filter((s) => typeof cs[s.key] === "string" && String(cs[s.key]).trim().length > 0).map((s) => s.key);
  const missing: string[] = [];
  if (!p.tagline?.trim()) missing.push("tagline");
  for (const k of REQUIRED_SECTIONS) if (!filled.includes(k)) missing.push(k);
  return { filled: filled.length, total: CASE_STUDY_SECTIONS.length, missing, ready: missing.length === 0 };
}
