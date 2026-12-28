import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Shared primitives                                                   */
/* ------------------------------------------------------------------ */

/** Every record is private until the owner explicitly approves otherwise. */
export const Visibility = z.enum(["private", "public", "public_sanitized"]);
export type Visibility = z.infer<typeof Visibility>;

export const Priority = z.enum(["low", "medium", "high", "critical"]);
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
export const isoDateTime = z.string().datetime({ offset: true });
const url = z.string().url().max(2048);
const shortText = z.string().trim().min(1).max(200);
const longText = z.string().max(20_000);
const tags = z.array(z.string().trim().min(1).max(40)).max(30).default([]);

/** Fields the server owns. Clients can never set these directly. */
export const SystemFields = z.object({
  id: z.string(),
  ownerId: z.string(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  createdBy: z.string(),
  archived: z.boolean().default(false),
  deletedAt: isoDateTime.nullable().default(null),
  /** Set by the server only when visibility moves away from private via the approval endpoint. */
  visibilityApprovedAt: isoDateTime.nullable().default(null),
  version: z.number().int().nonnegative(),
});
export type SystemFields = z.infer<typeof SystemFields>;

/** Fields the owner edits on every entity. */
const editable = {
  tags,
  notes: longText.optional(),
};
/** Entities that may ever be shown publicly carry a visibility field (default private). */
const publishable = { visibility: Visibility.default("private") };

/* ------------------------------------------------------------------ */
/* Identity & portfolio                                                */
/* ------------------------------------------------------------------ */

export const Profile = z.object({
  ...editable, ...publishable,
  fullName: shortText,
  headline: shortText,
  summary: longText,
  location: z.string().max(120).optional(),
  publicEmail: z.string().email().optional(),
  linkedinUrl: url.optional(),
  githubUrl: url.optional(),
  resumeKey: z.string().max(512).optional(),
  primarySkills: z.array(z.string().max(60)).max(40).default([]),
  skillGroups: z.array(z.object({ category: shortText, skills: z.array(z.string().max(60)).max(40) })).max(20).default([]),
  /** Private: words the project editor warns about before publishing (customer, tenant or internal system names). Never public. */
  neverPublishTerms: z.array(z.string().trim().min(1).max(80)).max(100).default([]),
});

export const Experience = z.object({
  ...editable, ...publishable,
  role: shortText,
  organization: shortText,
  startDate: isoDate,
  endDate: isoDate.nullable().default(null),
  responsibilities: z.array(z.string().max(500)).max(30).default([]),
  technologies: z.array(z.string().max(60)).max(40).default([]),
  achievements: z.array(z.string().max(500)).max(30).default([]),
  impact: longText.optional(),
});

export const Achievement = z.object({
  ...editable, ...publishable,
  title: shortText,
  date: isoDate,
  category: z.enum(["detection", "automation", "monitoring", "cost", "reliability", "mttd", "mttr", "toil", "dashboard", "proactive", "other"]),
  description: longText,
  metricLabel: z.string().max(80).optional(),
  /** Exact value. Never shown when visibility is public_sanitized. */
  metricValue: z.string().max(80).optional(),
  /** What recruiters see when visibility is public_sanitized, e.g. "~40% fewer API calls". */
  sanitizedValue: z.string().max(120).optional(),
  sourceWorkRecordId: z.string().optional(),
});

export const WorkRecord = z.object({
  ...editable, ...publishable,
  title: shortText,
  date: isoDate,
  category: z.enum(["daily", "monitoring", "incident", "alert", "deployment", "investigation", "proactive_ticket", "customer_issue", "infrastructure", "change", "escalation", "automation", "collaboration", "learning"]),
  priority: Priority.default("medium"),
  description: longText,
  rootCause: longText.optional(),
  actionsTaken: longText.optional(),
  resolution: longText.optional(),
  impact: longText.optional(),
  technologies: z.array(z.string().max(60)).max(30).default([]),
  attachmentIds: z.array(z.string()).max(20).default([]),
  achievementValue: z.string().max(200).optional(),
});

export const RosterShift = z.object({
  ...editable,
  date: isoDate,
  shift: z.enum(["morning", "afternoon", "evening", "night", "general"]).optional(),
  status: z.enum(["working", "leave", "holiday", "on_call", "week_off"]).default("working"),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  source: z.enum(["manual", "csv", "upload"]).default("manual"),
  remindBeforeMinutes: z.number().int().min(0).max(1440).optional(),
});

export const Project = z.object({
  ...editable, ...publishable,
  slug: z.string().regex(/^[a-z0-9-]+$/).max(80),
  title: shortText,
  tagline: z.string().max(240),
  status: z.enum(["idea", "planned", "in_progress", "paused", "completed", "archived"]).default("planned"),
  caseStudy: z.object({
    problem: longText, context: longText, architecture: longText, technologies: z.array(z.string().max(60)).max(40),
    implementation: longText, security: longText, reliability: longText, monitoring: longText,
    costConsiderations: longText, challenges: longText, outcome: longText, futureImprovements: longText,
  }).partial().default({}),
  awsServices: z.array(z.string().max(60)).max(40).default([]),
  screenshotKeys: z.array(z.string().max(512)).max(20).default([]),
  /** "" clears a link. */
  demoUrl: url.or(z.literal("")).optional(),
  githubUrl: url.or(z.literal("")).optional(),
  order: z.number().int().default(0),
});

export const ProjectMilestone = z.object({
  ...editable,
  projectId: z.string(), title: shortText, dueDate: isoDate.optional(),
  status: z.enum(["open", "in_progress", "done"]).default("open"),
});

/* ------------------------------------------------------------------ */
/* Learning                                                            */
/* ------------------------------------------------------------------ */

export const LearningStatus = z.enum(["not_started", "planned", "in_progress", "paused", "completed", "archived"]);

export const LearningCategory = z.object({
  ...editable,
  name: shortText,
  order: z.number().int().min(0).max(100_000).default(100),
});

export const LearningTrack = z.object({
  ...editable, ...publishable,
  name: shortText,
  category: shortText,
  /** The sidebar category this topic sits in; older topics only have the category name. */
  categoryId: z.string().max(64).optional(),
  /** Set for a subtopic: the topic it belongs to. */
  parentTopicId: z.string().max(64).optional(),
  order: z.number().int().min(0).max(100_000).default(100),
  description: longText.optional(),
  targetDate: isoDate.optional(),
  priority: Priority.default("medium"),
  currentLevel: z.number().int().min(0).max(5).default(0),
  targetLevel: z.number().int().min(0).max(5).default(3),
  status: LearningStatus.default("planned"),
  estimatedHours: z.number().nonnegative().default(0),
  sequenced: z.boolean().default(false),
  // totalResources / completedResources / progress / completedHours are derived server-side.
});

export const LearningResource = z.object({
  ...editable,
  trackId: z.string(),
  kind: z.enum(["youtube_channel", "youtube_playlist", "youtube_video", "course", "documentation", "article", "github", "file"]),
  title: shortText,
  url,
  order: z.number().int().default(0),
  totalItems: z.number().int().min(1).default(1),
  completedItems: z.number().int().min(0).default(0),
  totalMinutes: z.number().nonnegative().default(0),
  watchedMinutes: z.number().nonnegative().default(0),
  currentItem: z.string().max(200).optional(),
  practiceTask: longText.optional(),
  status: z.enum(["locked", "available", "in_progress", "completed"]).default("available"),
  completedAt: isoDateTime.nullable().default(null),
  syncMode: z.enum(["manual", "youtube_api"]).default("manual"),
  /** Exact length in seconds, read from the player or the YouTube API. */
  durationSec: z.number().nonnegative().optional(),
  /** Parts of the video actually played in the app, in seconds. Server-maintained. */
  watchedRanges: z.array(z.tuple([z.number(), z.number()])).max(500).default([]),
  lastPosition: z.number().nonnegative().default(0),
  bookmarked: z.boolean().default(false),
  /** True when the owner ticked it done (watched elsewhere), not measured in the player. */
  completedManually: z.boolean().default(false),
});

export const LearningActivity = z.object({
  ...editable,
  trackId: z.string(), resourceId: z.string().optional(),
  date: isoDate, minutes: z.number().int().min(1).max(1440),
  itemsCompleted: z.number().int().min(0).default(0),
});

/* ------------------------------------------------------------------ */
/* Goals                                                               */
/* ------------------------------------------------------------------ */

export const GoalStatus = z.enum(["not_started", "in_progress", "blocked", "completed", "archived"]);

export const Goal = z.object({
  ...editable, ...publishable,
  title: shortText,
  description: longText.optional(),
  category: z.enum(["career", "learning", "certifications", "projects", "financial", "content", "social", "health", "personal"]),
  horizon: z.enum(["daily", "weekly", "monthly", "quarterly", "annual", "long_term"]).default("monthly"),
  priority: Priority.default("medium"),
  startDate: isoDate.optional(),
  targetDate: isoDate.optional(),
  status: GoalStatus.default("not_started"),
  dependsOn: z.array(z.string()).max(20).default([]),
  successCriteria: longText.optional(),
  evidence: longText.optional(),
  reminderFrequency: z.enum(["none", "daily", "weekly", "monthly"]).default("none"),
  templateKey: z.string().max(60).optional(),
});

export const Milestone = z.object({
  ...editable,
  goalId: z.string(), title: shortText, targetDate: isoDate.optional(),
  status: GoalStatus.default("not_started"), order: z.number().int().default(0),
});

export const Task = z.object({
  ...editable,
  title: shortText,
  goalId: z.string().optional(), milestoneId: z.string().optional(),
  dueDate: isoDate.optional(), priority: Priority.default("medium"),
  /** Optional time on dueDate (IST). A task with a date is a "plan" in the roster calendar. */
  dueTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  /** Minutes before dueTime to send a WhatsApp reminder; omitted = the default from notification settings. */
  remindBeforeMinutes: z.number().int().min(0).max(1440).optional(),
  status: z.enum(["todo", "doing", "done"]).default("todo"),
  completedAt: isoDateTime.nullable().default(null),
});

export const ChecklistItem = z.object({
  ...editable,
  taskId: z.string(), label: shortText, done: z.boolean().default(false), order: z.number().int().default(0),
});

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

export const NotificationType = z.enum([
  "goal_deadline", "task_overdue", "learning_reminder", "daily_learning_target", "weekly_learning_summary",
  "course_milestone", "shift_reminder", "interview_upcoming", "post_scheduled", "post_failed",
  "youtube_deadline", "project_milestone", "finops_budget", "finops_anomaly", "finops_savings",
  "weekly_summary", "monthly_report", "daily_briefing", "plan_reminder", "roster_upload",
]);

export const Reminder = z.object({
  ...editable,
  type: NotificationType,
  subjectEntity: z.string(), subjectId: z.string(),
  fireAt: isoDateTime,
  repeat: z.enum(["none", "daily", "weekly", "monthly"]).default("none"),
  channel: z.enum(["whatsapp", "email", "in_app"]).default("whatsapp"),
  status: z.enum(["scheduled", "sent", "cancelled", "failed"]).default("scheduled"),
});

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time, for example 21:00.");
export const NotificationPreference = z.object({
  ...editable,
  whatsappNumber: z.string().regex(/^\+[1-9]\d{7,14}$/, "Use E.164 format, e.g. +9198xxxxxxxx").optional(),
  whatsappOptInAt: isoDateTime.nullable().default(null),
  timezone: z.string().default("Asia/Kolkata"),
  enabledTypes: z.array(NotificationType).default([]),
  quietHours: z.object({ start: z.string(), end: z.string() }).default({ start: "22:30", end: "07:00" }),
  dailyLimit: z.number().int().min(1).max(50).default(8),
  weeklySummaryDay: z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]).default("sun"),
  preferredTime: z.string().regex(/^\d{2}:\d{2}$/).default("08:30"),
  provider: z.enum(["meta_cloud", "twilio"]).default("meta_cloud"),
  maxRetries: z.number().int().min(0).max(10).default(3),
  /** Daily schedule message: which shift and which plans. */
  briefingEnabled: z.boolean().default(true),
  briefingTime: hhmm.default("21:00"),
  briefingFor: z.enum(["today", "tomorrow"]).default("tomorrow"),
  /** Reminder before each shift starts; a roster day's remindBeforeMinutes overrides it. 0 = off. */
  shiftReminderMinutes: z.number().int().min(0).max(1440).default(60),
  /** Reminder before a timed plan; a plan's own remindBeforeMinutes overrides it. 0 = off. */
  planReminderMinutes: z.number().int().min(0).max(1440).default(30),
  /** Weekly nudge when next week's roster is missing. */
  rosterNudgeEnabled: z.boolean().default(true),
  rosterNudgeDay: z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]).default("sat"),
  rosterNudgeTime: hhmm.default("18:00"),
  paused: z.boolean().default(false),
});

