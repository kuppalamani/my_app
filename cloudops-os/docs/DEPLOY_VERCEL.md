# Deploy on Vercel + Neon (free)

This puts the whole app online at no cost: the website and the API on Vercel's free Hobby plan,
your data in a Neon Postgres database (free plan), sign-in with your GitHub account.
Allow about an hour the first time.

| Piece | Where | Cost |
|---|---|---|
| Website, API, daily job | Vercel Hobby | Free |
| Database | Neon Free (Postgres) | Free, no card |
| Learning uploads (optional) | Vercel Blob (private) | Free within Hobby limits |
| FinOps (optional) | Your AWS account, Cost Explorer API | About $0.03 per refresh |
| YouTube import (optional) | YouTube Data API key | Free daily quota |

What you'll need: a GitHub account, a Vercel account (sign up with GitHub), a Neon account,
and Node.js 22 on your computer for the one-time seed.

---

## 1. Put the code on GitHub

Create a **private** repository (for example `cloudops-os`) and push this folder to it.
Don't commit `.env.local` or `.data/` (both are in `.gitignore`).

## 2. Create the database on Neon

1. At neon.com, create a project. Pick the region closest to you (for India: AWS Asia Pacific, Singapore).
2. On the project dashboard, open **Connect**, turn on **Connection pooling**, and copy the connection
   string. It looks like `postgresql://…@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`.
   This is your `DATABASE_URL`. Keep it secret.

The app creates its table on first use; there's nothing to run in Neon.

## 3. Create the GitHub sign-in

1. Find your numeric GitHub id: open `https://api.github.com/users/kuppalamani` and copy the `"id"` number.
   This is `OWNER_GITHUB_ID`. Only this account can sign in.
2. GitHub → Settings → Developer settings → **OAuth Apps** → **New OAuth App**:
   - Application name: CloudOps OS
   - Homepage URL: `https://<your-project>.vercel.app` (you can edit it after step 4)
   - Authorization callback URL: `https://<your-project>.vercel.app/auth/callback`
3. Copy the **Client ID**, then **Generate a new client secret** and copy it.

## 4. Create the Vercel project

1. vercel.com → **Add New → Project** → import the repository.
2. **Root Directory:** `apps/web`. Framework: Next.js (detected). Leave build settings as they are.
3. **Environment Variables** (Production):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Neon pooled connection string from step 2 |
   | `GITHUB_CLIENT_ID` | from step 3 |
   | `GITHUB_CLIENT_SECRET` | from step 3 |
   | `OWNER_GITHUB_ID` | your numeric GitHub id |
   | `AUTH_SECRET` | run `openssl rand -base64 48` and paste the result |
   | `CRON_SECRET` | run `openssl rand -hex 24` and paste the result |
   | `APP_ORIGIN` | `https://<your-project>.vercel.app` (or your own domain later) |

   Never set `DEV_AUTH_BYPASS`, `API_BASE_URL` or any `COGNITO_*` value here.
4. **Deploy.** When it's live, update the GitHub OAuth app's URLs if the address differs.
5. Optional: Settings → Functions → set the function region to Singapore (`sin1`) so it sits next to
   the Neon database, if your plan offers the choice.

## 5. Load your starting data (once)

On your computer, in the project folder:

```bash
npm ci
npm run build -w packages/core
DATABASE_URL='<neon url>' OWNER_GITHUB_ID=<your id> npm run seed
```

This adds your profile, experience, projects, learning tracks (including the Agentic AI path),
goals, interview questions, social accounts, prompts and a $5 FinOps budget. It stops if your
data already exists, so running it twice is safe.

Now open `https://<your-project>.vercel.app/app` and sign in with GitHub.

## 6. Learning uploads (optional)

Vercel → your project → **Storage → Create → Blob** → connect it to the project. Vercel adds
`BLOB_READ_WRITE_TOKEN` for you; redeploy. Files are stored privately and served only to you,
up to 4 MB each. For videos, upload to YouTube (unlisted is fine) and paste the link.

## 7. YouTube playlist and channel import (optional)

1. console.cloud.google.com → create a project → **APIs & Services → Library** → enable
   **YouTube Data API v3**.
2. **Credentials → Create credentials → API key** → restrict it to YouTube Data API v3.
3. Add it in Vercel as `YOUTUBE_API_KEY` and redeploy.

Without a key you can still add any video, playlist or channel link by hand.

## 8. FinOps on your AWS account (optional)

The app reads costs through a role that can only call `ce:GetCostAndUsage` and `ce:GetCostForecast`.
Vercel proves who it is with a short-lived OIDC token, so no AWS access keys exist anywhere.

1. In the AWS console, open **Billing → Cost Explorer** once. AWS starts collecting cost data
   (allow up to 24 hours the first time).
2. In Vercel: Settings → **Security → Secure backend access (OIDC)** → turn it on, issuer mode **Team**.
   Note your team slug (the path in your Vercel team URL).
