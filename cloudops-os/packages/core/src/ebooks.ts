/**
 * eBook workspace and store: certification outlines, publishing rules and a small text parser
 * shared by the PDF and EPUB builders. Exam details were checked against AWS on 25 Dec 2026;
 * re-check before publishing, because AWS revises exams (DVA-C03 replaced DVA-C02 on 1 Dec 2026).
 */

export const EBOOK_STATUSES = ["draft", "writing", "review", "ready", "published"] as const;
export type EbookStatus = (typeof EBOOK_STATUSES)[number];
export const EBOOK_STATUS_LABEL: Record<EbookStatus, string> = { draft: "Draft", writing: "Writing", review: "In review", ready: "Ready", published: "Published" };

export const CHAPTER_KINDS = ["chapter", "questions", "scenario", "revision", "mock"] as const;
export type ChapterKind = (typeof CHAPTER_KINDS)[number];
export const CHAPTER_KIND_LABEL: Record<ChapterKind, string> = { chapter: "Chapter", questions: "Practice questions", scenario: "Architecture scenario", revision: "Revision notes", mock: "Mock exam" };
export const CHAPTER_STATUS = ["draft", "review", "final"] as const;

export const COVER_STYLES = ["band", "grid", "terminal"] as const;

export interface CertOutline { key: "clf" | "saa" | "dva" | "soa"; name: string; examCode: string; guideUrl: string; domains: Array<[string, number]> }

export const CERT_OUTLINES: CertOutline[] = [
  { key: "clf", name: "AWS Certified Cloud Practitioner", examCode: "CLF-C02", guideUrl: "https://aws.amazon.com/certification/certified-cloud-practitioner/",
    domains: [["Cloud Concepts", 24], ["Security and Compliance", 30], ["Cloud Technology and Services", 34], ["Billing, Pricing, and Support", 12]] },
  { key: "saa", name: "AWS Certified Solutions Architect – Associate", examCode: "SAA-C03", guideUrl: "https://aws.amazon.com/certification/certified-solutions-architect-associate/",
    domains: [["Design Secure Architectures", 30], ["Design Resilient Architectures", 26], ["Design High-Performing Architectures", 24], ["Design Cost-Optimized Architectures", 20]] },
  { key: "dva", name: "AWS Certified Developer – Associate", examCode: "DVA-C03", guideUrl: "https://aws.amazon.com/certification/certified-developer-associate/",
    domains: [["Development with AWS Services", 30], ["Security", 26], ["Testing and Deployment", 22], ["Troubleshooting and Optimization", 22]] },
  { key: "soa", name: "AWS Certified CloudOps Engineer – Associate", examCode: "SOA-C03", guideUrl: "https://aws.amazon.com/certification/certified-cloudops-engineer-associate/",
    domains: [["Monitoring, Logging, Analysis, Remediation, and Performance Optimization", 22], ["Reliability and Business Continuity", 22], ["Deployment, Provisioning, and Automation", 22], ["Security and Compliance", 16], ["Networking and Content Delivery", 18]] },
];

/** How long an "exam guide checked" date stays valid before the book can't be published. */
export const EXAM_CHECK_DAYS = 90;

const BANNED: Array<[RegExp, string]> = [
  [/guarantee[sd]?\b[^.]{0,40}\bpass|pass[^.]{0,40}\bguarantee/i, "a pass guarantee"],
  [/\b(endorsed|approved|authori[sz]ed|certified)\s+by\s+(aws|amazon)/i, "an AWS endorsement"],
  [/\bofficial\s+(aws|amazon)\b/i, "\"official AWS\""],
  [/\b(exam\s*dumps?|real\s+exam\s+questions|actual\s+exam\s+questions|leaked)\b/i, "exam dumps or real exam questions"],
];

/** Wording the store must never use. Returns the problems found. */
export function claimIssues(text: string): string[] {
  const out: string[] = [];
  for (const [re, what] of BANNED) {
    const g = new RegExp(re.source, "gi");
    for (const m of text.matchAll(g)) {
      // "does not guarantee you will pass" and "not endorsed by AWS" are the disclaimers we want.
      const before = text.slice(Math.max(0, m.index! - 30), m.index!);
      if (/\b(no|none|not|never|nor|without|cannot|can't|doesn't|don't|won't|isn't|aren't)\b[^.]*$/i.test(before) || /^\s*not\b/i.test(m[0])) continue;
      out.push(`Remove ${what}.`);
      break;
    }
  }
  return out;
}

