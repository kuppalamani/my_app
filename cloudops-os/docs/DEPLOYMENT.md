# Production deployment guide

This takes a fresh AWS account to a running production site. Allow about an hour, most of it waiting for Cognito email, DNS and the first Amplify build. Commands assume Terraform 1.10+, Node 22, the AWS CLI v2 and the GitHub CLI.

## 1. One-time account bootstrap

```bash
cd infra/terraform/bootstrap
terraform init
terraform apply -var github_repo=<github-user>/manikanta-cloudops-os
```

This creates the encrypted, versioned state bucket and the GitHub OIDC roles: `cloudops-os-deploy-{development,staging,production}` and the read-only `cloudops-os-plan` role for pull-request plans. Note the outputs.

## 2. Secrets that never go through Terraform

Create a fine-grained GitHub token with read-only access to this repository's contents (Amplify uses it to fetch source), tagged so the plan role can read it:

```bash
aws secretsmanager create-secret --region ap-south-1 \
  --name cloudops-os/github-amplify-token --secret-string '<token>' \
  --tags Key=Project,Value=cloudops-os
```

Create a Cloudflare Turnstile widget for your domain and keep the site key and secret key to hand. The secret is stored after the first apply (step 5).

## 3. GitHub repository configuration

Create three GitHub environments: `development`, `staging` and `production`. On `production`, add yourself as a **required reviewer**; this is the approval gate in the pipeline. In each environment, set these **variables** (none of them are secrets):

| Variable | Example |
|---|---|
| `AWS_DEPLOY_ROLE_ARN` | `arn:aws:iam::<acct>:role/cloudops-os-deploy-production` |
| `TF_STATE_BUCKET` | `cloudops-os-tfstate-<acct>` |
| `OWNER_EMAIL` | your login email |
| `SITE_ORIGIN` | `https://manikanta.dev` (prod) or the Amplify URL (dev) |
| `GITHUB_TOKEN_SECRET_NAME` | `cloudops-os/github-amplify-token` |
| `CUSTOM_DOMAIN` | `manikanta.dev` in prod, empty in dev |
| `TURNSTILE_SITE_KEY` | from Cloudflare |

At repository level, set `AWS_PLAN_ROLE_ARN` and `TF_STATE_BUCKET` so pull requests get a dev plan.

## 4. First deploy

Push to `main`. The Deploy workflow runs: build and test → Terraform apply to development → Amplify release → smoke tests → **waits for your approval** → the same for production. The first run has no previous Lambda versions, so automatic alias rollback is skipped.

If you use a custom domain, Route 53 must host the zone in the same account. Amplify creates the ACM certificate and verification records; the domain shows as available once validation completes, which can take up to an hour.

## 5. After the first production apply

```bash
cd infra/terraform/envs/prod
terraform output -json platform | jq

# Store the Turnstile secret
aws secretsmanager put-secret-value --secret-id "$(terraform output -json platform | jq -r .turnstile_secret_arn)" --secret-string '<turnstile-secret>'

# Sign in: Cognito emails a temporary password to OWNER_EMAIL.
# On first login you set a new password and enrol an authenticator app (MFA is mandatory).

# Optional: turn on YouTube playlist import in the Learning tracker.
# Create an API key in Google Cloud (YouTube Data API v3, restrict it to that API), then:
aws secretsmanager put-secret-value --region ap-south-1 \
  --secret-id "cloudops-os-<env>/providers/youtube" --secret-string '<youtube-api-key>'
# Without a key, import answers "not set up yet" and you add videos by hand.

# Optional: WhatsApp alerts (daily shift and plan message, reminders, roster nudge).
# 1. In Meta for Developers, create a Business app with WhatsApp, add a sending number that is
#    not on the WhatsApp app, note its Phone number ID and create a permanent system-user token.
# 2. In WhatsApp Manager, create three Utility templates in English. Names and body texts are
#    on the WhatsApp alerts screen (and in packages/core/src/notify.ts): daily_briefing,
#    reminder, roster_upload.
# 3. Store the credentials (read within 5 minutes, no redeploy):
aws secretsmanager put-secret-value --region ap-south-1 \
  --secret-id "cloudops-os-<env>/providers/whatsapp" \
  --secret-string '{"token":"<permanent-token>","phoneNumberId":"<phone-number-id>"}'
# 4. In the app, open WhatsApp alerts, save your number, tick consent, press "Send test message".
# Until the secret is set, the notifier records each message as "Not sent" so you can check timing.
# The schedule runs every 5 minutes; set notifications_enabled = false to switch it off.

# Seed the portfolio and starter data into the real table
OWNER_SUB=$(terraform output -json platform | jq -r .owner_sub) \
TABLE_NAME=$(terraform output -json platform | jq -r .table_name) \
AWS_REGION=ap-south-1 npm run seed
```

Confirm the SNS subscription email so alarms and budget alerts reach you. In the Billing console, activate `Project` and `Environment` as cost allocation tags. In the Amplify console, optionally attach a WAF web ACL to the app under Firewall.

Then check: the public site loads, `/app` asks you to sign in, and **Preview as recruiter** shows only what you expect.

## Rollback

**Fast (seconds, Lambda only).** The deploy job records each function's `live` alias version before applying and points the aliases back automatically if smoke tests fail. You can do the same by hand:

```bash
aws lambda update-alias --function-name cloudops-os-production-owner --name live --function-version <previous>
```

This drifts from Terraform state until the next deploy, so follow it with the full rollback below.

**Full (minutes, everything).** Run the Deploy workflow manually with `ref` set to the last good commit SHA. Terraform converges infrastructure and Lambda code to that commit and Amplify rebuilds the frontend from it. For a frontend-only problem, Amplify's console can also redeploy a previous successful build directly.

**Data.** DynamoDB point-in-time recovery restores to a new table at any second in the last 35 days; point the stack at it by importing or renaming as needed. Soft-deleted records still exist with `deletedAt` set and can be restored by clearing that field.

## Database migrations

DynamoDB has no schema migrations, but data shapes change. Add idempotent backfill scripts under `services/api/src/migrations/`, each recording completion in a `MIGRATION#<id>` item, and run them from the "Data migrations" step in the deploy workflow. New optional fields need no migration because every schema supplies defaults.

## Local development

```bash
npm ci
npm run build -w packages/core
cp apps/web/.env.example apps/web/.env.local     # DEV_AUTH_BYPASS=true for local only
npm run dev -w services/api                       # in-memory API on 127.0.0.1:4000, pre-seeded
npm run dev                                       # Next.js on localhost:3000
```

The production build refuses to start if `DEV_AUTH_BYPASS=true`.
