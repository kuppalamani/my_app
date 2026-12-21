# Data model

All data lives in one DynamoDB table (on-demand capacity, KMS customer-managed key, point-in-time recovery, TTL on `ttl`). Entity shapes are Zod schemas in `packages/core/src/schemas.ts`; the API validates every write against them with `.strict()`, so unknown or server-owned fields are rejected rather than silently stored.

## Keys

| Item | PK | SK | Notes |
|---|---|---|---|
| Owner record | `OWNER#<sub>` | `<Entity>#<uuid>` | Full record, private |
| Public projection | `PUBLIC` | `<Entity>#<uuid>` | Allowlisted, redacted copy; only partition the public Lambda can read |
| Audit entry | `OWNER#<sub>` | `AUDIT#<iso>#<requestId>#<Entity>` | TTL ≈ 400 days |
| Settings | `OWNER#<sub>` | `SETTINGS#redaction` | Customer/tenant denylist for redaction |
| Contact message | `CONTACT` | `<iso>#<uuid>` | Write-only for the public Lambda |
| Rate counter | `RATE#<sha256(ip)>` | `<yyyy-mm-ddThh>` | TTL 2 h; raw IPs are not stored |
| Idempotency key (phase 5) | `IDEMP#<key>` | `IDEMP` | TTL; prevents duplicate notifications/posts |

| Index | Partition | Sort | Serves |
|---|---|---|---|
| GSI1 | `OWNER#<sub>#<Entity>` | `<sortDate>#<id>` | "List my goals / shifts / work records, newest first" |
| GSI2 | `PARENT#<parentId>` | `<Entity>#<order:6>#<id>` | "Milestones of a goal", "resources of a track", in order |

The sort date per entity is configured in `SORT_DATE_FIELD` (for example `date` for work records, `targetDate` for goals, `fireAt` for reminders) and falls back to `createdAt`. Parent links are configured in `PARENT_FIELD`. Because GSI2 is keyed by parent ID only, list results are re-checked against the caller's `PK`.

## Common fields

Every record carries `id`, `ownerId`, `createdAt`, `updatedAt`, `createdBy`, `version` (optimistic concurrency via `If-Match`), `archived`, `deletedAt` (soft delete), `tags` and `notes`. Entities that can appear publicly also carry `visibility` (`private` · `public` · `public_sanitized`, default `private`) and the server-set `visibilityApprovedAt`.

## Entities and public exposure

| Entity | Can be public? | Public fields |
|---|---|---|
| Profile | Yes | name, headline, summary, location, public email, LinkedIn, GitHub, skills, résumé key |
| Experience | Yes | role, organization, dates, responsibilities, technologies, achievements, impact |
| Achievement | Yes | title, date, category, description, metric label; exact `metricValue` only when fully public, otherwise `sanitizedValue` |
| Project | Yes | slug, title, tagline, status, case study, AWS services, screenshots, demo, GitHub |
| LearningTrack | Yes | name, category, description, status, levels |
| Goal | Yes | title, category, status, target date |
| WorkRecord | Sanitized only | title, date, category, technologies, achievement value (never root cause or actions) |
| InterviewExperience | Sanitized only | role, type, topics, lessons learned (never company, interviewer, result, feedback) |
| RosterShift, ProjectMilestone, LearningResource, LearningActivity, Milestone, Task, ChecklistItem, Reminder, NotificationPreference, NotificationLog, CreatorChannel, Character, ContentIdea, ContentProject, ContentPipelineStep, PromptTemplate, SocialAccount, SocialPost, SocialCampaign, InterviewQuestion, AwsAccount, CostRecord, Budget, CostAnomaly, OptimizationRecommendation, FinOpsAction, Attachment | Never | — |

