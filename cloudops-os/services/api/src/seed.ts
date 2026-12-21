/**
 * Seeds an environment through the same repository the API uses, so validation, audit and
 * public projections behave exactly as in production.
 *
 *   Vercel + Neon:  DATABASE_URL=<neon url> OWNER_GITHUB_ID=<your numeric GitHub id> npm run seed
 *   Local PGlite:   PGLITE_DIR=../../apps/web/.data/pglite OWNER_ID=local-owner npm run seed
 *   AWS:            OWNER_SUB=<cognito sub> TABLE_NAME=cloudops-os-dev AWS_REGION=ap-south-1 npm run seed
 *
 * Runs once: it stops if a profile already exists, so it never duplicates your data.
 */
import { ENTITIES, seedProfile, seedExperience, seedAchievements, seedProjects, seedLearningTracks,
  seedLearningResources, seedGoalTemplates, seedInterviewQuestions, seedSocialDrafts, seedSocialAccounts, seedPromptTemplates } from "@cloudops/core";
import { createRepo } from "./lib/repo.js";
import { createLearning } from "./lib/learning.js";

const usePg = Boolean(process.env.DATABASE_URL || process.env.PGLITE_DIR);
const gh = process.env.OWNER_GITHUB_ID?.trim();
const ownerId = usePg ? process.env.OWNER_ID || (gh ? `github-${gh}` : "") : process.env.OWNER_SUB;
if (!ownerId) throw new Error(usePg ? "Set OWNER_GITHUB_ID (your numeric GitHub user id) or OWNER_ID." : "Set OWNER_SUB to the owner's Cognito sub.");

let TABLE = process.env.TABLE_NAME ?? "cloudops-os-dev";
let close: () => Promise<void> = async () => undefined;
let doc: Parameters<typeof createRepo>[0];
if (usePg) {
  const { pgDb, pgliteDb, ensureSchema } = await import("./lib/sql.js");
  const { pgDoc } = await import("./lib/pg-doc.js");
  const db = process.env.DATABASE_URL ? pgDb(process.env.DATABASE_URL) : await pgliteDb(process.env.PGLITE_DIR);
  await ensureSchema(db);
  doc = pgDoc(db) as never;
  TABLE = process.env.DATABASE_URL ? "Postgres (DATABASE_URL)" : `PGlite at ${process.env.PGLITE_DIR}`;
  close = () => db.close();
} else {
  doc = (await import("./lib/db.js")).doc;
}
const repo = createRepo(doc, TABLE);
const learning = createLearning(repo);
if ((await repo.list(ENTITIES.Profile, ownerId, { limit: 1 })).items.length) {
  console.log(`Already seeded for ${ownerId}; nothing changed.`);
  await close();
  process.exit(0);
}
const ctx = { ownerId, actor: "seed", requestId: `seed-${Date.now()}` };
const publish = (def: (typeof ENTITIES)[keyof typeof ENTITIES], id: string, visibility = "public") =>
  repo.setVisibility(def, { ...ctx, requestId: `${ctx.requestId}-${id}` }, id, { visibility, confirm: true });

const profile = await repo.create(ENTITIES.Profile, ctx, seedProfile);
await publish(ENTITIES.Profile, profile.id);
for (const e of seedExperience) await publish(ENTITIES.Experience, (await repo.create(ENTITIES.Experience, ctx, e)).id);
// Sample achievements start private: edit them to your real results before publishing.
for (const a of seedAchievements) await repo.create(ENTITIES.Achievement, ctx, a);
for (const p of seedProjects) await publish(ENTITIES.Project, (await repo.create(ENTITIES.Project, ctx, { ...p, status: "completed" })).id);

for (const t of seedLearningTracks) {
  const track = await repo.create(ENTITIES.LearningTrack, ctx, t);
  for (const [order, r] of (seedLearningResources[t.name] ?? []).entries())
    await repo.create(ENTITIES.LearningResource, ctx, { ...r, trackId: track.id, order, completedAt: r.status === "completed" ? new Date().toISOString() : null });
  // Derive the track's counts, progress and unlocks the same way the API does.
  await learning.recomputeTrack({ ...ctx, requestId: `${ctx.requestId}-${track.id}` }, track.id);
}
for (const g of seedGoalTemplates) {
  const goal = await repo.create(ENTITIES.Goal, ctx, { title: g.title, category: g.category, templateKey: g.key, horizon: "quarterly" });
  for (const [order, title] of g.milestones.entries()) await repo.create(ENTITIES.Milestone, ctx, { goalId: goal.id, title, order });
}
for (const q of seedInterviewQuestions) await repo.create(ENTITIES.InterviewQuestion, ctx, q);
// No roster is seeded: import yours from CSV on the Shift roster screen.
const accounts: Array<Awaited<ReturnType<typeof repo.create>>> = [];
for (const a of seedSocialAccounts) accounts.push(await repo.create(ENTITIES.SocialAccount, ctx, a.platform === "linkedin" ? { ...a, handle: "manikanta-kuppala" } : a));
const account = accounts.find((a) => a.platform === "linkedin")!;
const memes = accounts.find((a) => a.purpose === "devops_memes")!;
for (const t of seedPromptTemplates) await repo.create(ENTITIES.PromptTemplate, ctx, t);
for (const p of seedSocialDrafts)
  await repo.create(ENTITIES.SocialPost, ctx, { ...p, accountId: p.platform === "linkedin" ? account.id : memes.id });

// A small starting budget for FinOps; change it on the FinOps screen.
await repo.create(ENTITIES.Budget, ctx, { name: "AWS monthly", monthlyLimitUsd: 5, alertThresholdsPct: [50, 80, 100], autoRefreshDaily: false });

console.log("Seed complete for", ownerId, "in", TABLE);
await close();
