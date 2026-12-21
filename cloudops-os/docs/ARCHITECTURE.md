# Architecture

Manikanta CloudOps OS is one codebase serving two audiences: a public recruiter portfolio at `/` and a private, owner-only workspace at `/app`. The central design decision is that the public side never reads private data and then filters it. Instead, public content lives in its own database partition that the public code path is the only thing allowed to read, and that partition only ever receives sanitized copies the owner explicitly approved.

## System diagram

```mermaid
flowchart LR
  subgraph Visitors
    R[Recruiter browser]
    O[Owner browser]
  end

  subgraph Edge
    AMP[Amplify Hosting<br/>Next.js SSR + CDN]
    CF[CloudFront<br/>public API edge]
    WAF[AWS WAF<br/>managed rules + rate limit]
  end

  subgraph Auth
    COG[Cognito user pool<br/>MFA required, owner group]
  end

  subgraph API["API Gateway (HTTP API)"]
    JWT{{JWT authorizer}}
    V1["ANY /v1/{proxy+}"]
    PUB["GET /public/portfolio<br/>POST /public/contact"]
    HL["GET /health"]
  end

  subgraph Compute["Lambda (arm64, X-Ray, 'live' alias)"]
    LO[owner handler]
    LP[public handler]
    LH[health handler]
  end

  subgraph Data
    DDB[(DynamoDB single table<br/>KMS CMK, PITR)]
    SM[Secrets Manager]
  end

  subgraph Ops
    CW[CloudWatch logs, metrics,<br/>alarms, dashboard]
    SNS[SNS alerts → email]
    BUD[AWS Budgets]
  end

  R --> AMP
  O --> AMP
  O -. managed login + PKCE .-> COG
  AMP -- "server-side, ID token from httpOnly cookie" --> JWT --> V1 --> LO
  AMP -- "ISR fetch, 5 min" --> PUB
  R -- "contact form" --> WAF --> CF -- "x-origin-verify" --> PUB
  PUB --> LP
  HL --> LH
  LO -- "OWNER#… + PUBLIC#… (transaction)" --> DDB
  LP -- "IAM: LeadingKeys = PUBLIC / CONTACT / RATE#*" --> DDB
  LP --> SM
  LO & LP & LH --> CW --> SNS
  BUD --> SNS
```

## Request paths

**Recruiter viewing the portfolio.** Amplify serves `/` as an incrementally regenerated page. On regeneration (at most every five minutes) the Next.js server calls `GET /public/portfolio`. The public Lambda queries the `PUBLIC` partition only. Its IAM policy carries a `dynamodb:LeadingKeys` condition, so it cannot read an owner item even if its code tried. Short API outages are covered by the cached page.

**Recruiter sending a message.** The browser posts to the CloudFront origin. WAF applies AWS managed rules, IP reputation and a per-IP rate limit on `/public/contact`. CloudFront adds a shared-secret header and forwards the viewer IP. The Lambda rejects calls without the header (so nobody can bypass WAF by calling `execute-api` directly), applies a second DynamoDB-backed rate limit, verifies a Cloudflare Turnstile token, runs spam heuristics, and writes into the write-only `CONTACT` partition.

**Owner using the workspace.** `/auth/login` starts Cognito managed login with authorization code and PKCE. The callback route exchanges the code server-side and stores the ID token in an `httpOnly`, `Secure`, `SameSite=Strict` cookie; browser JavaScript never sees a token. Every private request goes through three independent checks: Next.js middleware verifies the JWT and the `owner` group, the `/app` server layout verifies again, and API Gateway's JWT authorizer plus the Lambda's group check verify a third time. Browser calls go to the same-origin backend-for-frontend route `/api/v1/*`, which attaches the token and enforces a same-origin `Origin` header on state-changing requests.

**Publishing.** Creating a record always stores it as private. A normal `PATCH` cannot make anything public. Only `POST /v1/{entity}/{id}/visibility` with `confirm: true` can, and it stamps `visibilityApprovedAt`. Every write runs as one DynamoDB transaction that stores the owner item, writes or deletes its public projection, and appends an audit entry. Archiving, deleting or making a record private removes its projection in the same transaction.

## Route map