export const NotificationLog = z.object({
  ...editable,
  type: NotificationType, channel: z.enum(["whatsapp", "email", "in_app"]),
  idempotencyKey: z.string(), provider: z.string().optional(), providerMessageId: z.string().optional(),
  status: z.enum(["queued", "sent", "delivered", "read", "failed", "dead_lettered", "suppressed"]),
  attempts: z.number().int().default(0), failureReason: z.string().max(500).optional(),
  /** The text as the owner will read it, kept for the delivery history. */
  message: z.string().max(1500).optional(),
  scheduledFor: isoDateTime.optional(),
  template: z.string().max(100).optional(),
});

/* ------------------------------------------------------------------ */
/* Creator studio                                                      */
/* ------------------------------------------------------------------ */

export const ContentRights = z.enum(["original", "licensed", "public_domain", "permission_received", "rights_not_confirmed"]);

export const CreatorChannel = z.object({
  ...editable,
  name: shortText, platform: z.enum(["youtube", "instagram"]),
  niche: z.string().max(200).optional(), audienceAge: z.string().max(40).optional(),
  roadmapStep: z.number().int().min(1).max(15).default(1),
  /** Roadmap steps (1-15) marked done. */
  roadmapDone: z.array(z.number().int().min(1).max(15)).max(15).default([]),
  /** Stored as configuration because platform thresholds change. */
  monetizationThresholds: z.record(z.string(), z.number()).default({}),
});

