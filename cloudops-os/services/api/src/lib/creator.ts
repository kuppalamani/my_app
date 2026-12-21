import { DEFAULT_CHECKLISTS, ENTITIES, STAGES, STAGE_LABEL, stageBlockers, stageIndex, type StoredRecord } from "@cloudops/core";
import type { Repo, RepoCtx } from "./repo.js";
import { HttpError } from "./http.js";

/** Creator studio rules the generic CRUD can't express on its own. */
export function createCreator(repo: Repo) {
  /** Every new video project gets its 19 stages, each with its default checklist. */
  async function addSteps(ctx: RepoCtx, project: StoredRecord) {
    for (const [stage] of STAGES)
      await repo.create(ENTITIES.ContentPipelineStep, ctx, {
        contentProjectId: project.id, stage,
        checklist: (DEFAULT_CHECKLISTS[stage] ?? []).map((label) => ({ label, done: false })),
      });
  }

  /** Refuses moving a project to approval or later until compliance passed and character rights are clean. */
  async function assertStage(ownerId: string, target: unknown, project: { id?: string; madeForKids?: unknown; characterIds?: unknown }) {
    if (typeof target !== "string" || stageIndex(target) < stageIndex("approval")) return;
    const steps = project.id ? await repo.listAll(ENTITIES.ContentPipelineStep, ownerId, { parentId: project.id }) : [];
    const compliance = steps.find((s) => s.stage === "compliance_review") as { status?: string; checklist?: Array<{ done: boolean }> } | undefined;
    const ids = Array.isArray(project.characterIds) ? (project.characterIds as string[]) : [];
    const characters = await Promise.all(ids.map((id) => repo.get(ENTITIES.Character, ownerId, id).catch(() => ({ name: "A removed character", rights: "rights_not_confirmed" }))));
    const blockers = stageBlockers(target, { madeForKids: project.madeForKids !== false, compliance, characters: characters as never });
    if (blockers.length) throw new HttpError(409, "stage_blocked", `Can't move to ${STAGE_LABEL[target as keyof typeof STAGE_LABEL] ?? target} yet. ${blockers.join(" ")}`);
  }

  async function removeSteps(ctx: RepoCtx, projectId: string) {
    for (const s of await repo.listAll(ENTITIES.ContentPipelineStep, ctx.ownerId, { parentId: projectId, includeArchived: true })) await repo.softDelete(ENTITIES.ContentPipelineStep, ctx, s.id);
  }
  return { addSteps, assertStage, removeSteps };
}