export interface EbookLike { visibility?: string; status?: string; title?: string; subtitle?: string; description?: string; examGuideUrl?: string; examCheckedAt?: string; authorBio?: string }

import { STARTER_QUESTIONS } from "./academy-starter.js";

export const BOOK_DISCLAIMER = "This is independent practice material. It is not affiliated with, endorsed by or sponsored by Amazon Web Services, and it does not guarantee that you will pass any exam. All questions are original and written to match the published exam objectives; none are real exam questions.";

/** A private draft book for a certification: intro, one chapter per exam domain, practice questions, revision notes and a mock exam. */
export function starterEbook(o: CertOutline, today: string) {
  const ebook = {
    slug: `${o.examCode.toLowerCase()}-study-guide`, title: `${o.name.replace("AWS Certified ", "").replace(" – ", " ")} Study Guide`,
    subtitle: "Practical, original practice for the current exam", cert: o.key, certName: o.name, examCode: o.examCode, examGuideUrl: o.guideUrl, examCheckedAt: today,
    authorName: "Manikanta Kuppala", authorBio: "Cloud Operations Engineer working on AWS production systems: monitoring, incident response, automation and cost.",
    description: `A study guide for the ${o.name} exam (${o.examCode}), organised by the official exam domains, with original practice questions, architecture scenarios, revision notes and a full mock exam.`,
    cover: { style: "band", accent: ({ clf: "#F59E0B", saa: "#58A6FF", dva: "#BC8CFF", soa: "#3FB950" } as const)[o.key], background: "#0D1117" },
    status: "draft", order: CERT_OUTLINES.indexOf(o) * 10 + 10,
  };
  const domainList = o.domains.map(([d, w], i) => `${i + 1}. **${d}** (${w}% of scored content)`).join("\n");
  const questions = STARTER_QUESTIONS.filter((q) => q.certifications.includes(o.key)).map((q) => ({
    prompt: (q.context ? `${q.context}\n\n` : "") + q.prompt,
    options: q.options.map(([text, correct]) => ({ text, correct })), explanation: q.explanation, domain: q.service,
  }));
  const chapters = [
    { kind: "chapter", title: "About this book and the exam", status: "draft", body: `This guide prepares you for the ${o.name} exam, exam code **${o.examCode}**. Check the official exam guide before you study, because AWS updates exams: ${o.guideUrl}\n\n## Exam domains\n\n${domainList}\n\n## How to use this book\n\n- Read one domain chapter at a time and try the scenarios.\n- Answer the practice questions before reading the explanations.\n- Finish with the mock exam under timed conditions.\n\n## Important\n\n${BOOK_DISCLAIMER}` },
    ...o.domains.map(([d, w]) => ({ kind: "chapter", title: d, domain: d, status: "draft",
      body: `Weight: ${w}% of scored content.\n\n## What this domain covers\n\n- Write from the task statements in the official exam guide.\n\n## Key services and concepts\n\n- \n\n## Real-world example\n\nDescribe a production situation where this matters.\n\n## Common exam traps\n\n- ` })),
    { kind: "scenario", title: "Architecture scenarios", status: "draft", body: "## Scenario 1\n\nDescribe the business need, the constraints, and the design you would choose and why." },
    { kind: "questions", title: "Practice questions", status: "draft", body: "Answer each question before turning to the answers at the end of the chapter.", questions },
    { kind: "revision", title: "Revision notes", status: "draft", body: "## One-page summary per domain\n\n- " },
    { kind: "mock", title: "Mock exam", status: "draft", body: "Match the real exam's number of questions and time limit from the official exam guide, and sit it in one go.", questions: [] as typeof questions },
  ].map((c, i) => ({ ...c, order: (i + 1) * 10 }));
  return { ebook, chapters };
}

