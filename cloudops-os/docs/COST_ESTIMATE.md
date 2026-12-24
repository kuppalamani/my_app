
# Estimated monthly infrastructure cost

These are rough estimates for a single-owner workload with modest portfolio traffic (about 20,000 page views and a few hundred thousand API calls a month), using AWS list prices in `ap-south-1` as of mid-2026. Prices change; confirm with the AWS Pricing Calculator before relying on them. Free-tier credits would reduce the first year further and are not counted.

| Service | Production | Development | Notes |
|---|---|---|---|
| AWS WAF (web ACL + 3 rules + requests) | ~US$8.10 | US$0 | Disabled in dev and staging by default |
| Secrets Manager (5 secrets) | ~US$2.00 | ~US$2.00 | US$0.40 per secret |
| KMS customer-managed key | ~US$1.00 | ~US$1.00 | Plus negligible request charges |
| CloudWatch alarms (~12) | ~US$1.20 | ~US$1.20 | Dashboards: first three free |
| CloudWatch Logs | ~US$0.50–1.50 | ~US$0.25 | 90-day retention in prod, 14 in dev |
| Amplify Hosting (builds, SSR, data out) | ~US$1–4 | ~US$0.50–1 | Build minutes dominate; auto-build is off |
| API Gateway HTTP API | ~US$0.30 | <US$0.10 | US$1 per million requests |
| Lambda (arm64) | <US$0.50 | <US$0.10 | No provisioned concurrency |
| DynamoDB on-demand + PITR | <US$1 | <US$0.50 | Tiny table; PITR billed per GB |
| CloudFront (public API) | <US$0.50 | <US$0.10 | Portfolio responses cached |
| Cognito (1 user) | US$0 | US$0 | Well inside the free MAU allowance |
| SNS email, Budgets | US$0 | US$0 | First two budgets free |
| **Approximate total** | **~US$16–20** | **~US$5–6** | **About ₹1,350–1,700 and ₹420–500** |

Running dev and production together therefore costs roughly US$21–26 (about ₹1,800–2,200) a month. The largest fixed item is WAF; the largest variable item is Amplify build minutes, which is why builds only run after CI passes.

Later phases add small amounts: EventBridge Scheduler and SQS are effectively free at this volume; WhatsApp conversation charges are billed by Meta or Twilio per conversation and depend on how many reminders you enable; Athena queries over CUR data cost a few cents per month when partitioned by month; a CloudWatch Synthetics canary running hourly adds roughly US$1.

**Guardrails in place.** Each environment has an AWS Budget (US$15 dev, US$15 staging, US$30 prod) that alerts by email at 50% and 80% of forecast and 100% of actual spend. Every resource carries `Project`, `Environment`, `Owner`, `ManagedBy` and `CostCenter` tags; activate `Project` and `Environment` as cost allocation tags in the Billing console so the budget filter and your own FinOps dashboard can see them.

## WhatsApp alerts

- **Notifier Lambda and schedule:** about 8,600 runs a month at 256 MB and well under a second each. This sits inside the Lambda and EventBridge Scheduler free tiers for a single owner, so effectively $0.
- **WhatsApp messages:** Meta charges per delivered template message, by category and country, from its INR rate card. Roughly 2–4 utility messages a day comes to about 60–120 a month. Utility templates delivered within 24 hours of you messaging the business number are free. Check the current INR rate card before relying on a figure.