export const Character = z.object({
  ...editable,
  channelId: z.string(), name: shortText,
  personality: longText.optional(), appearance: longText.optional(), bible: longText.optional(),
  rights: ContentRights.default("original"),
  rightsEvidence: z.string().max(1000).optional(),
  /** Required to be true when rights is anything other than original/public_domain. */
  rightsConfirmed: z.boolean().default(false),
});

export const ContentIdea = z.object({
  ...editable, channelId: z.string().optional(), title: shortText, pitch: longText.optional(),
});

export const PipelineStage = z.enum([
  "idea", "research", "character_design", "story_outline", "script", "storyboard", "scene_design", "voiceover",
  "animation", "music_sfx", "editing", "thumbnail", "title_description", "compliance_review", "approval",
  "scheduled", "published", "performance_review", "archived",
]);

export const ContentProject = z.object({
  ...editable,
  channelId: z.string(), title: shortText, stage: PipelineStage.default("idea"),
  characterIds: z.array(z.string()).max(20).default([]), dueDate: isoDate.optional(),
  madeForKids: z.boolean().default(true),
});

export const ContentPipelineStep = z.object({
  ...editable,
  contentProjectId: z.string(), stage: PipelineStage, owner: z.string().max(80).default("owner"),
  status: z.enum(["todo", "doing", "blocked", "done"]).default("todo"),
  dueDate: isoDate.optional(),
  checklist: z.array(z.object({ label: z.string().max(200), done: z.boolean() })).max(40).default([]),
  promptTemplateId: z.string().optional(),
  approval: z.enum(["pending", "approved", "changes_requested"]).default("pending"),
  fileIds: z.array(z.string()).max(40).default([]),
  notes: longText.optional(),
});