Projection also runs redaction over every string: ARNs, 12-digit account IDs, UUIDs, `tenant id …` patterns, IPv4 addresses, AWS access key IDs, email addresses (except the profile's public email) and any term in the owner's denylist.

## Rules enforced in the API

Characters with rights other than `original` or `public_domain` cannot be saved unless `rightsConfirmed` is true. Work records and interview records reject plain `public` visibility. `AwsAccount` stores a read-only role ARN and a pointer to an external-ID secret, never access keys; `SocialAccount` stores a Secrets Manager ARN, never tokens. Monetization thresholds are stored as data on `CreatorChannel` rather than hard-coded. FinOps entities carry `isSampleData`, which the UI surfaces as a label.

## Derived values

Learning-track progress is item-weighted across resources (`trackProgress`), sequenced tracks unlock the next resource by order (`nextUnlock`), and goal progress rolls up equally from milestones (`goalProgress`). All three are unit tested in `packages/core/test`. The API owns a track's derived fields (`totalResources`, `completedResources`, `progressPct`, `completedHours`, `status`, `lastActivityAt`): it recomputes them after every resource change and rejects them in client writes with 422. Each completion or time entry writes a `LearningActivity` row dated in IST, which feeds the week chart and streak.

## Work, achievements and roster

- **WorkRecord** is private by default and can only be published as `public_sanitized`. The public projection carries just `title`, `date`, `category`, `technologies` and `achievementValue`; description, root cause, actions, resolution and impact never leave the owner partition. The portfolio shows these under "Recent work".
- **Achievement** keeps an exact `metricValue` that is dropped whenever it is published as `public_sanitized`; recruiters see `sanitizedValue`. `sourceWorkRecordId` links an achievement to the work record it came from.
- **RosterShift** is one record per date and is never public. CSV import (`parseRosterCsv`) accepts ISO or day-first dates, shift names or codes (M, A, E, N, G, WO, L, H, OC), and fills missing times from `SHIFT_DEFAULTS`. Night shifts whose end is before the start run past midnight; `nextShift` and `shiftWindow` work in IST.

## Projects

- **Project** `slug` is unique per owner (409 `slug_taken`) because it is the public address `/projects/<slug>`. `order` sets the portfolio order. `demoUrl` and `githubUrl` accept `""` to clear a link.
- The case study has eleven optional sections (`CASE_STUDY_SECTIONS`); Problem, Architecture and Outcome plus a tagline are needed before the editor lets you publish (`projectReadiness`). The `monitoring` key is shown as "Observability".
- **ProjectMilestone** (parent `projectId`) is never public.

## Interview vault

- **InterviewExperience** (company, role, round, type, result, feedback, lessons, follow-ups) is private. Only a sanitized lesson could ever be public, and the app offers no publish action for it.
- **InterviewQuestion** can link to the interview it was asked in (`experienceId`). Practice state (`ease`, `intervalDays`, `reviewCount`, `lapses`, `answerScore`, `lastReviewedAt`, `nextReviewAt`) is written only by `POST /v1/interview-questions/{id}/review`, using `scheduleReview` in `packages/core/src/interview.ts` (a light SM-2: a miss comes back tomorrow, good answers space out to as much as 180 days). Client writes of those fields are rejected with 422.
- Mastery: new (never reviewed), learning (interval under 7 days), strong (7 to 20), mastered (21 or more).

## Creator studio

- `CreatorChannel` keeps `roadmapDone` (step numbers of the 15-step setup roadmap) and `monetizationThresholds`, a free-form map the owner edits. No platform rule is hard-coded.
- `Character.rights` is one of original, public domain, licensed, permission received, rights not confirmed. Licensed and permission received need `rightsConfirmed` and `rightsEvidence`. A name that matches a well-known franchise character is refused unless it is licensed or has permission with proof. "Rights not confirmed" saves, but blocks the video.
- `ContentProject` has one `ContentPipelineStep` per stage (19), each with owner, status, due date, checklist, notes and approval. Moving to Approval or later is blocked until the made-for-kids compliance step is done with every item ticked and every character's rights are clear.
- `PromptTemplate` bodies use `{{variable}}` fill-ins; 26 templates are seeded.

## Social studio

- `SocialPost` moves idea → draft → review → approved → scheduled → published (or failed, archived). Caption length and hashtag count are checked against each platform's limit, and posts past draft need a caption and an account.
- Publishing is manual until an official API is connected: copy the caption, post it on the platform, then mark it published with an optional https link (`publishedAt`, `publishedUrl`). Nothing claims one-click publishing.

## FinOps

- `CostSnapshot` (one record, id `latest`) holds the last Cost Explorer pull: daily cost per service since the start of last month, monthly cost per service for six months, and the forecast for the rest of this month. It's `serverOnly`: the generic API refuses writes, so only `POST /v1/finops/refresh` and the daily job change it.
- `Budget` sets the monthly limit, alert levels (% of budget) and `autoRefreshDaily`.
- Costs are usage before credits and refunds, so each service shows what it consumed.

## Learning uploads

`LearningResource.kind = "file"` points at `/api/files/learning/<trackId>/<uuid>/<name>`. The file sits in private Vercel Blob storage (or `apps/web/.data/uploads` locally) and is served only after the owner session is checked.
