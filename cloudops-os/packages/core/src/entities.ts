import { scanPublicText } from "./public-scan.js";
import { checkPost } from "./social.js";
import { contentItemIssues } from "./brands.js";
import { academyPublicBlock, labIssues, questionIssues } from "./academy.js";
import { claimIssues, ebookPublicIssues } from "./ebooks.js";
import { characterRightsIssue } from "./creator.js";
import { z } from "zod";
import * as S from "./schemas.js";

export interface EntityDef {
  /** Singular PascalCase name; also used as the sort-key prefix. */
  name: string;
  /** URL segment, e.g. "learning-tracks". */
  path: string;
  schema: z.AnyZodObject;
  /**
   * Fields copied into the public projection. An empty list means the entity can never be public,
   * regardless of what the record's visibility field says.
   */
  publicFields: readonly string[];
  /** Written only by the server (e.g. cost snapshots, notification log); the generic API is read-only. */
  serverOnly?: boolean;
  /**
   * Teaching content (lessons, labs, questions, books): public text keeps example IP addresses,
   * ARNs without account IDs and IDs, because the lesson needs them. Account IDs, keys, emails and
   * the owner's never-publish names are still redacted, and saves with real account ARNs are refused.
   */
  teaching?: boolean;
  /** Reference fields copied as-is (e.g. a sample chapter's book id). */
  verbatimFields?: readonly string[];
  /** Extra restriction applied for "public_sanitized" records. */
  sanitize?: (rec: Record<string, unknown>) => Record<string, unknown>;
  /** Optional cross-field rule enforced on create/update. Returns an error message or null. */
  validate?: (rec: Record<string, unknown>) => string | null;
}

const NEVER_PUBLIC: readonly string[] = [];

