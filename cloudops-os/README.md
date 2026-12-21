# Manikanta CloudOps OS

> **Deploy for free on Vercel + Neon:** see [docs/DEPLOY_VERCEL.md](docs/DEPLOY_VERCEL.md). The AWS version is in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

A public 3D portfolio for recruiters and a private productivity workspace, in one serverless AWS application.

The public site at `/` presents Manikanta Kuppala as a Cloud Operations engineer: an interactive service-mesh hero, experience, measurable outcomes, skills and three case studies. The private workspace at `/app` is for the owner only and tracks goals, learning, work, shifts, interviews, content production and AWS cost optimisation. Nothing private reaches the public site unless the owner publishes it, and even then only an allowlisted, redacted copy does.

## What works today

The portfolio renders with a lazily loaded React Three Fiber scene, an SVG fallback for browsers without WebGL, reduced-motion support and keyboard-accessible project selection. Owners sign in through Cognito managed login with MFA. The dashboard shows goals, overdue items, learning, upcoming shifts, interview prep, publication count and a sample-data FinOps widget, with widgets you can rearrange by drag or keyboard. Goals support templates, milestones with progress, filters, list and board views, archive with undo, delete with confirmation, and a reviewed publish flow. "Preview as recruiter" renders exactly what the public API returns. A command palette (Ctrl/⌘+K) searches records and runs actions. The API already supports create, read, update, archive, delete and publish for all 37 entities.

See [docs/ROADMAP.md](docs/ROADMAP.md) for what each later phase adds.

## Run it locally

```bash
npm ci
npm run build -w packages/core
cp apps/web/.env.example apps/web/.env.local
npm run dev -w services/api     # terminal 1: in-memory API, pre-seeded, 127.0.0.1:4000
npm run dev                     # terminal 2: http://localhost:3000
```

Local mode skips Cognito (`DEV_AUTH_BYPASS=true`). Production builds refuse that setting.

## Test

```bash
npm test          # core: projection, redaction, progress maths · api: authz, CRUD, publishing safety, edge checks
npm run typecheck
```

## Deploy

Infrastructure is Terraform in `infra/terraform` with separate development, staging and production stacks, and GitHub Actions deploys dev automatically and production after your approval. Follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Documentation

| Document | Covers |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | System diagram, request paths, route map, component hierarchy |
| [DATA_MODEL.md](docs/DATA_MODEL.md) | Single-table keys, indexes, entities and what each may expose |
| [DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Colour, type, glass types, depth layers, motion, 3D fallbacks |
| [SECURITY.md](docs/SECURITY.md) | Threat model, controls, tests, known gaps |
| [COST_ESTIMATE.md](docs/COST_ESTIMATE.md) | Monthly cost by service, guardrails |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Bootstrap, secrets, CI/CD, rollback, migrations |

## Stack

Next.js 15, React 19, TypeScript, Tailwind CSS 4, React Three Fiber and Drei, TanStack Query, React Hook Form with Zod, Recharts · Amazon Cognito, API Gateway HTTP API, Lambda (Node.js 22, arm64), DynamoDB, CloudFront, AWS WAF, Secrets Manager, KMS, CloudWatch, SNS, AWS Budgets, Amplify Hosting · Terraform, GitHub Actions with OIDC.

All demonstration cost figures are sample data and labelled as such in the interface.
