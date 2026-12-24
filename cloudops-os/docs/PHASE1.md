# Phase 1: email sign-in and the phone app

Phase 1 adds your own login (email and password, two-factor codes, passkeys, signed-in devices),
an account page, and makes CloudOps OS installable on your phone with a morning shift reminder.
GitHub sign-in keeps working until you switch it off.

## What changed

| Area | Change |
| --- | --- |
| Sign-in | `/login`, `/reset`, email confirmation, "remember me" for 30 days, two-factor step, passkey button, GitHub as a fallback button |
| Account page | `/app/account` (click your name at the bottom of the sidebar, or type `account` in the command bar): email sign-in setup, profile, two-factor, passkeys, signed-in devices, recent activity, this device |
| Owner protection | Public sign-up is closed. Only someone already signed in as the owner can create the single owner account. A password-only owner session can open only the account page until an authenticator app or a passkey is added. |
| Checks | Every page and private API call checks the session against the database, so signing out a device takes effect at once |
| Phone app | Web app manifest, icons, offline page, service worker (caches only static files, never private data) |
| Notifications | Web push: turn on per device, send a test, and a daily morning reminder with the next shift |
| Database | New tables only: `user`, `session`, `account`, `verification`, `twoFactor`, `passkey`, `rateLimit`, `audit_log`, `push_subscriptions`. Your existing records are untouched. |

## Settings to add in Vercel

Vercel → your project → Settings → Environment Variables. Never paste these values into a chat.

| Name | Value | Needed for |
| --- | --- | --- |
| `RESEND_API_KEY` | From resend.com → API Keys (free account). Sign up to Resend with the same email you'll use to sign in to CloudOps OS. | Confirmation and password-reset emails |
| `VAPID_PUBLIC_KEY` | From `npx web-push generate-vapid-keys` (run in Terminal) | Phone notifications |
| `VAPID_PRIVATE_KEY` | From the same command | Phone notifications |
| `VAPID_SUBJECT` | `mailto:` followed by your email | Phone notifications |
| `GITHUB_LOGIN` | `off`, only after email sign-in has worked for a week | Removes GitHub sign-in |

`AUTH_SECRET`, `DATABASE_URL` and the GitHub settings stay as they are. Without a custom domain,
Resend sends from `onboarding@resend.dev` and only to your own Resend account email, which is all
Phase 1 needs.

## First-time setup (about 10 minutes)

1. Deploy, then sign in with GitHub as usual.
2. Click your name at the bottom of the sidebar → **Set up email sign-in** → name, email, password (12+ characters).
3. Open the confirmation email and click the link.
4. Sign out, then sign in with your email and password. You land on the account page.
5. **Security** → enter your password → **Set up authenticator app** → scan the QR code → enter the 6-digit code. Save the backup codes somewhere safe.
6. On your phone, sign in, then **Passkeys** → **Add a passkey on this device** (Face ID or fingerprint).
7. Install the app: Android, Chrome ⋮ menu → **Install app**. iPhone, Safari Share → **Add to Home Screen**.
8. Inside the installed app: account page → **Turn on notifications** → **Send a test**.
9. After a week of using email sign-in, add `GITHUB_LOGIN=off` and redeploy.

## Tested

- Locked out without a session: `/app` redirects to `/login`; private API returns 401; a forged cookie gets 401.
- Sign-up endpoint returns 403 (closed); a second owner setup returns 409.
- Unconfirmed email cannot sign in and gets a fresh link.
- Password-only owner: API returns 403 `second_factor_required`; every page except the account page redirects there.
- Two-factor setup, wrong code rejected, right code accepted, backup-code option.
- Signing out ends the server session (API 401 afterwards).
- "Sign out all other devices" makes the other device's next API call return 401.
- Password reset by email; the old session stops working after the reset.
- Production build: service worker active, offline page served with no connection, manifest valid.
- Lint, typecheck, 66 core tests and 60 API tests pass.

## Known limits

- iPhone shows a plain splash screen (iOS ignores the manifest's splash; it uses the icon and background).
- iPhone notifications work only from the installed app (iOS 16.4 or later).
- The Vercel Hobby plan runs the daily job once a day, so there is one morning reminder, not one per shift.
- Passkeys are tied to cloudops-os.vercel.app; if you move to a custom domain, add passkeys again there.
- Learner and customer accounts (sign-up) open in Phase 3.

## Rollback

- Code: Vercel → Deployments → previous deployment → ⋯ → **Instant Rollback**. Or `git revert` the Phase 1 commit.
- Data: Phase 1 only adds tables, so the previous version keeps working with the database as it is.
- Lock-out recovery: GitHub sign-in stays on until you set `GITHUB_LOGIN=off`; removing that variable brings it back.