export const PromptTemplate = z.object({
  ...editable,
  key: z.string().regex(/^[a-z0-9_]+$/).max(60), title: shortText,
  category: z.enum(["channel", "character", "story", "script", "storyboard", "image", "animation", "audio", "thumbnail", "metadata", "social", "analytics", "plan", "research", "safety", "academy", "ebook"]),
  body: longText, variables: z.array(z.string().max(40)).max(30).default([]),
});

/* ------------------------------------------------------------------ */
/* Social                                                              */
/* ------------------------------------------------------------------ */

export const SocialPlatform = z.enum(["linkedin", "instagram", "youtube", "youtube_shorts", "instagram_reels"]);

export const SocialAccount = z.object({
  ...editable,
  platform: SocialPlatform, handle: shortText,
  purpose: z.enum(["cloud_devops", "lifestyle", "devops_memes", "kids_brand"]),
  /** Pointer into Secrets Manager. Tokens themselves are never stored in the table. */
  credentialSecretArn: z.string().max(2048).optional(),
  publishingMode: z.enum(["api", "manual"]).default("manual"),
});

export const SocialPost = z.object({
  ...editable,
  platform: SocialPlatform, accountId: z.string(), pillar: z.string().max(80).optional(),
  postType: z.enum(["text", "image", "carousel", "video", "reel", "short", "meme", "article"]),
  caption: z.string().max(3000), mediaKeys: z.array(z.string()).max(10).default([]),
  hashtags: z.array(z.string().max(60)).max(30).default([]),
  callToAction: z.string().max(200).optional(), scheduledAt: isoDateTime.optional(),
  status: z.enum(["idea", "draft", "review", "approved", "scheduled", "publishing", "published", "failed", "archived"]).default("idea"),
  campaignId: z.string().optional(), memeCategory: z.string().max(60).optional(),
  /** Set when you mark a post as published (manually, until a platform API is connected). */
  publishedAt: isoDateTime.optional(), publishedUrl: url.or(z.literal("")).optional(),
});

