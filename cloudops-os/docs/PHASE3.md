# Phase 3: Cloud Academy, CloudOps Scenario Lab and quizzes

## What changed
- **Owner editor** at `/app/academy` (sidebar → content → academy, or type `academy`):
  - Lessons: domain, service, level, certifications, YouTube video, and sections ("Add the 17 standard sections" fills the brief's layout).
  - Scenario Lab: impact, architecture, symptoms, alert, logs, metrics (drawn as graphs), investigation questions,
    possible root causes (tick the real one), commands, RCA, mitigation, resolution, verification, prevention, security and cost.
  - Questions: multiple choice, multiple answer, true/false, scenario, architecture, troubleshooting; per-option reasons,
    explanation, documentation link, difficulty, domain, service, certifications, tags.
  - Starter pack: 3 lessons (EC2, IAM, CloudWatch), 6 incidents, 32 questions, added as **private drafts**.
  - Publish one by one, or "Publish all drafts" with a confirmation.
- **Public Academy** (no sign-in, no cookies):
  - `/academy` home, `/academy/<lesson>` lesson pages with contents list, video, mark complete, bookmark, "practise this service".
  - `/academy/lab` and `/academy/lab/<incident>`: learners pick root causes and submit **before** the analysis is sent.
  - `/academy/quiz`: practice (check each answer), timed exam (90 s per question, auto-submits), daily challenge (same 5 for everyone each day),
    filters by domain, service, certification, difficulty, and "only questions I got wrong". Review shows why each option is right or wrong.
  - `/academy/progress`: accuracy, time, topic bars (weakest first), weak areas, recommendations, exam readiness (clearly marked as an estimate), past attempts, bookmarks.
  - `/cloud` now links to the Academy.
- **Fix from Phase 2**: brand page thumbnails now use YouTube's own thumbnail (the only image host the security policy allows).
  The `/kids` page loads nothing from other sites, not even thumbnails.

## Safety rules
- Answers are graded on the server (`/api/academy/grade`, `/api/academy/lab/<slug>`); the quiz page never receives correct flags,
  reasons or explanations, and the lab page never receives the solution before submission.
- The open `/public/portfolio` endpoint (AWS mode) strips quiz answers and lab solutions.
- Every public save of a lesson, incident or question is scanned; access keys, passwords and ARNs with real account IDs are refused.
- Starter content uses made-up names, documentation IP ranges and `<ACCOUNT_ID>` placeholders.
- Lesson addresses `lab`, `quiz` and `progress` are reserved.

## Database changes
New record types `AcademyLesson`, `LabScenario`, `QuizQuestion` in the existing store. No migration, no new tables.

## Configuration
Nothing new.

## Tests
- core 83 passed (grading, answer stripping, daily pick, lab scoring, every starter item valid and safe, reserved slugs).
- api 68 passed (drafts stay private, bad questions and scenarios refused, open endpoint hides answers and solutions).
- Lint, typecheck and production build pass.
- Browser: starter pack added (41 drafts), drafts hidden publicly, publish all, page source checked for answers and solutions (none),
  lab attempt and reveal, timed quiz and review, daily challenge, mark complete, progress page, secret-scan refusal in the editor.

## Limits
- Learner progress lives in each learner's browser. Accounts (enrol, sync across devices, notes) need learner sign-up,
  which needs a verified email domain in Resend first.
- Video upload and transcripts are not in this phase; lessons embed YouTube links.
- On the AWS deployment mode, grading would need its own endpoint (the open endpoint no longer carries answers). Vercel mode is unaffected.
- Daily challenge picks from all published questions; it changes at midnight India time.
- The starter content is a starting point: read it and check against current AWS documentation before publishing.

## Rollback
`git checkout v5-phase2` (tag before pushing). New records are ignored by older code.
