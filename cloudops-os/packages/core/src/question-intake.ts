import { CERT_OUTLINES, type CertOutline } from "./ebooks.js";

/**
 * Turns pasted questions into clean records, then suggests the exam, exam domain, level and
 * service for each. Suggestions come from visible word rules, so the owner can see why and change
 * them. It never guesses an answer.
 */
export type Exam = CertOutline["key"];
export type IntakeLevel = "beginner" | "intermediate" | "advanced";
export interface IntakeQuestion { n: number; prompt: string; options: Array<{ text: string; correct: boolean }>; explanation: string; problems: string[]; copied: string | null }

const Q_START = /^\s*(?:(?:new\s+)?question\s*(?:no\.?|number|#)?\s*:?\s*(\d+)\s*[:.)-]*|q\s*\.?\s*(\d+)\s*[:.)-]+|(\d{1,4})\s*[.)]\s+)\s*(.*)$/i;
const OPT = /^\s*(\*)?\s*(?:\(([A-Ha-h])\)|([A-Ha-h])\s*[.):])\s*(\S.*)$/;
const ANS = /^\s*(?:the\s+)?(?:correct\s+)?(?:answers?|ans)(?:\s*\(s\))?(?:\s+(?:is|are))?\s*[:=-]?\s*(?:options?\s+)?\(?([A-Ha-h](?:\s*(?:,|&|and|\/|\s)\s*[A-Ha-h]\b|[A-H])*)\)?\s*[.:]?\s*$/i;
const EXPL = /^\s*(?:explanation|rationale|reason|why)\s*[:-]\s*(.*)$/i;
const REF = /^\s*(?:references?|source|topic|section)\s*[:-]/i;

/** Text that only appears on sites selling copied exam questions or other people's practice tests. */
const COPIED: Array<[RegExp, string]> = [
  [/exam\s*topics|exam-topics/i, "ExamTopics"], [/brain\s*dumps?|(exam|aws|certification|free|latest)\s+dumps?\b|\bdumps?\s+(pdf|questions?|site)/i, "an exam dump"], [/pass4sure|passleader|certleader|testking|examcollection|dumpsbase|certshared|2passeasy|surepassexam|itexams|validexam/i, "an exam dump site"],
  [/tutorials?\s*dojo|whizlabs|udemy|acloud\s*guru|cloud\s*guru/i, "another publisher's practice test"], [/(real|actual)\s+(aws\s+)?exam\s+questions?/i, "real exam questions"], [/\.vce\b|community vote|most voted/i, "an exam dump site"],
];
export const copiedFrom = (text: string): string | null => COPIED.find(([re]) => re.test(text))?.[1] ?? null;

export function parseQuestions(src: string): IntakeQuestion[] {
  const out: IntakeQuestion[] = [];
  type Draft = { n: number; prompt: string[]; options: Array<{ letter: string; text: string; star: boolean }>; answer: string[]; expl: string[]; raw: string[]; mode: "prompt" | "option" | "expl" | "skip" };
  let cur: Draft | null = null;
  const flush = () => {
    if (!cur) return;
    const c = cur; cur = null;
    const prompt = c.prompt.join("\n").trim(), raw = c.raw.join("\n");
    if (!prompt && !c.options.length) return;
    const options = c.options.slice(0, 8).map((o) => ({ text: o.text.trim(), correct: o.star || c.answer.includes(o.letter) }));
    const problems: string[] = [];
    if (!prompt) problems.push("The question text is missing.");
    if (options.length < 2) problems.push("Fewer than two options were found.");
    if (c.answer.some((a) => !c.options.some((o) => o.letter === a))) problems.push("The answer letter doesn't match an option.");
    out.push({ n: c.n, prompt, options, explanation: c.expl.join(" ").trim(), problems, copied: copiedFrom(raw) });
  };
  for (const line of src.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").split("\n")) {
    const q = Q_START.exec(line);
    // "1. Do this" inside a question is a step, not a new question, unless the current one already has options.
    if (q && (!cur || cur.options.length > 0 || !q[3])) {
      flush();
      cur = { n: Number(q[1] ?? q[2] ?? q[3]), prompt: q[4]?.trim() ? [q[4].trim()] : [], options: [], answer: [], expl: [], raw: [line], mode: "prompt" };
      continue;
    }
    if (!cur) { if (!line.trim()) continue; cur = { n: out.length + 1, prompt: [], options: [], answer: [], expl: [], raw: [], mode: "prompt" }; }
    cur.raw.push(line);
    const a = cur.options.length ? ANS.exec(line) : null, e = EXPL.exec(line), o = OPT.exec(line);
    if (a) { cur.answer.push(...a[1]!.toUpperCase().replace(/AND/g, "").match(/[A-H]/g)!); cur.mode = "skip"; }
    else if (e && cur.options.length) { if (e[1]) cur.expl.push(e[1].trim()); cur.mode = "expl"; }
    else if (REF.test(line) && cur.options.length) cur.mode = "skip";
    else if (o && cur.mode !== "expl" && (o[2] ?? o[3])!.toUpperCase() === "ABCDEFGH"[cur.options.length]) { cur.options.push({ letter: (o[2] ?? o[3])!.toUpperCase(), text: o[4]!, star: !!o[1] }); cur.mode = "option"; }
    else if (!line.trim()) { if (cur.mode === "prompt" && cur.prompt.length) cur.prompt.push(""); }
    else if (cur.mode === "prompt") cur.prompt.push(line.trim());
    else if (cur.mode === "option") cur.options[cur.options.length - 1]!.text += ` ${line.trim()}`;
    else if (cur.mode === "expl") cur.expl.push(line.trim());
  }
  flush();
  return out.map((x) => ({ ...x, prompt: x.prompt.replace(/\n{3,}/g, "\n\n") }));
}

const SERVICES: Array<[string, RegExp]> = [
  ["EC2", /\bec2\b|\bebs\b|auto scaling|\bami\b|spot instance|reserved instance/i], ["Lambda", /\blambda\b|serverless function/i], ["S3", /\bs3\b|glacier|object storage/i], ["RDS", /\brds\b|aurora|relational database/i],
  ["DynamoDB", /dynamodb|\bdax\b/i], ["VPC", /\bvpc\b|subnet|nat gateway|security group|network acl|direct connect|transit gateway/i], ["IAM", /\biam\b|\brole\b|least privilege|\bmfa\b|\bkms\b|organizations|\bscp\b/i], ["CloudFront", /cloudfront|\bcdn\b/i],
  ["Route 53", /route ?53|\bdns\b/i], ["ELB", /load balancer|\balb\b|\bnlb\b|\belb\b/i], ["CloudWatch", /cloudwatch|cloudtrail|\bx-ray\b/i], ["EKS", /\beks\b|kubernetes/i], ["ECS", /\becs\b|fargate/i], ["SQS", /\bsqs\b|\bsns\b|message queue/i],
  ["CloudFormation", /cloudformation|\bcdk\b|\bsam\b template|infrastructure as code/i], ["Bedrock", /bedrock|foundation model|generative/i],
];

type Rule = [RegExp, number, string];
const EXAM_RULES: Record<Exam, Rule[]> = {
  clf: [[/shared responsibility|cloud (value|adoption|computing)|well-architected|\bcapex\b|capital expense|economies of scale/i, 4, "cloud basics"], [/support plan|trusted advisor|pricing calculator|cost explorer|\bbudgets\b|consolidated billing|free tier/i, 3, "billing and support"], [/^which aws (service|tool|feature)|^what is|benefit of|advantage/i, 2, "asks what a service is"]],
  saa: [[/solutions architect|design|architecture|migrat/i, 3, "design task"], [/most cost-effective|highly available|fault.tolerant|least operational overhead|decoupl|scalab|resilien/i, 3, "chooses between designs"], [/multiple regions|disaster recovery|\brto\b|\brpo\b|on-premises/i, 2, "large-system design"]],
  dva: [[/developer|\bsdk\b|\bapi call|source code|application code|codebuild|codedeploy|codepipeline|\bsam\b|cognito/i, 4, "code or deployment"], [/partition key|exponential backoff|environment variable|idempoten|x-ray|lambda (layer|alias|version)|cold start/i, 3, "developer detail"], [/unit test|debug|exception|throttl/i, 2, "debugging code"]],
  soa: [[/sysops|cloudops|operations (team|engineer)|administrator/i, 4, "operations role"], [/alarm|cloudwatch agent|systems manager|\bssm\b|patch|runbook|remediat|drift|\baws config\b/i, 3, "operations tool"], [/troubleshoot|unhealthy|fails?\b|error|status check/i, 2, "fixing a running system"]],
};
const DOMAIN_RULES: Record<Exam, RegExp[]> = {
  clf: [/value|benefit|well-architected|migrat|economies|elasticity/i, /security|shared responsibility|\biam\b|compliance|encrypt|\bmfa\b|shield|\bwaf\b/i, /./, /billing|pricing|cost|budget|support plan|reserved|savings plan|free tier/i],
  saa: [/secur|encrypt|\biam\b|\bkms\b|private|\bwaf\b|permission|credential|least privilege/i, /highly available|resilien|fault|failover|disaster|decoupl|multi-az|backup|recover/i, /./, /cost|cheap|savings|spot|reserved|pricing/i],
  dva: [/./, /secur|encrypt|\biam\b|cognito|secret|credential|token/i, /deploy|pipeline|codebuild|\bsam\b|test|blue.?green|canary|rollback/i, /troubleshoot|debug|x-ray|latency|throttl|optimi|cache|log/i],
  soa: [/./, /availab|backup|restore|failover|scaling|recover/i, /deploy|cloudformation|automat|provision|patch|\bami\b/i, /secur|encrypt|\biam\b|compliance|audit|\bkms\b/i, /\bvpc\b|\bdns\b|route ?53|cloudfront|subnet|network|connect/i],
};

export interface Classified { exam: Exam; domain: string; level: IntakeLevel; service: string; why: string; sure: boolean }

export function classifyQuestion(q: Pick<IntakeQuestion, "prompt" | "options">): Classified {
  const text = `${q.prompt} ${q.options.map((o) => o.text).join(" ")}`;
  const words = q.prompt.split(/\s+/).filter(Boolean).length;
  const score = (Object.keys(EXAM_RULES) as Exam[]).map((exam) => {
    const hits = EXAM_RULES[exam].filter(([re]) => re.test(q.prompt.trim()) || re.test(text));
    let s = hits.reduce((n, h) => n + h[1], 0);
    if (exam === "clf") s += words < 30 ? 2 : -3;
    if (exam === "saa") s += words >= 45 ? 2 : 0;
    return { exam, s, why: hits.map((h) => h[2]) };
  }).sort((a, b) => b.s - a.s);
  const top = score[0]!, second = score[1]!;
  const outline = CERT_OUTLINES.find((o) => o.key === top.exam)!;
  const rules = DOMAIN_RULES[top.exam];
  // The specific domains are tried first; "/./" marks the broad one used when none fits.
  const hit = rules.findIndex((re) => re.source !== "." && re.test(q.prompt));
  const domain = outline.domains[hit >= 0 ? hit : rules.findIndex((re) => re.source === ".")]![0];
  const multi = q.options.filter((o) => o.correct).length > 1 || /choose (two|three)|select (two|three)/i.test(q.prompt);
  const named = SERVICES.filter(([, re]) => re.test(text)).length;
  const hard = (words >= 60 ? 2 : words >= 30 ? 1 : 0) + (multi ? 1 : 0) + (named >= 4 ? 1 : 0) + (top.exam === "clf" ? -1 : 0);
  return {
    exam: top.exam, domain, level: hard >= 3 ? "advanced" : hard >= 1 ? "intermediate" : "beginner",
    service: SERVICES.find(([, re]) => re.test(q.prompt))?.[0] ?? SERVICES.find(([, re]) => re.test(q.options.filter((o) => o.correct).map((o) => o.text).join(" ")))?.[0] ?? SERVICES.find(([, re]) => re.test(text))?.[0] ?? "General",
    why: [...top.why, words < 30 ? "short question" : words >= 60 ? "long scenario" : ""].filter(Boolean).join(", ") || "no clear signal", sure: top.s >= 3 && top.s - second.s >= 2,
  };
}

const norm = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2));
/** Near-identical wording, to stop the same question going into a book twice. */
export function similarQuestion(a: string, b: string): boolean {
  const x = norm(a), y = norm(b);
  if (!x.size || !y.size) return false;
  let both = 0; for (const w of x) if (y.has(w)) both++;
  return both / (x.size + y.size - both) >= 0.8;
}