export const SocialCampaign = z.object({
  ...editable, name: shortText, startDate: isoDate.optional(), endDate: isoDate.optional(), goal: z.string().max(500).optional(),
});

/* ------------------------------------------------------------------ */
/* Interviews                                                          */
/* ------------------------------------------------------------------ */

export const InterviewExperience = z.object({
  ...editable, ...publishable,
  company: shortText, role: shortText, date: isoDate, round: z.string().max(80),
  type: z.enum(["recruiter", "technical", "managerial", "system_design", "cloud_architecture", "devops", "sre", "aws", "linux", "networking", "kubernetes", "terraform", "behavioral", "hr"]),
  interviewer: z.string().max(120).optional(), topics: z.array(z.string().max(60)).max(30).default([]),
  difficulty: z.number().int().min(1).max(5).default(3), confidence: z.number().int().min(1).max(5).default(3),
  result: z.enum(["pending", "passed", "rejected", "withdrawn", "offer"]).default("pending"),
  feedback: longText.optional(), lessonsLearned: longText.optional(), followUps: longText.optional(),
});

export const InterviewQuestion = z.object({
  ...editable,
  experienceId: z.string().optional(),
  category: z.enum(["aws", "cloud_ops", "devops", "sre", "linux", "networking", "terraform", "docker", "kubernetes", "python", "databases", "security", "finops", "monitoring", "incident_management"]),
  question: z.string().min(5).max(2000), myAnswer: longText.optional(), recommendedAnswer: longText.optional(),
  difficulty: z.number().int().min(1).max(5).default(3), answerScore: z.number().min(0).max(10).optional(),
  nextReviewAt: isoDate.optional(),
});

/* ------------------------------------------------------------------ */
/* FinOps                                                              */
/* ------------------------------------------------------------------ */

export const AwsAccount = z.object({
  ...editable,
  alias: shortText,
  accountId: z.string().regex(/^\d{12}$/),
  /** Read-only cross-account role. No access keys are ever stored. */
  readOnlyRoleArn: z.string().regex(/^arn:aws:iam::\d{12}:role\/.+$/),
  externalIdSecretArn: z.string().optional(),
  organizationalUnit: z.string().max(120).optional(),
  isSampleData: z.boolean().default(false),
});

export const CostRecord = z.object({
  ...editable,
  accountId: z.string(), date: isoDate, service: z.string().max(120), region: z.string().max(40),
  usageType: z.string().max(200).optional(), purchaseOption: z.string().max(40).optional(),
  costTags: z.record(z.string(), z.string()).default({}),
  unblendedCostUsd: z.number(), amortizedCostUsd: z.number().optional(),
  isSampleData: z.boolean().default(false),
});

export const Budget = z.object({
  ...editable,
  name: shortText, scope: z.string().max(200).default("all"), monthlyLimitUsd: z.number().positive(),
  alertThresholdsPct: z.array(z.number().min(1).max(200)).default([50, 80, 100]),
  /** Pull fresh numbers from Cost Explorer once a day (each pull costs a few cents in API fees). */
  autoRefreshDaily: z.boolean().default(false),
});

