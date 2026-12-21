/**
 * Local development API: the real owner handler over an in-memory table, pre-seeded.
 * Binds to 127.0.0.1 only and injects owner claims, standing in for the Cognito authorizer.
 * Never deployed — the Lambda bundles only include src/handlers/*.
 */
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { ENTITIES, seedProfile, seedExperience, seedAchievements, seedProjects, seedLearningTracks,
  seedLearningResources, seedGoalTemplates, seedInterviewQuestions, seedWorkRecords, dayInTz, SHIFT_DEFAULTS, scheduleReview, seedSocialDrafts, seedSocialAccounts, seedPromptTemplates, STAGES, DEFAULT_CHECKLISTS } from "@cloudops/core";
import { memoryDoc } from "./lib/memory-doc.js";
import { createRepo } from "./lib/repo.js";
import { makeOwnerHandler } from "./handlers/owner.js";
import { createLearning } from "./lib/learning.js";
import { createNotifier } from "./lib/notifier.js";
import type { WhatsAppSender } from "./lib/whatsapp.js";
import { json } from "./lib/http.js";

const OWNER = "local-owner";
const repo = createRepo(memoryDoc() as never, "local");
// No YouTube key locally: playlist import answers 501 and the screen offers the manual option.
const learning = createLearning(repo);
// WhatsApp locally: not connected by default, so messages are logged as "not sent".
// LOCAL_WHATSAPP=console prints them to this terminal instead, as if sent.
const consoleSender: WhatsAppSender = {
  async sendTemplate(to, template, params) {
    console.log(`[whatsapp → ${to}] ${template}: ${params.join(" | ")}`);
    return { messageId: `local.${Date.now()}` };
  },
};
const notifier = createNotifier(repo, { sender: async () => (process.env.LOCAL_WHATSAPP === "console" ? consoleSender : null) });
const handler = makeOwnerHandler(repo, learning, notifier);
const ctx = (id = randomUUID()) => ({ ownerId: OWNER, actor: "seed", requestId: id });
const pub = (def: (typeof ENTITIES)[keyof typeof ENTITIES], id: string, visibility = "public") => repo.setVisibility(def, ctx(), id, { visibility, confirm: true });

