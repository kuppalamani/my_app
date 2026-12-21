# Security

## Threat model in one paragraph

The asset worth protecting is the owner's private data: shift rosters, incidents, customer context, interview feedback, social and cloud credentials, and personal goals. The main adversaries are an anonymous visitor probing the public site and API, a bot abusing the contact form, and an attacker with a stolen or forged token. The design goal is that the public path cannot reach private data even if application code has a bug.

## Controls

**Separation of public and private data.** Public content is a separate, allowlisted and redacted copy in the `PUBLIC` partition, written in the same transaction as the private record. The public Lambda's IAM role can only `Query`/`GetItem` where the partition key is `PUBLIC`, `PutItem` into `CONTACT`, and `UpdateItem` on `RATE#*`. Publishing requires a dedicated endpoint, an explicit confirmation flag, and sets a server-owned approval timestamp; client attempts to set it are rejected by strict schema validation. Twenty-seven entity types can never be published regardless of their visibility field.

**Authentication.** Cognito with self sign-up disabled, MFA required (TOTP), 14-character password policy, user-existence errors suppressed, token revocation enabled, and Cognito's built-in lockout after repeated failures. Login uses authorization code with PKCE and a `state` check; the `next` parameter is restricted to same-site relative paths.

**Authorization.** Three independent checks: Next.js middleware, the `/app` server layout, and the API (API Gateway JWT authorizer validating issuer, audience and expiry, followed by the Lambda's `owner` group check). Records are scoped by `OWNER#<sub>`, and cross-owner reads return 404.

**Session handling and CSRF.** Tokens are stored only in `httpOnly`, `Secure`, `SameSite=Strict` cookies and are attached server-side by the BFF. State-changing BFF requests must carry a same-origin `Origin` header.

**Transport and headers.** HSTS with preload, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options: DENY` and a Content-Security-Policy that restricts connections to self and the public API origin and frames to Turnstile. CloudFront and API Gateway enforce TLS 1.2+.

**Encryption and secrets.** One customer-managed KMS key with rotation encrypts the table, log groups, SNS, secrets and Lambda environment variables. Secrets Manager holds the Turnstile secret and future WhatsApp, LinkedIn, Meta and YouTube credentials; their values are set out-of-band, so they never enter Terraform state. AWS access to accounts under FinOps analysis will use read-only cross-account roles with an external ID; no access keys are stored anywhere. CI deploys with GitHub OIDC; no long-lived AWS keys exist in GitHub.

**Abuse protection.** WAF (production) with AWS Common Rule Set, IP reputation list and a rate rule on the contact path; API Gateway route throttling; a hashed-IP DynamoDB rate limit; Turnstile; honeypot field; spam heuristics; reserved concurrency of 10 on the public Lambda; and a shared-secret header so the contact endpoint refuses calls that bypass CloudFront.

**Logging and audit.** Structured JSON logs with request and correlation IDs; keys such as token, secret, password, authorization, cookie, WhatsApp number, account ID and role ARN are masked. Every write produces an audit entry with actor, action, entity and request ID.

**Supply chain.** `npm audit` at high severity, gitleaks secret scanning, and Checkov for Terraform run on every pull request.

## Verified by tests

`services/api/test/owner-api.test.ts` covers unauthenticated (401) and non-owner (403) callers, cross-owner isolation, self-publishing attempts, injection of `visibilityApprovedAt`, the confirmation requirement, private-by-design entities, sanitized achievements, and projection removal on unpublish and delete. `packages/core/test/visibility.test.ts` covers allowlisting and redaction. `scripts/smoke.sh` repeats the critical checks against every deployed environment: no anonymous or forged-token access to `/v1`, no contact submissions that bypass CloudFront, `/app` redirects to sign-in, and the public payload contains none of `ownerId`, `notes`, `metricValue`, `rootCause`, `company`, `interviewer`, `whatsappNumber` or `accountId`.

## Known gaps and accepted risks

The CSP still allows `'unsafe-inline'` scripts because Next.js injects inline bootstrap scripts; moving to per-request nonces is scheduled for phase 7. The ID token lasts 60 minutes and refresh is not yet wired into the middleware, so the owner signs in again hourly. The deploy roles use `AdministratorAccess` while the stack is evolving and should be narrowed to the services Terraform manages. WAF is attached to the public API edge; attaching it to the Amplify-hosted frontend is done through Amplify's firewall settings and is a manual step for now. Lambdas run outside a VPC by design (no private resources to reach), and Checkov's VPC, DLQ and code-signing checks are skipped with that rationale until the phase 5 worker tier adds DLQs.

## Publishing checks for projects

Every project save and publish runs `scanPublicText` (`packages/core/src/public-scan.ts`) through the Project entity's `validate` hook on the server. A public project cannot contain an AWS access key, an AWS secret assignment, a private key, a `password=`/`token=` style value, or an ARN that includes an account ID. The API answers 422, and the editor shows "Must remove" before you try. Emails, IP addresses, 12-digit numbers, internal hostnames (`.internal`, `.corp`, `.local`) and words on your private never-publish list (`Profile.neverPublishTerms`, never in the public projection) are warnings: the editor asks you to confirm them before publishing. Milestones are never public, and deleting a project soft-deletes its milestones and withdraws its public projection.