/** Latest pull from AWS Cost Explorer (one record, id "latest"). Written only by the server. */
const ServiceCosts = z.record(z.string().max(200), z.number());
export const CostSnapshot = z.object({
  ...editable,
  takenAt: isoDateTime,
  currency: z.string().min(3).max(8).default("USD"),
  accountId: z.string().max(20).optional(),
  daily: z.array(z.object({ date: isoDate, services: ServiceCosts })).max(70),
  monthly: z.array(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/), services: ServiceCosts })).max(13),
  forecast: z.number().nullable().default(null),
  isSampleData: z.boolean().default(false),
});

export const CostAnomaly = z.object({
  ...editable,
  accountId: z.string(), service: z.string(), detectedAt: isoDateTime,
  expectedUsd: z.number(), actualUsd: z.number(), impactUsd: z.number(),
  rootCause: z.string().max(2000).optional(),
  status: z.enum(["open", "investigating", "expected", "resolved"]).default("open"),
});

export const RecommendationStatus = z.enum(["new", "under_review", "approved", "rejected", "in_progress", "implemented", "verified", "closed"]);

export const OptimizationRecommendation = z.object({
  ...editable,
  kind: z.enum([
    "ec2_underutilized", "ebs_unattached", "ebs_old_snapshot", "elb_idle", "rds_underutilized", "nat_idle",
    "cw_log_retention", "cw_log_ingestion", "eip_unused", "lambda_pc_unused", "s3_storage_class", "s3_lifecycle_missing",
    "sp_low_coverage", "ri_low_utilization", "untagged", "cross_region_transfer", "apigw_high_usage",
    "dynamodb_capacity", "opensearch_rightsizing",
  ]),
  resourceId: z.string().max(512), accountId: z.string(), region: z.string().max(40),
  currentMonthlyUsd: z.number().nonnegative(), optimizedMonthlyUsd: z.number().nonnegative(),
  risk: z.enum(["low", "medium", "high"]), confidence: z.enum(["low", "medium", "high"]),
  recommendedAction: longText, owner: z.string().max(120).optional(),
  status: RecommendationStatus.default("new"), dueDate: isoDate.optional(), evidence: longText.optional(),
  isSampleData: z.boolean().default(false),
});

export const FinOpsAction = z.object({
  ...editable,
  recommendationId: z.string(), owner: z.string().max(120),
  expectedSavingsUsd: z.number().nonnegative(), actualSavingsUsd: z.number().nonnegative().optional(),
  implementedOn: isoDate.optional(), validatedOn: isoDate.optional(),
  rollbackPlan: longText, risk: z.enum(["low", "medium", "high"]), evidence: longText.optional(),
  approval: z.enum(["pending", "approved", "rejected"]).default("pending"),
});

/* ------------------------------------------------------------------ */
/* Cross-cutting                                                       */
/* ------------------------------------------------------------------ */

export const Attachment = z.object({
  ...editable,
  fileName: z.string().max(255), contentType: z.string().max(120), sizeBytes: z.number().int().max(50 * 1024 * 1024),
  s3Key: z.string().max(1024), linkedEntity: z.string().optional(), linkedId: z.string().optional(),
});

export const AuditLog = z.object({
  actor: z.string(), action: z.string(), entity: z.string(), entityId: z.string(),
  requestId: z.string(), at: isoDateTime, diff: z.record(z.string(), z.unknown()).optional(),
});

/* ------------------------------------------------------------------ */
/* Brands and content pipeline (Phase 2)                               */
/* ------------------------------------------------------------------ */

export const BrandKey = z.enum(["kids", "cloud"]);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #22C55E");
const optUrl = url.or(z.literal("")).optional();

export const Brand = z.object({
  ...editable, ...publishable,
  key: BrandKey,
  name: shortText,
  tagline: z.string().max(200).optional(),
  about: z.string().max(2000).optional(),
  accent: hex.default("#3FB950"),
  instagramUrl: optUrl, youtubeUrl: optUrl, linkedinUrl: optUrl,
  /** Planned posting days, 0 = Sunday. */
  postingDays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  /** Setup checklist keys ticked off (see BRAND_SETUP). */
  setupDone: z.array(z.string().max(40)).max(20).default([]),
});