3. Create the role, either:
   - **Terraform** (recommended, good for your portfolio):
     ```bash
     cd infra/finops-readonly
     terraform init
     terraform apply -var vercel_team_slug=<team-slug> -var vercel_project=<project-name>
     ```
     It prints `role_arn`.
   - **or the console:** IAM → Identity providers → Add provider → OpenID Connect,
     URL `https://oidc.vercel.com/<team-slug>`, audience `https://vercel.com/<team-slug>`. Then create
     a role for that web identity with the trust condition
     `sub = owner:<team-slug>:project:<project-name>:environment:production`, and an inline policy
     allowing only `ce:GetCostAndUsage` and `ce:GetCostForecast` on `*`.
4. Add `AWS_ROLE_ARN` in Vercel and redeploy.
5. Open FinOps → **Load my costs**.

Cost Explorer charges $0.01 per API request; a refresh makes about three. The app allows one
refresh every 6 hours. Automatic daily refresh is off by default (turn it on under **Budget**;
about $0.90 a month). Until AWS is connected, the screen shows clearly marked sample data.

## 9. Scheduled jobs

`apps/web/vercel.json` runs `/api/cron?jobs=daily` once a day at 00:40 UTC (06:10 India time):
FinOps auto-refresh (if on), due notifications, and clearing expired audit entries. Vercel sends
`CRON_SECRET` with the call; anyone else gets 401. The free plan allows daily jobs only.

Notifications (later): `.github/workflows/notify.yml` can call `/api/cron?jobs=notify` every
15 minutes for free. It's off until you add the repository variable `NOTIFY_ENABLED=true` and the
secrets `APP_URL` and `CRON_SECRET`.

## 10. Contact form (optional)

Create a free Cloudflare Turnstile widget for your domain and add `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
and `TURNSTILE_SECRET_KEY`. Without them the form refuses messages rather than accept spam.

## Local development

```bash
npm ci
cp apps/web/.env.example apps/web/.env.local   # keeps DEV_AUTH_BYPASS=true, no database needed
npm run build -w packages/core
npm run dev:local                               # seeds a local Postgres (PGlite) once, then starts the app
```

Open http://localhost:3000/app. Data lives in `apps/web/.data/`; delete that folder to start over.

## The learning site on its own domain

1. In Vercel, open the project's Domains page and add the learning address, for example `learn.example.com`.
2. Set `LEARN_HOST=learn.example.com` and `NEXT_PUBLIC_LEARN_URL=https://learn.example.com`, then redeploy.
3. In the workspace, open Academy, add the starter lessons, check each one, and publish it.

That address shows only lessons, quizzes and the store. The workspace and its API do not answer there.
Without `LEARN_HOST`, the site stays at `/academy` on the main address.

## Opening the eBook store

The store says "Coming soon" until every setting below exists. `/app/ebooks/orders` shows what is missing.

1. In Razorpay (test mode first), create API keys: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`.
2. Add a webhook to `https://<site>/api/store/webhook` with the events `payment.captured`, `payment.failed`,
   `order.paid` and `refund.processed`. Put its secret in `RAZORPAY_WEBHOOK_SECRET`.
3. Set `STORE_LINK_SECRET` (`openssl rand -base64 48`), `RESEND_API_KEY` and `EMAIL_FROM`.
4. Set `STORE_OPEN=true`, redeploy, and buy a book with a Razorpay test payment. Check the email, both downloads
   and a refund.
5. Replace the test keys and webhook secret with live ones.

A book can be bought only when it is public, published, priced, and every chapter is final. To close the store,
set `STORE_OPEN=false` and redeploy; earlier buyers keep their downloads. Changing `STORE_LINK_SECRET` breaks
links already sent.

## Troubleshooting

- **"GitHub sign-in is not configured"**: one of `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`,
  `OWNER_GITHUB_ID` or `AUTH_SECRET` (32+ characters) is missing in Vercel.
- **Signed in but sent back to the home page with "denied"**: `OWNER_GITHUB_ID` isn't your numeric id.
- **Login says "expired"**: the sign-in took more than 10 minutes, or the callback URL in the GitHub
  OAuth app doesn't match `APP_ORIGIN` + `/auth/callback`.
- **The workspace is empty**: run step 5 with the same `OWNER_GITHUB_ID` you set in Vercel.
- **FinOps "AWS refused access"**: the role's trust policy must name your exact team slug and project
  name, and OIDC must be on in Vercel.
- **Neon project paused**: Neon's free plan scales to zero when idle and wakes on the next request;
  the first load after a quiet spell takes a second or two longer.

## The AWS version

The original AWS deployment (API Gateway, Lambda, DynamoDB, Cognito, Terraform in `infra/terraform`)
still works and is described in `docs/DEPLOYMENT.md`. The same API code runs in both.
