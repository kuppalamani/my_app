# Implementation roadmap

Status as of this release: Phases 1 and 4 are complete; most of Phases 2, 3 and 5 and the first part of Phase 6 are in place. The app deploys to Vercel + Neon (free tiers) or to AWS.

| Phase | Scope | Status |
|---|---|---|
| 1. Foundation | Design system and glass layers, navigation, responsive shell, Cognito auth, single-table data model for all 37 entities, generic owner API, public projection, private route protection, Terraform, CI/CD | Done |
| 2. Personal productivity | Dashboard (done), Goals with milestones, templates, list and board views (done); Projects and case-study editor (done), Work records and achievements (done), Shift roster with CSV import (done), Learning tracker with YouTube Data API sync and manual mode (done), Tasks and checklists, Calendar, timeline and Gantt views | In progress |
| 3. Public portfolio | 3D hero with fallbacks, about, experience, outcomes, skills, three case studies, recruiter preview (done); owner editors for profile and case studies, résumé upload to S3, screenshot galleries, 3D skill constellation | Mostly done |
| 4. Content and interviews | Creator Studio roadmap and 19-stage pipeline, character bible with rights warnings, prompt library, Social Studio drafts and approvals, Interview Vault with flashcards and spaced revision | Done |
| 5. Notifications and integrations | EventBridge Scheduler → SQS → worker with DLQ, idempotency and backoff; WhatsApp providers (Meta Cloud API, Twilio) behind one interface with opt-in, templates, quiet hours, daily caps; LinkedIn, Meta Graph and YouTube publishing where their APIs permit it, with manual-publish fallback | In progress: WhatsApp daily schedule, shift and plan reminders and roster nudge done; other alert types to follow |
| 6. FinOps | Read-only role over OIDC (no keys), Cost Explorer cost per service, month-to-date vs same days last month, forecast, budget and alert levels, day spikes, six-month trend (done); CUR 2.0 via Athena, Anomaly Detection, Compute Optimizer, recommendations, Action Center, CSV/Excel/PDF reports, INR | In progress: personal-account cost screen done |
| 7. Hardening | Nonce-based CSP, refresh-token rotation in middleware, narrowed deploy roles, Playwright E2E and axe accessibility suites in CI, Synthetics canary, load test, performance budget | Planned |

Each later module follows the Goals pattern: the schema and API already exist in `packages/core` and the generic owner handler, so a phase mostly adds screens, derived calculations and tests.