export const ContentStage = z.enum(["idea", "research", "script", "video", "editing", "review", "scheduled", "published", "analysis"]);

export const ContentItem = z.object({
  ...editable, ...publishable,
  brand: BrandKey,
  title: shortText,
  platform: z.enum(["instagram", "instagram_reels", "youtube", "youtube_shorts", "website", "academy"]),
  category: z.string().max(40),
  stage: ContentStage.default("idea"),
  /** One or two sentences shown on the public brand page once published. */
  description: z.string().max(400).optional(),
  research: longText.optional(),
  script: longText.optional(),
  aiPrompt: longText.optional(),
  thumbnailUrl: optUrl,
  videoUrl: optUrl,
  caption: z.string().max(2200).optional(),
  hashtags: z.array(z.string().max(60)).max(30).default([]),
  publishDate: isoDate.optional(),
  publishedUrl: optUrl,
  metrics: z.object({
    views: z.number().int().nonnegative().optional(),
    likes: z.number().int().nonnegative().optional(),
    comments: z.number().int().nonnegative().optional(),
    shares: z.number().int().nonnegative().optional(),
    watchMinutes: z.number().nonnegative().optional(),
  }).default({}),
  improvements: longText.optional(),
});

/* ------------------------------------------------------------------ */
/* Cloud Academy, Scenario Lab, quizzes (Phase 3)                      */
/* ------------------------------------------------------------------ */

const academySlug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens").max(80);
export const AcademyDomain = z.enum(["aws", "devops", "sre", "platform", "ai"]);
export const AcademyLevel = z.enum(["beginner", "intermediate", "advanced", "expert"]);
export const CertKey = z.enum(["clf", "saa", "dva", "soa"]);

export const AcademyLesson = z.object({
  ...editable, ...publishable,
  slug: academySlug,
  title: shortText,
  domain: AcademyDomain,
  service: z.string().trim().min(1).max(60),
  level: AcademyLevel.default("beginner"),
  summary: z.string().max(400).optional(),
  videoUrl: url.or(z.literal("")).optional(),
  certifications: z.array(CertKey).max(4).default([]),
  sections: z.array(z.object({ title: z.string().trim().min(1).max(120), body: longText })).max(30).default([]),
  order: z.number().int().min(0).max(10_000).default(100),
});

export const LabScenario = z.object({
  ...editable, ...publishable,
  slug: academySlug,
  title: shortText,
  level: AcademyLevel.default("intermediate"),
  services: z.array(z.string().max(40)).max(10).default([]),
  summary: z.string().max(400).optional(),
  businessImpact: longText.optional(),
  architecture: longText.optional(),
  symptoms: z.array(z.string().max(400)).max(20).default([]),
  alert: longText.optional(),
  logs: longText.optional(),
  metrics: z.array(z.object({
    name: z.string().max(80), unit: z.string().max(20).default(""),
    points: z.array(z.number()).min(2).max(120), threshold: z.number().optional(),
  })).max(6).default([]),
  questions: z.array(z.string().max(400)).max(12).default([]),
  rootCauses: z.array(z.object({ cause: z.string().max(300), correct: z.boolean().default(false), why: z.string().max(1000).default("") })).max(8).default([]),
  commands: longText.optional(),
  rca: longText.optional(),
  mitigation: longText.optional(),
  resolution: longText.optional(),
  verification: longText.optional(),
  prevention: longText.optional(),
  securityCost: longText.optional(),
  order: z.number().int().min(0).max(10_000).default(100),
});

export const QuizQuestion = z.object({
  ...editable, ...publishable,
  kind: z.enum(["single", "multi", "truefalse", "scenario", "architecture", "troubleshooting"]).default("single"),
  prompt: z.string().trim().min(1).max(4000),
  context: z.string().max(6000).optional(),
  options: z.array(z.object({ id: z.string().regex(/^[a-z0-9]{1,8}$/), text: z.string().trim().min(1).max(600), correct: z.boolean().default(false), why: z.string().max(1000).default("") })).min(2).max(8),
  explanation: z.string().max(4000).default(""),
  reference: url.or(z.literal("")).optional(),
  difficulty: AcademyLevel.default("beginner"),
  domain: AcademyDomain.default("aws"),
  service: z.string().trim().min(1).max(60),
  certifications: z.array(CertKey).max(4).default([]),
  tags: z.array(z.string().max(40)).max(12).default([]),
  /** Key of the starter item this came from, so re-adding the starter pack skips it. */
  starterKey: z.string().max(60).optional(),
});