/** What still has to be done before a question can go into a book. */
export function intakeIssues(q: Pick<IntakeQuestion, "prompt" | "options" | "explanation" | "copied">): string[] {
  const out: string[] = [];
  if (q.copied) out.push(`Mentions ${q.copied}. Write an original question instead.`);
  if (!q.prompt.trim()) out.push("Add the question.");
  if (q.options.length < 2) out.push("Add at least two options.");
  const right = q.options.filter((o) => o.correct).length;
  if (!right) out.push("Mark the correct answer.");
  if (q.options.length && right === q.options.length) out.push("At least one option must be wrong.");
  if (q.explanation.trim().length < 20) out.push("Explain the answer.");
  return out;
}

export const CHAPTER_QUESTION_LIMIT = 80;
interface BookLike { id: string; cert?: string; status?: string; archived?: boolean }
interface ChapterRoom { id: string; ebookId: string; kind?: string; order?: number; questions?: unknown[] }

/** The question chapter with room for `count` more, or null when a new one is needed. */
export function chapterWithRoom<T extends ChapterRoom>(book: BookLike, chapters: T[], count = 1): T | null {
  return chapters.filter((c) => c.ebookId === book.id && c.kind === "questions").sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).find((c) => (c.questions?.length ?? 0) + count <= CHAPTER_QUESTION_LIMIT) ?? null;
}