/** Extra rules for an eBook shown in the store. */
export function ebookPublicIssues(e: EbookLike, today = new Date()): string[] {
  if (!e.visibility || e.visibility === "private") return [];
  const out = claimIssues([e.title, e.subtitle, e.description, e.authorBio].filter(Boolean).join(" "));
  if (!e.examGuideUrl) out.push("Add the link to the official exam guide.");
  if (!e.examCheckedAt) out.push("Confirm you checked the current exam guide before showing it in the store.");
  else if ((today.getTime() - new Date(`${e.examCheckedAt}T00:00:00Z`).getTime()) / 864e5 > EXAM_CHECK_DAYS) out.push(`The exam guide check is older than ${EXAM_CHECK_DAYS} days. Check it again.`);
  if (!["ready", "published"].includes(e.status ?? "")) out.push("Only books marked Ready or Published can be shown in the store.");
  return out;
}

/* ------------------------------------------------------------------ */
/* Text parsing shared by the exporters                               */
/* ------------------------------------------------------------------ */

export type Block = { type: "p" | "h2" | "h3"; text: string } | { type: "ul" | "ol"; items: string[] } | { type: "code"; text: string };
export type Run = { text: string; style: "plain" | "bold" | "code" };

/** Same subset the Academy uses: paragraphs, "## " headings, "- " bullets, "1. " steps, ``` code. */
export function parseBlocks(src: string): Block[] {
  const out: Block[] = [];
  const parts = (src ?? "").replace(/\r\n/g, "\n").split(/^```[^\n]*\n?/m);
  parts.forEach((part, i) => {
    if (i % 2 === 1) { out.push({ type: "code", text: part.replace(/\n$/, "") }); return; }
    for (const para of part.split(/\n{2,}/)) {
      const lines = para.split("\n").filter((l) => l.trim());
      if (!lines.length) continue;
      if (lines.length === 1 && /^###\s+/.test(lines[0]!)) { out.push({ type: "h3", text: lines[0]!.replace(/^###\s+/, "") }); continue; }
      if (lines.length === 1 && /^##?\s+/.test(lines[0]!)) { out.push({ type: "h2", text: lines[0]!.replace(/^##?\s+/, "") }); continue; }
      if (lines.every((l) => /^\s*-\s+/.test(l))) out.push({ type: "ul", items: lines.map((l) => l.replace(/^\s*-\s+/, "")) });
      else if (lines.every((l) => /^\s*\d+\.\s+/.test(l))) out.push({ type: "ol", items: lines.map((l) => l.replace(/^\s*\d+\.\s+/, "")) });
      else out.push({ type: "p", text: lines.join(" ") });
    }
  });
  return out;
}

export function parseInline(text: string): Run[] {
  const out: Run[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), style: "plain" });
    out.push(m[0].startsWith("**") ? { text: m[0].slice(2, -2), style: "bold" } : { text: m[0].slice(1, -1), style: "code" });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), style: "plain" });
  return out;
}

export interface ChapterLike { title: string; kind?: string; body?: string; questions?: Array<{ prompt: string; options: Array<{ text: string }> }>; status?: string }
export function bookStats(chapters: ChapterLike[]) {
  const words = chapters.reduce((n, c) => n + (c.body ?? "").split(/\s+/).filter(Boolean).length + (c.questions ?? []).reduce((a, q) => a + q.prompt.split(/\s+/).length + q.options.reduce((b, o) => b + o.text.split(/\s+/).length, 0), 0), 0);
  return {
    chapters: chapters.length, words,
    questions: chapters.reduce((n, c) => n + (c.questions?.length ?? 0), 0),
    final: chapters.filter((c) => c.status === "final").length,
    pagesEstimate: Math.max(1, Math.round(words / 280)),
  };
}

/** Next version label: 1.0.0 → 1.1.0 (minor) or 2.0.0 (major) or 1.0.1 (patch). */
export function nextVersion(cur: string | undefined, bump: "major" | "minor" | "patch" = "minor"): string {
  const [a, b, c] = (cur ?? "0.0.0").split(".").map((x) => parseInt(x, 10) || 0) as [number, number, number];
  return bump === "major" ? `${a + 1}.0.0` : bump === "patch" ? `${a}.${b}.${c + 1}` : `${a}.${b + 1}.0`;
}

/** Price after a discount that hasn't ended. Prices are whole rupees / cents. */
export function effectivePrice(price: number | undefined, discountPercent?: number, discountEnds?: string, today = new Date()): number | undefined {
  if (price == null) return undefined;
  const live = discountPercent && (!discountEnds || new Date(`${discountEnds}T23:59:59+05:30`) >= today);
  return live ? Math.round(price * (100 - discountPercent!) / 100) : price;
}
