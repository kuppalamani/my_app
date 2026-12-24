/**
 * Single-table key design (see docs/DATA_MODEL.md).
 *
 *   Owner item      PK = OWNER#<ownerId>          SK = <Entity>#<id>
 *   Public item     PK = PUBLIC                   SK = <Entity>#<id>
 *   GSI1 (by type)  GSI1PK = OWNER#<ownerId>#<Entity>   GSI1SK = <sortDate>#<id>
 *   GSI2 (by parent) GSI2PK = PARENT#<parentId>   GSI2SK = <Entity>#<order>#<id>
 *   Idempotency     PK = IDEMP#<key>              SK = IDEMP   (TTL)
 */
export const ownerPk = (ownerId: string) => `OWNER#${ownerId}`;
export const PUBLIC_PK = "PUBLIC";
export const itemSk = (entity: string, id: string) => `${entity}#${id}`;
export const gsi1Pk = (ownerId: string, entity: string) => `OWNER#${ownerId}#${entity}`;
export const gsi1Sk = (sortDate: string, id: string) => `${sortDate}#${id}`;
export const gsi2Pk = (parentId: string) => `PARENT#${parentId}`;
export const gsi2Sk = (entity: string, order: number, id: string) =>
  `${entity}#${String(Math.max(0, order)).padStart(6, "0")}#${id}`;
export const idempotencyPk = (key: string) => `IDEMP#${key}`;

/** Fields that link a child to its parent, used to populate GSI2. */
export const PARENT_FIELD: Record<string, string> = {
  ProjectMilestone: "projectId",
  LearningResource: "trackId",
  LearningActivity: "trackId",
  Milestone: "goalId",
  Task: "milestoneId",
  ChecklistItem: "taskId",
  Character: "channelId",
  ContentProject: "channelId",
  ContentPipelineStep: "contentProjectId",
  InterviewQuestion: "experienceId",
  FinOpsAction: "recommendationId",
  EbookChapter: "ebookId",
  EbookRelease: "ebookId",
};

/** Field used to order owner listings on GSI1 (falls back to createdAt). */
export const SORT_DATE_FIELD: Record<string, string> = {
  WorkRecord: "date", Achievement: "date", RosterShift: "date", Goal: "targetDate", Task: "dueDate",
  LearningActivity: "date", InterviewExperience: "date", CostRecord: "date", SocialPost: "scheduledAt",
  Reminder: "fireAt", Experience: "startDate",
};