| Route | Audience | Rendering | Notes |
|---|---|---|---|
| `/` | Public | ISR, 5 min | Hero with 3D scene, about, experience, outcomes, case studies, skills, contact |
| `/projects/[slug]` | Public | ISR, 5 min | Case study with all 11 sections |
| `/auth/login`, `/auth/callback` | Owner | Route handlers | PKCE, state check, open-redirect protection on `next` |
| `/auth/logout` | Owner | Route handler (POST) | Clears cookies, Cognito logout |
| `/app` | Owner | Dynamic | Dashboard with rearrangeable widgets |
| `/app/goals` | Owner | Dynamic | Reference CRUD module |
| `/app/interviews`, `?tab=questions`, `?tab=interviews` | Owner | Dynamic | Flashcard practice with spaced repetition, question bank, interview records |
| `/app/social` | Owner | Dynamic | Post board (idea to published) per account, editor with platform limits, manual publishing |
| `/app/creator`, `?tab=channel\|characters\|prompts` | Owner | Dynamic | Kids channel roadmap, character bible with rights checks, 19-stage video pipeline, prompt library |
| `/app/projects`, `/app/projects?id={id}` | Owner | Dynamic | Project list and order, case-study editor, milestones, publish checks |
| `/app/work`, `/app/work?tab=achievements` | Owner | Dynamic | Work log, achievements, publish-summary review |
| `/app/roster` | Owner | Dynamic | Month calendar, next shift, plans per day, CSV import with preview |
| `/app/notifications` | Owner | Dynamic | WhatsApp alert settings, next-48-hours preview, test send, delivery history |
| `/app/learning`, `/app/learning?track={id}` | Owner | Dynamic | Learning tracks, ordered resources, time log, week chart and streak |
| `/app/preview` | Owner | Dynamic, uncached | Portfolio rendered from the live `PUBLIC` partition |
| `/app/[module]` | Owner | Dynamic | Modules scheduled for later phases, with their phase |
| `/api/v1/*` | Owner | BFF proxy | Adds token, CSRF origin check |

| API route | Auth | Handler |
|---|---|---|
| `GET /v1/me`, `GET /v1/entities`, `GET /v1/preview/portfolio` | JWT + owner group | owner |
| `GET, POST /v1/{entity}` | JWT + owner group | owner |
| `GET, PATCH, DELETE /v1/{entity}/{id}` | JWT + owner group; `PATCH` needs `If-Match` | owner |
| `POST /v1/{entity}/{id}/archive \| unarchive \| visibility` | JWT + owner group | owner |
| `GET /v1/notifications/status \| upcoming`, `POST /v1/notifications/test` | JWT + owner group | owner | Connection status (number masked), planned messages, one test send |
| `POST /v1/interview-questions/{id}/review` | JWT + owner group | owner | `{ grade }`: the server schedules the next review (spaced repetition) |
| `POST /v1/content-projects` | JWT + owner group | owner | Creates the video and its 19 pipeline steps with default checklists; `DELETE` removes them too |
| `PATCH /v1/content-projects/{id}` `{ stage }` | JWT + owner group | owner | 409 `stage_blocked` at Approval or later until the compliance review is done and every character's rights are clear |
| `POST /v1/roster/import` | JWT + owner group | owner | `{ csv, apply }`: preview without writing, or apply; rows with errors block the import |
| `GET /v1/learning/stats?trackId` | JWT + owner group | owner | Week minutes, streak and 10-week grid (IST) |
| `POST /v1/learning-resources/{id}/complete \| progress` | JWT + owner group | owner | Server sets status, unlocks the next item, recomputes the track and logs time |
| `POST /v1/learning-tracks/{id}/import-playlist \| recompute` | JWT + owner group | owner | YouTube Data API v3; 501 when no key is stored |
| `GET /public/portfolio` | None | public |
| `POST /public/contact` | CloudFront secret + Turnstile + rate limits | public |
| `GET /health` | None | health |

## Component hierarchy

```
app/layout.tsx                 fonts, Layer 0 background, skip link
├── page.tsx                   PortfolioView
│   ├── SiteNav                glass-nav
│   ├── Hero                   glass-hero
│   │   └── HeroScene          capability detection (WebGL, reduced motion, small screen, save-data)
│   │       ├── Constellation3D   lazy chunk: service mesh, packets, milestone ring, project crystals
│   │       └── StaticConstellation SVG fallback
│   ├── experience timeline · outcome cards · case-study panels · skills list
│   └── ContactForm            RHF + Zod, honeypot, Turnstile
├── projects/[slug]/page.tsx
└── app/layout.tsx             server session guard
    └── Shell                  QueryClient, Toaster (Layer 5), sidebar, breadcrumb bar
        ├── CommandPalette     Layer 4, Ctrl/⌘+K, record search
        ├── page.tsx → Dashboard  draggable widgets with keyboard alternatives
        ├── goals → Goals       list/board views, filters, Dialog (Layer 4), milestones
        ├── preview → PortfolioView (preview mode)
        └── [module] → phase notice
```