/** Text to paste into an AI chat that drafts answers, in the same format this page reads back. */
export function answerPrompt(qs: Array<Pick<IntakeQuestion, "prompt" | "options">>): string {
  return `These are my own practice questions about AWS. For each one, choose the correct answer and explain why it is right and why each other option is wrong, in simple English. If a question is unclear or no option is right, say so instead of guessing. Check facts against the AWS documentation.\n\nReply with every question in exactly this format:\n\n1. <question>\nA. <option>\nB. <option>\nAnswer: <letter>\nExplanation: <two to four sentences>\n\n---\n\n${qs.map((q, i) => `${i + 1}. ${q.prompt}\n${q.options.map((o, k) => `${"ABCDEFGH"[k]}. ${o.text}`).join("\n")}`).join("\n\n")}`;
}

/** For material that can't be used directly: only how often each topic appears, never the questions. */
export function coverage(qs: Array<Pick<IntakeQuestion, "prompt" | "options">>) {
  const count = new Map<string, number>();
  for (const q of qs) { const c = classifyQuestion(q); const k = `${c.exam}|${c.domain}|${c.service}`; count.set(k, (count.get(k) ?? 0) + 1); }
  return [...count].map(([k, n]) => { const [exam, domain, service] = k.split("|") as [Exam, string, string]; return { exam, domain, service, n }; }).sort((a, b) => b.n - a.n);
}
export function originalsPrompt(rows: ReturnType<typeof coverage>): string {
  return `Write new, original AWS practice questions for my study guide. Don't copy or paraphrase questions from any exam or website. Write from the AWS documentation and the official exam guide.\n\nTopics and how many questions I need:\n${rows.map((r) => `- ${r.exam.toUpperCase()} · ${r.domain} · ${r.service}: ${r.n}`).join("\n")}\n\nEach question needs four options and one correct answer unless it says "Choose TWO". Use this format:\n\n1. <question>\nA. <option>\nB. <option>\nC. <option>\nD. <option>\nAnswer: <letter>\nExplanation: <why it is right, and why each other option is wrong>`;
}