/* ------------------------------------------------------------------ */
/* eBooks (Phase 4)                                                    */
/* ------------------------------------------------------------------ */

const ebQuestion = z.object({
  prompt: z.string().trim().min(1).max(3000),
  options: z.array(z.object({ text: z.string().trim().min(1).max(600), correct: z.boolean().default(false) })).min(2).max(8),
  explanation: z.string().max(3000).default(""),
  domain: z.string().max(120).optional(),
});

export const Ebook = z.object({
  ...editable, ...publishable,
  slug: academySlug,
  title: shortText,
  subtitle: z.string().max(200).optional(),
  cert: z.enum(["clf", "saa", "dva", "soa", "other"]).default("other"),
  certName: z.string().max(160).optional(),
  examCode: z.string().max(20).optional(),
  examGuideUrl: url.or(z.literal("")).optional(),
  examCheckedAt: isoDate.optional(),
  authorName: z.string().max(120).optional(),
  authorBio: z.string().max(1200).optional(),
  description: z.string().max(4000).optional(),
  cover: z.object({
    style: z.enum(["band", "grid", "terminal"]).default("band"),
    accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#3FB950"),
    background: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0D1117"),
  }).default({}),
  status: z.enum(["draft", "writing", "review", "ready", "published"]).default("draft"),
  priceInr: z.number().int().min(0).max(1_000_000).optional(),
  priceUsd: z.number().int().min(0).max(100_000).optional(),
  discountPercent: z.number().int().min(0).max(90).optional(),
  discountEnds: isoDate.optional(),
  currentVersion: z.string().max(20).optional(),
  releasedAt: isoDateTime.optional(),
  /** Contents and counts as of the latest release; this is what the store shows. */
  toc: z.array(z.object({ title: z.string().max(200), kind: z.string().max(20) })).max(200).default([]),
  stats: z.object({ chapters: z.number().int(), words: z.number().int(), questions: z.number().int(), pagesEstimate: z.number().int() }).partial().default({}),
  order: z.number().int().min(0).max(10_000).default(100),
});

export const EbookChapter = z.object({
  ...editable, ...publishable,
  ebookId: z.string(),
  order: z.number().int().min(0).max(10_000).default(100),
  title: shortText,
  kind: z.enum(["chapter", "questions", "scenario", "revision", "mock"]).default("chapter"),
  domain: z.string().max(120).optional(),
  status: z.enum(["draft", "review", "final"]).default("draft"),
  body: z.string().max(60_000).default(""),
  questions: z.array(ebQuestion).max(80).default([]),
});

export const EbookRelease = z.object({
  ...editable,
  ebookId: z.string(),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "Use a version like 1.0.0"),
  releaseNotes: z.string().max(4000).default(""),
  releasedAt: isoDateTime,
  stats: z.object({ chapters: z.number().int(), words: z.number().int(), questions: z.number().int(), pagesEstimate: z.number().int() }).partial().default({}),
  toc: z.array(z.object({ title: z.string().max(200), kind: z.string().max(20) })).max(200).default([]),
});

/** A sale, written only by the server after checking with the payment provider. No card data is ever held. */
export const BookOrder = z.object({
  ...editable,
  ebookId: z.string(), slug: z.string().max(120), title: z.string().max(300), bookVersion: z.string().max(20).optional(),
  email: z.string().email().max(200),
  amountPaise: z.number().int().min(100), currency: z.literal("INR"),
  status: z.enum(["created", "paid", "refunded", "failed"]).default("created"),
  providerOrderId: z.string().max(80), providerPaymentId: z.string().max(80).optional(),
  paidAt: isoDateTime.optional(), refundedAt: isoDateTime.optional(), emailedAt: isoDateTime.optional(),
  downloads: z.number().int().min(0).default(0), lastDownloadAt: isoDateTime.optional(),
});

/** Small owner settings, one record per key (learning threshold, dashboard layout, …). */
export const Preference = z.object({
  ...editable,
  key: z.string().regex(/^[a-z0-9_.-]{1,60}$/),
  value: z.unknown(),
});