## Repository layout

```
packages/core     Zod schemas for all 37 entities, entity registry with public allowlists,
                  public projection + redaction, key builders, progress maths, seed content
services/api      Lambda handlers, DynamoDB repository, local dev server, tests
apps/web          Next.js 15 App Router, Tailwind v4, React Three Fiber
infra/terraform   bootstrap (state, GitHub OIDC), modules/platform, envs/{dev,staging,prod}
.github/workflows CI, deploy (dev → approval → prod), reusable per-environment deploy
scripts           smoke tests, including the private-data exposure checks
```

## Planned additions by phase

Phases 4–6 add an asynchronous worker tier that this phase deliberately left out: EventBridge Scheduler creates one-off schedules per reminder and post, which enqueue to SQS; a worker Lambda calls the WhatsApp or social provider through a provider interface (`MetaCloudWhatsApp`, `TwilioWhatsApp`, `LinkedInPublisher`, `MetaGraphPublisher`, `YouTubePublisher`), with idempotency keys stored in the table (`IDEMP#…`, TTL), exponential backoff and a dead-letter queue with an alarm. FinOps ingestion adds a daily scheduled Lambda that assumes read-only cross-account roles (with external ID) and reads CUR 2.0 data from S3 via Athena plus Cost Explorer, Budgets, Anomaly Detection and Compute Optimizer APIs.

## Scheduled notifier

EventBridge Scheduler invokes the `notifier` Lambda (alias `live`) every 5 minutes. It has no API Gateway route. Each run loads the owner's notification settings, roster and dated plans, and asks `planNotifications` (in `packages/core`) for every message due in the last 30 minutes. For each one it first writes a `NotificationLog` item whose id is a hash of the message key (for example `briefing:2026-12-14` or `shift:2026-12-14:06:00`), conditional on the id not existing, and only then calls the WhatsApp Cloud API. Overlapping or retried runs therefore never send twice. Temporary failures (429, 5xx, timeouts) are retried on later runs, up to `maxRetries`; permanent ones (unapproved template, bad token) are not. Without credentials, or without a saved number and consent, messages are logged as "Not sent" with the reason.

The notifier's IAM policy only allows DynamoDB keys that start with `OWNER#<owner sub>`, so it cannot read the public partition or the contact inbox. The WhatsApp token lives in Secrets Manager (`<env>/providers/whatsapp`), is read inside the Lambda, and is never sent to the browser.


## Vercel + Neon deployment

The same owner and public API code runs in two hosts:

| | AWS | Vercel + Neon |
|---|---|---|
| API | Lambda behind API Gateway | Inside Next.js route handlers (`/api/v1/*`, `/api/public/contact`) |
| Data | DynamoDB single table | Postgres `items` table with the same keys (`pk`, `sk`, `gsi1*`, `gsi2*`, `data jsonb`) |
| Sign-in | Cognito managed login | GitHub OAuth, own HS256 session; only `OWNER_GITHUB_ID` gets in |
| Schedules | EventBridge Scheduler | Vercel Cron (daily) and an optional GitHub Actions job |
| Files | S3 | Vercel Blob, private, served through `/api/files/*` after a session check |
| FinOps | Cross-account role | Vercel OIDC → read-only Cost Explorer role, no keys |

`services/api/src/lib/pg-doc.ts` implements the few document-store commands the repository uses
(Get, Query, TransactWrite with version checks, Put, the rate-limit Update) as Postgres
transactions, so validation, versions, public projections and the audit log behave identically.
The full API test suite runs against both stores (`npm test` and `npm run test:pg` in `services/api`).

| Route | Purpose |
|---|---|
| `GET /v1/finops/summary` | Month-to-date, change vs same days last month, forecast, budget, every service, spikes |
| `POST /v1/finops/refresh` | Pulls from Cost Explorer (at most every 6 hours) |
| `POST /api/files/upload` | Learning upload (4 MB, allow-listed types) → private Blob + resource |
| `GET /api/files/*` | Owner-only file download, sandboxed |
| `GET /api/cron?jobs=daily\|notify` | Scheduled work, requires `CRON_SECRET` |