export const ENTITIES = {
  Profile: {
    name: "Profile", path: "profile", schema: S.Profile,
    publicFields: ["fullName", "headline", "summary", "location", "publicEmail", "linkedinUrl", "githubUrl", "primarySkills", "skillGroups", "resumeKey"],
  },
  Experience: {
    name: "Experience", path: "experience", schema: S.Experience,
    publicFields: ["role", "organization", "startDate", "endDate", "responsibilities", "technologies", "achievements", "impact"],
  },
  Achievement: {
    name: "Achievement", path: "achievements", schema: S.Achievement,
    publicFields: ["title", "date", "category", "description", "metricLabel", "metricValue", "sanitizedValue"],
    sanitize: (r) => {
      const { metricValue: _exact, ...rest } = r;
      return rest;
    },
  },
  WorkRecord: {
    name: "WorkRecord", path: "work-records", schema: S.WorkRecord,
    // Work records only ever surface as a sanitized summary; root cause / actions stay private.
    publicFields: ["title", "date", "category", "technologies", "achievementValue"],
    validate: (r) => (r.visibility === "public" ? "Work records can only be published as 'public_sanitized'." : null),
  },
  RosterShift: { name: "RosterShift", path: "roster", schema: S.RosterShift, publicFields: NEVER_PUBLIC },
  Project: {
    name: "Project", path: "projects", schema: S.Project,
    publicFields: ["slug", "title", "tagline", "status", "caseStudy", "awsServices", "screenshotKeys", "demoUrl", "githubUrl", "order"],
    validate: (r) => {
      if (r.visibility === "private") return null;
      const blocked = scanPublicText(r, ["title", "tagline", "caseStudy", "demoUrl", "githubUrl"]).filter((f) => f.severity === "block");
      return blocked.length ? `A public project can't contain this: ${blocked.map((f) => `${f.label} in ${f.field}`).join("; ")}. Remove it or make the project private.` : null;
    },
  },
  ProjectMilestone: { name: "ProjectMilestone", path: "project-milestones", schema: S.ProjectMilestone, publicFields: NEVER_PUBLIC },
  LearningTrack: {
    name: "LearningTrack", path: "learning-tracks", schema: S.LearningTrack,
    publicFields: ["name", "category", "description", "status", "currentLevel", "targetLevel"],
  },
  LearningCategory: { name: "LearningCategory", path: "learning-categories", schema: S.LearningCategory, publicFields: NEVER_PUBLIC },
  Preference: { name: "Preference", path: "preferences", schema: S.Preference, publicFields: NEVER_PUBLIC },
  LearningResource: { name: "LearningResource", path: "learning-resources", schema: S.LearningResource, publicFields: NEVER_PUBLIC },
  LearningActivity: { name: "LearningActivity", path: "learning-activity", schema: S.LearningActivity, publicFields: NEVER_PUBLIC },
  Goal: {
    name: "Goal", path: "goals", schema: S.Goal,
    publicFields: ["title", "category", "status", "targetDate"],
  },
  Milestone: { name: "Milestone", path: "milestones", schema: S.Milestone, publicFields: NEVER_PUBLIC },
  Task: { name: "Task", path: "tasks", schema: S.Task, publicFields: NEVER_PUBLIC },
  ChecklistItem: { name: "ChecklistItem", path: "checklist-items", schema: S.ChecklistItem, publicFields: NEVER_PUBLIC },
  Reminder: { name: "Reminder", path: "reminders", schema: S.Reminder, publicFields: NEVER_PUBLIC },
  NotificationPreference: { name: "NotificationPreference", path: "notification-preferences", schema: S.NotificationPreference, publicFields: NEVER_PUBLIC },
  NotificationLog: { name: "NotificationLog", path: "notification-log", schema: S.NotificationLog, publicFields: NEVER_PUBLIC, serverOnly: true },
  CreatorChannel: { name: "CreatorChannel", path: "creator-channels", schema: S.CreatorChannel, publicFields: NEVER_PUBLIC },
  Character: {
    name: "Character", path: "characters", schema: S.Character, publicFields: NEVER_PUBLIC,
    // A well-known character, or licensed/permission rights, must come with confirmation and a note of the evidence.
    validate: (r) => {
      const issue = characterRightsIssue(r as never);
      return issue && issue !== "Rights aren't confirmed yet." ? issue : null;
    },
  },
  ContentIdea: { name: "ContentIdea", path: "content-ideas", schema: S.ContentIdea, publicFields: NEVER_PUBLIC },
  ContentProject: { name: "ContentProject", path: "content-projects", schema: S.ContentProject, publicFields: NEVER_PUBLIC },
  ContentPipelineStep: {
    name: "ContentPipelineStep", path: "pipeline-steps", schema: S.ContentPipelineStep, publicFields: NEVER_PUBLIC,
    validate: (r) => r.stage === "compliance_review" && r.status === "done" && ((r.checklist as Array<{ done: boolean }> | undefined) ?? []).some((c) => !c.done)
      ? "Tick every item on the compliance checklist before marking the review done." : null,
  },
  PromptTemplate: { name: "PromptTemplate", path: "prompt-templates", schema: S.PromptTemplate, publicFields: NEVER_PUBLIC },
  SocialAccount: { name: "SocialAccount", path: "social-accounts", schema: S.SocialAccount, publicFields: NEVER_PUBLIC },
  SocialPost: {
    name: "SocialPost", path: "social-posts", schema: S.SocialPost, publicFields: NEVER_PUBLIC,
    validate: (r) => checkPost(r as never).filter((c) => c.level === "error").map((c) => c.message).join(" ") || null,
  },
  SocialCampaign: { name: "SocialCampaign", path: "social-campaigns", schema: S.SocialCampaign, publicFields: NEVER_PUBLIC },
  Brand: {
    name: "Brand", path: "brands", schema: S.Brand,
    // The public brand page shows only these; setup progress and posting plans stay private.
    publicFields: ["key", "name", "tagline", "about", "accent", "instagramUrl", "youtubeUrl", "linkedinUrl"],
  },
  AcademyLesson: {
    teaching: true,
    name: "AcademyLesson", path: "academy-lessons", schema: S.AcademyLesson,
    publicFields: ["slug", "title", "domain", "service", "level", "summary", "videoUrl", "certifications", "sections", "order"],
    // /academy/lab, /academy/quiz and /academy/progress are pages, so lessons can't use those addresses.
    validate: (r) => (["lab", "quiz", "progress"].includes(String(r.slug)) ? "That web address is taken by an Academy page. Pick another." : academyPublicBlock(r)),
  },
  LabScenario: {
    teaching: true,
    name: "LabScenario", path: "lab-scenarios", schema: S.LabScenario,
    // Solution fields are public too, but the pages only send them after the learner submits.
    publicFields: ["slug", "title", "level", "services", "summary", "businessImpact", "architecture", "symptoms", "alert", "logs", "metrics", "questions", "order",
      "rootCauses", "commands", "rca", "mitigation", "resolution", "verification", "prevention", "securityCost"],
    validate: (r) => labIssues(r as never).join(" ") || academyPublicBlock(r),
  },
  QuizQuestion: {
    teaching: true,
    name: "QuizQuestion", path: "quiz-questions", schema: S.QuizQuestion,
    publicFields: ["kind", "prompt", "context", "options", "explanation", "reference", "difficulty", "domain", "service", "certifications", "tags"],
    validate: (r) => questionIssues(r as never).join(" ") || academyPublicBlock(r),
  },
  Ebook: {
    teaching: true,
    name: "Ebook", path: "ebooks", schema: S.Ebook,
    // Prices are shown as planned prices only; nothing can be bought until payments are approved.
    publicFields: ["slug", "title", "subtitle", "cert", "certName", "examCode", "examGuideUrl", "authorName", "authorBio", "description", "cover",
      "priceInr", "priceUsd", "discountPercent", "discountEnds", "currentVersion", "releasedAt", "toc", "stats", "order"],
    validate: (r) => ebookPublicIssues(r as never).join(" ") || academyPublicBlock(r),
  },
  EbookChapter: {
    name: "EbookChapter", path: "ebook-chapters", schema: S.EbookChapter, teaching: true, verbatimFields: ["ebookId"],
    // A public chapter is a free sample.
    publicFields: ["ebookId", "order", "title", "kind", "domain", "body", "questions"],
    validate: (r) => (r.visibility && r.visibility !== "private" ? claimIssues(String(r.body ?? "")).join(" ") || academyPublicBlock(r) : null),
  },
  BookOrder: { name: "BookOrder", path: "book-orders", schema: S.BookOrder, publicFields: NEVER_PUBLIC, serverOnly: true },
  EbookRelease: { name: "EbookRelease", path: "ebook-releases", schema: S.EbookRelease, publicFields: NEVER_PUBLIC },
  ContentItem: {
    name: "ContentItem", path: "content-items", schema: S.ContentItem,
    // Scripts, prompts, research, metrics and notes never leave; only the published card does.
    publicFields: ["brand", "title", "platform", "category", "description", "publishedUrl", "thumbnailUrl", "publishDate"],
    validate: (r) => contentItemIssues(r as never).join(" ") || null,
  },
  InterviewExperience: {
    name: "InterviewExperience", path: "interviews", schema: S.InterviewExperience,
    // Only a sanitized lesson can ever be public: company, interviewer, result and feedback never leave.
    publicFields: ["role", "type", "topics", "lessonsLearned"],
    validate: (r) => (r.visibility === "public" ? "Interview records can only be published as a sanitized lesson." : null),
  },
  InterviewQuestion: { name: "InterviewQuestion", path: "interview-questions", schema: S.InterviewQuestion, publicFields: NEVER_PUBLIC },
  AwsAccount: { name: "AwsAccount", path: "aws-accounts", schema: S.AwsAccount, publicFields: NEVER_PUBLIC },
  CostRecord: { name: "CostRecord", path: "cost-records", schema: S.CostRecord, publicFields: NEVER_PUBLIC },
  Budget: { name: "Budget", path: "budgets", schema: S.Budget, publicFields: NEVER_PUBLIC },
  CostSnapshot: { name: "CostSnapshot", path: "cost-snapshots", schema: S.CostSnapshot, publicFields: NEVER_PUBLIC, serverOnly: true },
  CostAnomaly: { name: "CostAnomaly", path: "cost-anomalies", schema: S.CostAnomaly, publicFields: NEVER_PUBLIC },
  OptimizationRecommendation: { name: "OptimizationRecommendation", path: "recommendations", schema: S.OptimizationRecommendation, publicFields: NEVER_PUBLIC },
  FinOpsAction: { name: "FinOpsAction", path: "finops-actions", schema: S.FinOpsAction, publicFields: NEVER_PUBLIC },
  Attachment: { name: "Attachment", path: "attachments", schema: S.Attachment, publicFields: NEVER_PUBLIC },
} as const satisfies Record<string, EntityDef>;

export type EntityName = keyof typeof ENTITIES;

export function entityByPath(path: string): EntityDef | undefined {
  return Object.values(ENTITIES).find((e) => e.path === path);
}

export function isPublishable(def: EntityDef): boolean {
  return def.publicFields.length > 0;
}