await pub(ENTITIES.Profile, (await repo.create(ENTITIES.Profile, ctx(), seedProfile)).id);
for (const e of seedExperience) await pub(ENTITIES.Experience, (await repo.create(ENTITIES.Experience, ctx(), e)).id);
for (const a of seedAchievements) await pub(ENTITIES.Achievement, (await repo.create(ENTITIES.Achievement, ctx(), a)).id, "public_sanitized");
for (const p of seedProjects) await pub(ENTITIES.Project, (await repo.create(ENTITIES.Project, ctx(), { ...p, status: "completed" })).id);
for (const t of seedLearningTracks) {
  const track = await repo.create(ENTITIES.LearningTrack, ctx(), t);
  const resources = seedLearningResources[t.name] ?? [];
  for (const [order, r] of resources.entries())
    await repo.create(ENTITIES.LearningResource, ctx(), { ...r, trackId: track.id, order, completedAt: r.status === "completed" ? new Date(Date.now() - 20 * 864e5).toISOString() : null });
  if (resources.length) {
    // Deterministic sample study log over the last 10 weeks, so the week chart and streak grid have history.
    let s = t.name.length * 7919;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let d = 69; d >= 0; d--) {
      const studied = d < 4 || rnd() < (t.name === "Terraform" ? 0.55 : 0.3);
      if (!studied) continue;
      const date = dayInTz(new Date(Date.now() - d * 864e5));
      await repo.create(ENTITIES.LearningActivity, ctx(), { trackId: track.id, date, minutes: 15 + Math.round(rnd() * 70), itemsCompleted: rnd() < 0.3 ? 1 : 0 });
    }
  }
  await learning.recomputeTrack(ctx(), track.id);
}
for (const g of seedGoalTemplates.slice(0, 5)) {
  const goal = await repo.create(ENTITIES.Goal, ctx(), { title: g.title, category: g.category, templateKey: g.key, horizon: "quarterly", status: "in_progress", targetDate: "2027-03-31" });
  for (const [order, title] of g.milestones.entries()) await repo.create(ENTITIES.Milestone, ctx(), { goalId: goal.id, title, order });
}
for (const q of seedInterviewQuestions) await repo.create(ENTITIES.InterviewQuestion, ctx(), q);
// Sample interviews and practice history (local runs only; companies are fictional).
{
  const d = (n: number) => dayInTz(new Date(Date.now() - n * 864e5));
  const iv1 = await repo.create(ENTITIES.InterviewExperience, ctx(), { company: "Northwind Cloud", role: "Cloud Operations Engineer", date: d(12), round: "Technical 1", type: "aws", topics: ["EC2", "VPC", "CloudWatch"], difficulty: 3, confidence: 4, result: "passed", feedback: "Strong troubleshooting; go deeper on cost.", lessonsLearned: "Lead with how I would measure impact before naming a fix.", followUps: "Read up on Savings Plans coverage vs utilization." });
  await repo.create(ENTITIES.InterviewExperience, ctx(), { company: "Northwind Cloud", role: "Cloud Operations Engineer", date: d(5), round: "Managerial", type: "managerial", topics: ["Incidents", "Teamwork"], difficulty: 2, confidence: 4, result: "pending" });
  await repo.create(ENTITIES.InterviewExperience, ctx(), { company: "Fabrikam Systems", role: "DevOps Engineer", date: d(30), round: "Technical 1", type: "devops", topics: ["Kubernetes", "CI/CD", "Terraform"], difficulty: 4, confidence: 2, result: "rejected", feedback: "Needs more hands-on Kubernetes.", lessonsLearned: "Practise CrashLoopBackOff and rollout questions out loud." });
  await repo.create(ENTITIES.InterviewQuestion, ctx(), { category: "aws", difficulty: 3, experienceId: iv1.id, question: "Design alerting for an Elastic Beanstalk app so you hear about 5xx spikes before customers do.", myAnswer: "Alarm on target 5xx rate and p95 latency from the load balancer, plus environment health. Route to the on-call channel." });
  const qs = await repo.listAll(ENTITIES.InterviewQuestion, OWNER);
  const plan: Array<[number, Array<"again" | "hard" | "good" | "easy">]> = [[0, ["good", "good", "good", "good"]], [1, ["good", "again"]], [2, ["easy", "good", "good"]], [3, ["good"]], [5, ["hard", "good"]], [8, ["good", "good", "easy", "good"]]];
  for (const [k, grades] of plan) {
    let q = qs[k]; if (!q) continue;
    let day = 40;
    for (const g of grades) { const next = scheduleReview(q as never, g, d(day)); q = await repo.saveServerFields(ENTITIES.InterviewQuestion, ctx(), q, next as never, "review"); day = Math.max(0, day - next.intervalDays); }
  }
}
// Sample roster: a rotating pattern from the start of last week for six weeks, so "next shift" works on any day.
{
  const pattern = ["morning", "morning", "afternoon", "afternoon", "night", "week_off", "week_off", "night", "night", "general", "on_call", "morning", "week_off", "week_off"] as const;
  const today = new Date(`${dayInTz(new Date())}T00:00:00Z`);
  const start = new Date(today.getTime() - (((today.getUTCDay() + 6) % 7) + 7) * 864e5);
  for (let i = 0; i < 42; i++) {
    const date = new Date(start.getTime() + i * 864e5).toISOString().slice(0, 10);
    const p = pattern[i % pattern.length]!;
    const day = p === "week_off" ? { status: "week_off" } : p === "on_call" ? { status: "on_call", startTime: "09:00", endTime: "21:00" } : { status: "working", shift: p, ...SHIFT_DEFAULTS[p] };
    await repo.create(ENTITIES.RosterShift, ctx(), { date, ...day, source: "manual" });
  }
}
// Sample plans for the next two days.
{
  const d = (n: number) => dayInTz(new Date(Date.now() + n * 864e5));
  await repo.create(ENTITIES.Task, ctx(), { title: "Gym", dueDate: d(1), dueTime: "17:30" });
  await repo.create(ENTITIES.Task, ctx(), { title: "Pay electricity bill", dueDate: d(1) });
  await repo.create(ENTITIES.Task, ctx(), { title: "Terraform modules practice", dueDate: d(2), dueTime: "11:00", remindBeforeMinutes: 60 });
}
for (const { daysAgo, ...w } of seedWorkRecords) {
  const rec = await repo.create(ENTITIES.WorkRecord, ctx(), { ...w, date: dayInTz(new Date(Date.now() - daysAgo * 864e5)) });
  if (daysAgo === 6) await pub(ENTITIES.WorkRecord, rec.id, "public_sanitized");
}

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const url = new URL(req.url ?? "/", "http://localhost");
  let out;
  if (url.pathname === "/public/portfolio") out = json(200, { items: await repo.listPublic() });
  else if (url.pathname === "/health") out = json(200, { status: "ok", mode: "local" });
  else
    out = await handler({
      rawPath: url.pathname,
      headers: Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, String(v)])),
      queryStringParameters: Object.fromEntries(url.searchParams),
      body: chunks.length ? Buffer.concat(chunks).toString("utf8") : undefined,
      isBase64Encoded: false,
      requestContext: { requestId: randomUUID(), http: { method: req.method ?? "GET" }, authorizer: { jwt: { claims: { sub: OWNER, "cognito:groups": "[owner]" }, scopes: [] } } },
    } as never);
  res.writeHead(out.statusCode ?? 200, out.headers as Record<string, string>);
  res.end(out.body);
}).listen(4000, "127.0.0.1", () => console.log("Local API on http://127.0.0.1:4000 (in-memory, seeded)"));

// Stand-in for the 5-minute EventBridge schedule.
setInterval(() => { notifier.run(OWNER, `local-${Date.now()}`).catch((e) => console.error("notifier", e)); }, 60_000);

// Studios sample data (local only): social accounts, drafts, prompts, a kids channel with characters and a video in progress.
{
  const d = (n: number) => new Date(Date.now() + n * 864e5);
  const accs: Array<Awaited<ReturnType<typeof repo.create>>> = []; for (const a of seedSocialAccounts) accs.push(await repo.create(ENTITIES.SocialAccount, ctx(), a));
  const by = (purpose: string) => accs.find((a) => a.purpose === purpose)!;
  for (const p of seedSocialDrafts) await repo.create(ENTITIES.SocialPost, ctx(), { ...p, accountId: (p.platform === "linkedin" ? by("cloud_devops") : by("devops_memes")).id });
  await repo.create(ENTITIES.SocialPost, ctx(), { platform: "linkedin", accountId: by("cloud_devops").id, postType: "text", pillar: "Incident-response lessons", caption: "Our 5xx alarm fired 40 times last month and only 3 mattered. Here's how we cut it to the 3 that did.", hashtags: ["SRE", "AWS", "Observability"], status: "scheduled", scheduledAt: new Date(d(2).setHours(9, 30, 0, 0)).toISOString() });
  await repo.create(ENTITIES.SocialPost, ctx(), { platform: "instagram", accountId: by("lifestyle").id, postType: "image", pillar: "Learning journey", caption: "Week 6 of Terraform: modules finally clicked.", hashtags: ["learning", "devops"], status: "published", publishedAt: d(-3).toISOString() });
  await repo.create(ENTITIES.SocialPost, ctx(), { platform: "instagram_reels", accountId: by("kids_brand").id, postType: "reel", pillar: "Character intro", caption: "Meet Pip the Pangolin!", status: "review" });
  for (const t of seedPromptTemplates) await repo.create(ENTITIES.PromptTemplate, ctx(), t);
  const ch = await repo.create(ENTITIES.CreatorChannel, ctx(), { name: "Little Learners", platform: "youtube", niche: "Early science and kindness stories", audienceAge: "3–6", roadmapStep: 8, roadmapDone: [1, 2, 3, 4, 5, 6, 7], monetizationThresholds: { "Subscribers": 1000, "Public watch hours (12 months)": 4000 } });
  const pip = await repo.create(ENTITIES.Character, ctx(), { channelId: ch.id, name: "Pip the Pangolin", personality: "Curious, a little shy, always asks why.", appearance: "Round, sand-coloured scales, big green eyes, red scarf.", rights: "original" });
  const tara = await repo.create(ENTITIES.Character, ctx(), { channelId: ch.id, name: "Tara the Tortoise", personality: "Calm, patient, loves facts about the sky.", rights: "original" });
  await repo.create(ENTITIES.Character, ctx(), { channelId: ch.id, name: "Momo Monkey", personality: "Draft idea", rights: "rights_not_confirmed" });
  const ep = await repo.create(ENTITIES.ContentProject, ctx(), { channelId: ch.id, title: "Pip learns why the moon changes shape", stage: "storyboard", characterIds: [pip.id, tara.id], dueDate: dayInTz(d(12)) });
  const ep2 = await repo.create(ENTITIES.ContentProject, ctx(), { channelId: ch.id, title: "Sharing is caring at the pond", stage: "idea", characterIds: [pip.id] });
  for (const [p, upTo] of [[ep, "storyboard"], [ep2, "idea"]] as const)
    for (const [stage] of STAGES) {
      const done = STAGES.findIndex(([s]) => s === stage) < STAGES.findIndex(([s]) => s === upTo);
      const cur = stage === upTo;
      await repo.create(ENTITIES.ContentPipelineStep, ctx(), { contentProjectId: p.id, stage, status: done ? "done" : cur ? "doing" : "todo", approval: done ? "approved" : "pending",
        checklist: DEFAULT_CHECKLISTS[stage]?.map((label) => ({ label, done })) ?? [] });
    }
}
