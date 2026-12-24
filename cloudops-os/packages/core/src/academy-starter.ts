/**
 * Starter pack for the Cloud Academy. Everything is added as a private draft for the owner to
 * review before publishing. All lab data is synthetic: made-up names, private-range IPs and
 * <ACCOUNT_ID> placeholders. Nothing here comes from a real employer or customer.
 */

type Section = { title: string; body: string };
export interface StarterLesson { slug: string; title: string; domain: "aws" | "devops" | "sre" | "platform" | "ai"; service: string; level: "beginner" | "intermediate" | "advanced" | "expert"; summary: string; certifications: Array<"clf" | "saa" | "dva" | "soa">; order: number; sections: Section[] }

const s = (title: string, body: string): Section => ({ title, body: body.trim() });

export const STARTER_LESSONS: StarterLesson[] = [
  {
    slug: "amazon-ec2", title: "Amazon EC2", domain: "aws", service: "EC2", level: "beginner", order: 10,
    summary: "Virtual servers on AWS: instance types, storage, networking, pricing and the production problems you will actually meet.",
    certifications: ["clf", "saa", "soa"],
    sections: [
      s("Service overview", `
Amazon Elastic Compute Cloud (EC2) gives you virtual machines, called instances, that you start in minutes and pay for by the second (Linux) or hour. You choose the CPU, memory, storage and network size by picking an instance type, and the operating system by picking an Amazon Machine Image (AMI).`),
      s("Why the service is required", `
Most workloads still need a server somewhere: legacy applications, databases you manage yourself, build agents, batch jobs and anything that needs full control of the operating system. EC2 removes buying and racking hardware while keeping that control.`),
      s("Internal architecture", `
- **Instance**: a virtual machine running on the AWS Nitro hypervisor on a physical host in one Availability Zone (AZ).
- **AMI**: the template disk image the instance boots from.
- **EBS volumes**: network-attached block storage that survives stop and start. **Instance store**: disks on the host itself, fast but erased when the instance stops.
- **ENI**: the network interface, placed in a subnet of your VPC and protected by security groups.
- **Instance metadata service (IMDS)**: a local endpoint at 169.254.169.254 that gives the instance its identity and temporary role credentials.`),
      s("How the service works", `
You launch an instance from an AMI into a subnet. AWS places it on a host in that subnet's AZ, attaches the root EBS volume and an ENI, and applies your security groups. If you attach an IAM role through an instance profile, applications get short-lived credentials from IMDS, so no access keys are stored on the box.

Instance type names read as family, generation and size: in \`m7g.large\`, **m** is general purpose, **7** the generation, **g** Graviton (Arm) and **large** the size. Common families: t (burstable), m (general), c (compute), r (memory), i (storage I/O), g and p (GPU).`),
      s("Real-world use cases", `
- Web and API servers behind a load balancer in an Auto Scaling group.
- Self-managed databases or caches that need specific tuning.
- CI build agents and batch processing, often on Spot capacity.
- Lift-and-shift of on-premises applications.`),
      s("Architecture diagram", `
\`\`\`
Users → Route 53 → Application Load Balancer (public subnets, 2 AZs)
                         │
            ┌────────────┴────────────┐
     EC2 (private subnet, AZ a)   EC2 (private subnet, AZ b)
            └──── Auto Scaling group ─┘
                         │
                 RDS (Multi-AZ)
\`\`\``),
      s("Practical demonstration", `
1. Create a launch template: Amazon Linux AMI, \`t3.micro\`, an instance profile with the \`AmazonSSMManagedInstanceCore\` policy, and IMDSv2 required.
2. Launch one instance from it into a private subnet. No SSH key and no open port 22 are needed.
3. Connect with Session Manager: \`aws ssm start-session --target i-0abc123example\`.
4. Check the role is working: \`aws sts get-caller-identity\` from inside the instance.`),
      s("Security best practices", `
- Require IMDSv2 (session tokens) so server-side request forgery cannot read role credentials.
- Use instance roles, never stored access keys.
- Keep instances in private subnets; reach them with Session Manager instead of SSH from the internet.
- Security groups: allow only what is needed, reference other security groups rather than wide CIDR ranges.
- Encrypt EBS volumes by default and patch with Systems Manager Patch Manager.`),
      s("Monitoring and logging", `
EC2 sends CPU, network, disk I/O for instance store and status-check metrics to CloudWatch every 5 minutes by default, or every minute with detailed monitoring. **Memory and disk-space usage are not included**: install the CloudWatch agent to collect them.

Two status checks matter: the **system status check** (the AWS host or network) and the **instance status check** (your OS, such as a full disk or a kernel panic). A failing system check is usually fixed by stop and start, which moves the instance to a new host.`),
      s("Cost optimization", `
- Right-size using CloudWatch and AWS Compute Optimizer recommendations.
- Savings Plans or Reserved Instances for steady load; Spot for interruptible work (up to about 90% cheaper, with a two-minute interruption notice).
- Graviton instance types often give better price-performance.
- Stop non-production instances out of hours, delete unattached EBS volumes and old snapshots.`),
      s("Scalability and high availability", `
A single instance lives in one AZ, so high availability comes from running several instances across at least two AZs in an Auto Scaling group behind a load balancer. Auto Scaling replaces unhealthy instances and scales on metrics such as average CPU or requests per target.`),
      s("Common production issues", `
- CPU at 100% from a runaway process or retry storm.
- Burstable (t-family) instances in standard mode slowed to their baseline after running out of CPU credits.
- Root volume full, so the application cannot write logs and fails health checks.
- Instance status check failures after a bad kernel or fstab change.
- Insufficient capacity errors for a specific instance type in one AZ.`),
      s("Troubleshooting procedures", `
1. Check both status checks and the console's system log or screenshot.
2. Compare CPU, network and (with the agent) memory and disk over the incident window.
3. Connect with Session Manager and run \`top\`, \`df -h\`, \`free -m\`, \`journalctl -xe\`.
4. For t-family instances, check \`CPUCreditBalance\`.
5. If the host is at fault, stop and start (not reboot) to move hosts. Replace instead of repair when it sits in an Auto Scaling group.`),
      s("AWS CLI commands", `
\`\`\`
aws ec2 describe-instances --filters Name=tag:App,Values=web --query "Reservations[].Instances[].[InstanceId,State.Name,InstanceType]" --output table
aws ec2 describe-instance-status --instance-ids i-0abc123example --include-all-instances
aws ec2 get-console-output --instance-id i-0abc123example --latest
aws ec2 modify-instance-metadata-options --instance-id i-0abc123example --http-tokens required
aws ssm start-session --target i-0abc123example
\`\`\``),
      s("Terraform example", `
\`\`\`
resource "aws_launch_template" "web" {
  name_prefix   = "web-"
  image_id      = data.aws_ami.al2023.id
  instance_type = "t3.small"

  iam_instance_profile { name = aws_iam_instance_profile.web.name }

  metadata_options {
    http_tokens   = "required"   # IMDSv2 only
    http_endpoint = "enabled"
  }

  block_device_mappings {
    device_name = "/dev/xvda"
    ebs {
      volume_size = 20
      volume_type = "gp3"
      encrypted   = true
    }
  }
}
\`\`\``),
      s("Interview questions and answers", `
- **Stop versus terminate?** Stop keeps the EBS root volume and lets you start again (possibly on a new host); terminate deletes the instance and, by default, its root volume.
- **Why might CPU look fine but the app is slow?** Memory pressure or disk I/O limits, which default EC2 metrics do not show; install the CloudWatch agent and check EBS volume metrics.
- **How do you give an instance access to S3 without keys?** Attach an IAM role through an instance profile; the SDK picks up temporary credentials from IMDS.`),
      s("Certification-oriented questions", `
- Which purchase option fits a nightly batch that can be interrupted? **Spot Instances.**
- Which metric needs the CloudWatch agent? **Memory utilization.**
- Which check fails when the underlying host has a hardware problem? **The system status check.**`),
    ],
  },
  {
    slug: "aws-iam", title: "AWS IAM", domain: "aws", service: "IAM", level: "beginner", order: 20,
    summary: "Who can do what in your AWS account: users, roles, policies, how AWS decides allow or deny, and how to debug AccessDenied.",
    certifications: ["clf", "saa", "dva", "soa"],
    sections: [
      s("Service overview", `
AWS Identity and Access Management (IAM) controls authentication (who you are) and authorization (what you may do) for every AWS API call. It is global, not tied to a Region, and has no extra charge.`),
      s("Why the service is required", `
Every request to AWS is signed by some identity. Without careful IAM, a leaked credential or a too-broad policy can expose data or let someone delete production. IAM is how you apply least privilege.`),
      s("Internal architecture", `
- **Users**: long-term identities for people or legacy apps. Prefer IAM Identity Center for people.
- **Groups**: collections of users that share policies.
- **Roles**: identities with no long-term credentials, assumed by services, other accounts or federated users through AWS STS.
- **Policies**: JSON documents with Effect, Action, Resource and optional Condition. Identity-based policies attach to principals; resource-based policies (such as S3 bucket policies) attach to resources.
- **Guardrails**: permissions boundaries, and service control policies (SCPs) in AWS Organizations, which limit the maximum permissions but grant nothing.`),
      s("How the service works", `
For each request AWS gathers every applicable policy and evaluates:

1. By default everything is denied.
2. An explicit **Deny** anywhere wins.
3. Otherwise the request is allowed only if some policy **Allows** it, and no SCP, permissions boundary or session policy leaves it out.

Assuming a role calls \`sts:AssumeRole\`, which checks the role's trust policy and returns temporary credentials that expire.`),
      s("Real-world use cases", `
- An EC2 or Lambda role that can read one S3 prefix and write one DynamoDB table.
- Cross-account access: a deploy role in production trusted by the CI account.
- GitHub Actions deploying with OIDC federation, so no access keys are stored in GitHub.`),
      s("Architecture diagram", `
\`\`\`
GitHub Actions ──OIDC token──▶ STS AssumeRoleWithWebIdentity
                                   │ (trust policy checks repo and branch)
                                   ▼
                         Role: deploy-prod (temporary credentials)
                                   │ (permissions policy)
                                   ▼
                          S3, CloudFront, Lambda APIs
\`\`\``),
      s("Practical demonstration", `
1. Create a policy that allows \`s3:GetObject\` on \`arn:aws:s3:::demo-reports-bucket/reports/*\` only.
2. Attach it to a role trusted by EC2.
3. From the instance, \`aws s3 cp s3://demo-reports-bucket/reports/a.csv .\` works; listing the bucket fails with AccessDenied, because \`s3:ListBucket\` was not granted.
4. Use the IAM policy simulator to confirm the same result before changing anything.`),
      s("Security best practices", `
- No root-user access keys; MFA on the root user, then lock it away.
- People sign in through IAM Identity Center with MFA; workloads use roles.
- Grant least privilege and refine with IAM Access Analyzer's unused-access and policy-generation findings.
- Use conditions such as \`aws:SourceVpce\`, \`aws:PrincipalOrgID\` or MFA presence for sensitive actions.
- Rotate or remove any long-term access keys that still exist.`),
      s("Monitoring and logging", `
CloudTrail records IAM and STS calls, including failures with \`errorCode\` of \`AccessDenied\` or \`UnauthorizedOperation\`. Many AccessDenied messages now name the policy type that denied the call (for example "with an explicit deny in a service control policy"), which tells you where to look first.`),
      s("Cost optimization", `
IAM itself is free. The cost risk is indirect: over-permissive roles that let a compromised workload start expensive resources. SCPs that deny unused Regions or large instance families reduce that risk.`),
      s("Scalability and high availability", `
IAM is a global service; changes are eventually consistent and can take a few seconds to apply everywhere. Do not create and immediately use a role in the same automation step without a retry.`),
      s("Common production issues", `
- AccessDenied after a deployment because a new API call was not added to the role.
- KMS-encrypted data fails to read: the role has S3 access but not \`kms:Decrypt\` on the key, or the key policy does not allow it.
- Cross-account calls fail because only one side (trust or resource policy) was updated.
- An SCP silently blocks an action in one account but not another.`),
      s("Troubleshooting procedures", `
1. Confirm who is calling: \`aws sts get-caller-identity\`.
2. Read the full error: action, resource, and which policy type denied it.
3. Find the event in CloudTrail and check the principal and source.
4. Test with \`aws iam simulate-principal-policy\`.
5. Check, in order: explicit denies, SCPs, permissions boundaries, resource policies (bucket or key policies), then identity policies.`),
      s("AWS CLI commands", `
\`\`\`
aws sts get-caller-identity
aws iam list-attached-role-policies --role-name app-role
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::<ACCOUNT_ID>:role/app-role --action-names s3:GetObject --resource-arns arn:aws:s3:::demo-reports-bucket/reports/a.csv
aws accessanalyzer list-findings --analyzer-arn <ANALYZER_ARN>
\`\`\``),
      s("Terraform example", `
\`\`\`
data "aws_iam_policy_document" "read_reports" {
  statement {
    actions   = ["s3:GetObject"]
    resources = ["arn:aws:s3:::demo-reports-bucket/reports/*"]
  }
}

resource "aws_iam_role_policy" "read_reports" {
  name   = "read-reports"
  role   = aws_iam_role.app.id
  policy = data.aws_iam_policy_document.read_reports.json
}
\`\`\``),
      s("Interview questions and answers", `
- **User versus role?** A user has long-term credentials; a role is assumed and gives temporary credentials, so it is preferred for workloads.
- **What wins, an Allow in an identity policy or a Deny in an SCP?** The explicit Deny always wins.
- **Does an SCP grant permissions?** No. It only sets the maximum; something else must still Allow.`),
      s("Certification-oriented questions", `
- Best way for an application on EC2 to call DynamoDB? **An IAM role through an instance profile.**
- Restrict every account in an organization from using a Region? **A service control policy.**
- Find resources shared outside your account? **IAM Access Analyzer.**`),
    ],
  },
  {
    slug: "amazon-cloudwatch", title: "Amazon CloudWatch", domain: "aws", service: "CloudWatch", level: "intermediate", order: 30,
    summary: "Metrics, alarms, logs and dashboards: how to see what production is doing and get woken up for the right reasons.",
    certifications: ["saa", "dva", "soa"],
    sections: [
      s("Service overview", `
Amazon CloudWatch collects metrics and logs from AWS services and your applications, evaluates alarms, and shows dashboards. It is the default monitoring layer for almost every AWS workload.`),
      s("Why the service is required", `
You cannot run production without knowing when it is unhealthy. CloudWatch gives you the signals (latency, errors, saturation), stores the logs needed to explain them, and triggers actions such as paging, scaling or automated fixes.`),
      s("Internal architecture", `
- **Metrics**: time series identified by namespace (such as \`AWS/EC2\`), name and dimensions (such as \`InstanceId\`). Standard resolution is one minute; custom metrics can be high resolution (one second).
- **Alarms**: watch one metric or a math expression and move between OK, ALARM and INSUFFICIENT_DATA. Composite alarms combine several alarms.
- **Logs**: log groups contain log streams; retention is set per log group and defaults to never expire.
- **Logs Insights**: a query language over log groups. **Metric filters** turn log patterns into metrics.
- **Dashboards**, **anomaly detection**, **Container Insights** and **Application Signals** build on these.`),
      s("How the service works", `
AWS services publish metrics automatically. Your code or the CloudWatch agent publishes custom metrics and logs; the Embedded Metric Format lets one structured log line create metrics too. An alarm checks the metric every period; after the configured number of breaching data points ("M out of N") it changes state and runs its actions, such as an SNS notification or an Auto Scaling policy.`),
      s("Real-world use cases", `
- Page on-call when p99 latency or 5xx rate breaches an SLO-based threshold.
- Scale an Auto Scaling group on requests per target.
- Investigate an incident with Logs Insights across every service's log group.
- Track a business metric such as orders per minute.`),
      s("Architecture diagram", `
\`\`\`
App (EMF logs) ─▶ CloudWatch Logs ─▶ metric filter / EMF ─▶ Metrics
                                                        │
                                                   Alarm (3 of 5)
                                                        │
                                       SNS ─▶ on-call pager / chat
\`\`\``),
      s("Practical demonstration", `
1. Create an alarm on an ALB: \`HTTPCode_Target_5XX_Count\` sum over 1 minute greater than 10, for 3 of 5 data points, treating missing data as not breaching.
2. Send it to an SNS topic subscribed by email.
3. In Logs Insights, find the errors behind it:

\`\`\`
fields @timestamp, @message
| filter level = "ERROR"
| stats count() by bin(1m), errorCode
| sort count() desc
\`\`\``),
      s("Security best practices", `
- Encrypt sensitive log groups with a KMS key.
- Never log secrets, tokens or personal data; mask them in the logger.
- Limit who can read production log groups with IAM.
- Use subscription filters to ship security logs to a separate, locked account.`),
      s("Monitoring and logging", `
Watch CloudWatch itself: \`IncomingBytes\` per log group shows who is writing the most, and alarms in INSUFFICIENT_DATA often mean a metric stopped arriving, which can be as important as a breach.`),
      s("Cost optimization", `
- Set retention on every log group; "never expire" quietly grows storage cost.
- Log ingestion is usually the biggest cost: drop debug logs in production and sample noisy ones.
- Avoid high-cardinality custom metric dimensions such as user ID, since each unique combination is a separate billed metric.
- Use the Infrequent Access log class for logs you rarely query.`),
      s("Scalability and high availability", `
CloudWatch is a Regional managed service. For multi-Region systems, create alarms in each Region and use cross-account, cross-Region dashboards for a single view.`),
      s("Common production issues", `
- Alarms that flap because the period is too short or the threshold is not tied to user impact.
- No data during an outage because the agent or the instance itself died; use "treat missing data as breaching" for heartbeat-style metrics.
- A sudden ingestion bill after someone enabled debug logging.
- Metric math or percentiles misunderstood (averaging p99 values is not a p99).`),
      s("Troubleshooting procedures", `
1. Open the alarm history to see exactly which data points breached.
2. Graph the metric at one-minute resolution around the event.
3. Correlate with deployments and with logs using Logs Insights on the same time range.
4. If a metric is missing, check the agent status and IAM permissions for \`cloudwatch:PutMetricData\` and \`logs:PutLogEvents\`.`),
      s("AWS CLI commands", `
\`\`\`
aws cloudwatch describe-alarms --state-value ALARM
aws cloudwatch describe-alarm-history --alarm-name api-5xx --history-item-type StateUpdate
aws logs put-retention-policy --log-group-name /app/api --retention-in-days 30
aws logs start-query --log-group-name /app/api --start-time 1767225600 --end-time 1767229200 --query-string "fields @timestamp, @message | filter level = 'ERROR' | limit 20"
\`\`\``),
      s("Terraform example", `
\`\`\`
resource "aws_cloudwatch_metric_alarm" "api_5xx" {
  alarm_name          = "api-5xx"
  namespace           = "AWS/ApplicationELB"
  metric_name         = "HTTPCode_Target_5XX_Count"
  dimensions          = { LoadBalancer = aws_lb.api.arn_suffix }
  statistic           = "Sum"
  period              = 60
  evaluation_periods  = 5
  datapoints_to_alarm = 3
  threshold           = 10
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.oncall.arn]
}
\`\`\``),
      s("Interview questions and answers", `
- **How do you get memory metrics for EC2?** Install the CloudWatch agent; it is not a default metric.
- **What does "3 out of 5" mean on an alarm?** It goes to ALARM when 3 of the last 5 periods breach, which reduces noise from single spikes.
- **How would you cut a large CloudWatch Logs bill?** Find the top log groups by IncomingBytes, lower log levels, set retention, and move rarely read logs to Infrequent Access or S3.`),
      s("Certification-oriented questions", `
- Default retention of a new log group? **Never expire.**
- Turn a log pattern into an alarm? **A metric filter, then an alarm on that metric.**
- Alarm only when two separate alarms fire together? **A composite alarm.**`),
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Scenario Lab                                                        */
/* ------------------------------------------------------------------ */

export interface StarterScenario {
  slug: string; title: string; level: "beginner" | "intermediate" | "advanced" | "expert"; services: string[]; summary: string; order: number;
  businessImpact: string; architecture: string; symptoms: string[]; alert: string; logs: string;
  metrics: Array<{ name: string; unit: string; points: number[]; threshold?: number }>; questions: string[];
  rootCauses: Array<{ cause: string; correct: boolean; why: string }>;
  commands: string; rca: string; mitigation: string; resolution: string; verification: string; prevention: string; securityCost: string;
}

const flat = (n: number, v: number) => Array.from({ length: n }, (_, i) => Math.round((v + Math.sin(i * 1.7) * v * 0.08) * 10) / 10);

export const STARTER_SCENARIOS: StarterScenario[] = [
  {
    slug: "alb-intermittent-502", title: "ALB returns intermittent HTTP 502", level: "intermediate", services: ["ALB", "EC2", "Node.js"], order: 10,
    summary: "About 1% of API calls fail with 502 after a runtime upgrade. Targets stay healthy.",
    businessImpact: "Checkout API calls fail at random for about 1 in 100 requests. Mobile clients show a generic error and some carts are abandoned.",
    architecture: "Internet-facing Application Load Balancer (idle timeout 60 s) → target group of 6 EC2 instances in an Auto Scaling group running a Node.js API → RDS PostgreSQL.",
    symptoms: ["HTTPCode_ELB_5XX_Count rises right after the Node.js 18 → 20 upgrade", "Target health checks all pass", "Errors are spread across all instances, mostly on idle client connections", "Application logs show no matching errors"],
    alert: "ALARM: checkout-alb-5xx · HTTPCode_ELB_5XX_Count > 20 for 3 of 5 minutes · eu-west-1",
    logs: `# ALB access log (synthetic)
https 2026-12-20T10:42:11.381Z app/checkout-alb/1a2b3c 203.0.113.44:51230 10.0.12.31:8080 0.001 0.002 -1 502 - 412 272 "POST https://api.example.test:443/v1/checkout HTTP/1.1" "okhttp/4.12" ...
https 2026-12-20T10:42:13.004Z app/checkout-alb/1a2b3c 198.51.100.7:40122 10.0.14.18:8080 0.000 0.001 -1 502 - 380 272 "POST https://api.example.test:443/v1/cart HTTP/1.1" "okhttp/4.12" ...
# Node.js server config
server.keepAliveTimeout = 5000   // default`,
    metrics: [
      { name: "HTTPCode_ELB_5XX_Count (per min)", unit: "count", points: [1, 0, 2, 1, 0, 1, 24, 31, 28, 35, 29, 33, 27, 30, 26], threshold: 20 },
      { name: "HealthyHostCount", unit: "hosts", points: flat(15, 6).map(() => 6) },
    ],
    questions: ["Why would the load balancer, not the target, return the 502?", "What does a target status code of '-' tell you?", "Which timeouts must line up between the ALB and the application?"],
    rootCauses: [
      { cause: "The Node.js keep-alive timeout (5 s) is shorter than the ALB idle timeout (60 s), so the app closes idle connections the ALB still reuses", correct: true, why: "The ALB reuses a connection the target has just closed, gets a reset and returns 502 with no target status code. AWS recommends the target's keep-alive timeout be longer than the ALB idle timeout." },
      { cause: "The security group blocks traffic from the ALB to port 8080", correct: false, why: "That would fail every request and mark targets unhealthy; here health checks pass and only about 1% fail." },
      { cause: "AWS WAF is blocking some requests", correct: false, why: "WAF blocks return 403 by default, not 502." },
      { cause: "RDS is out of connections", correct: false, why: "The app would log database errors and return its own 5xx (target 5xx), not an ELB 502 with no target response." },
    ],
    commands: `aws elbv2 describe-load-balancer-attributes --load-balancer-arn <ALB_ARN> --query "Attributes[?Key=='idle_timeout.timeout_seconds']"
aws elbv2 describe-target-health --target-group-arn <TG_ARN>
# Athena / Logs Insights over ALB logs: count 502s where target_status_code = '-'
node -e "console.log(require('http').createServer().keepAliveTimeout)"`,
    rca: "The runtime upgrade kept Node's default keepAliveTimeout of 5 seconds. The ALB keeps idle backend connections for up to 60 seconds and reuses them. When it sends a request on a connection the server has just closed, the TCP reset makes the ALB answer 502 with no target status code.",
    mitigation: "Raise server.keepAliveTimeout to 65 s and headersTimeout to 66 s on one instance, confirm 502s drop on that target, then roll out to all.",
    resolution: "Set the keep-alive timeout above the ALB idle timeout in the application config and in the service template, so every new service gets it.",
    verification: "HTTPCode_ELB_5XX_Count returns to baseline for 24 hours; ALB access logs show no 502 with target_status_code '-'.",
    prevention: "Add a startup check or test asserting keepAliveTimeout > ALB idle timeout; include runtime upgrades in load tests that hold idle connections.",
    securityCost: "No security change. Longer keep-alive slightly increases open connections per instance; check file-descriptor limits.",
  },
  {
    slug: "lambda-throttling", title: "Lambda functions are throttled", level: "intermediate", services: ["Lambda", "SQS", "API Gateway"], order: 20,
    summary: "The payments API starts returning 429 and 502 while a batch import runs in the same account.",
    businessImpact: "Payment confirmation calls fail for 20 minutes during the nightly import. Customers see 'try again later'.",
    architecture: "API Gateway → payments-api Lambda. Separately, an S3 upload triggers import-worker Lambda for each file chunk. Both share one account and Region with the default concurrency quota of 1,000.",
    symptoms: ["Throttles metric rises on payments-api at 01:00", "ConcurrentExecutions for the account sits at 1,000", "import-worker is running thousands of invocations", "No code change to payments-api"],
    alert: "ALARM: payments-api-throttles · Throttles > 0 for 2 of 3 minutes",
    logs: `# API Gateway execution log (synthetic)
(7f3e) Lambda invocation failed with status: 429. Lambda request id: 9c1d...
(7f3e) Execution failed due to configuration error: Rate Exceeded.
# CloudWatch Lambda metrics
import-worker  ConcurrentExecutions  max=982
payments-api   Throttles             sum=1,240`,
    metrics: [
      { name: "Account ConcurrentExecutions", unit: "count", points: [120, 140, 130, 900, 995, 1000, 1000, 1000, 1000, 998, 640, 150, 130], threshold: 1000 },
      { name: "payments-api Throttles", unit: "count", points: [0, 0, 0, 40, 180, 260, 240, 250, 230, 210, 20, 0, 0] },
    ],
    questions: ["Is concurrency per function or shared?", "What stops one function from starving another?", "How would you smooth the import's burst?"],
    rootCauses: [
      { cause: "import-worker uses up the shared, unreserved account concurrency, leaving none for payments-api", correct: true, why: "Without reserved concurrency, all functions draw from the same Regional pool. The burst of import invocations reaches the 1,000 limit and new payments invocations are throttled." },
      { cause: "payments-api has a memory setting that is too low", correct: false, why: "Low memory makes functions slower or causes out-of-memory errors, not throttling." },
      { cause: "API Gateway's account rate limit was reached", correct: false, why: "The log shows Lambda returning 429 to API Gateway, and request volume to the API did not change." },
      { cause: "A cold-start storm", correct: false, why: "Cold starts add latency but do not produce throttles on their own." },
    ],
    commands: `aws lambda get-account-settings
aws lambda get-function-concurrency --function-name payments-api
aws cloudwatch get-metric-statistics --namespace AWS/Lambda --metric-name ConcurrentExecutions --statistics Maximum --period 60 --start-time <START> --end-time <END>
aws lambda put-function-concurrency --function-name import-worker --reserved-concurrent-executions 200`,
    rca: "The import fan-out started one invocation per chunk, with no limit. It consumed almost all of the account's 1,000 concurrent executions, so payments-api, which had no reserved concurrency, was throttled.",
    mitigation: "Set reserved concurrency of 200 on import-worker to cap it, which immediately frees the pool for payments-api.",
    resolution: "Reserve concurrency for payments-api, put an SQS queue in front of import-worker with a maximum concurrency on the event source mapping, and request a higher account quota if real demand needs it.",
    verification: "During the next import, payments-api Throttles stays at 0 and account ConcurrentExecutions stays below 900.",
    prevention: "Alarm on account ConcurrentExecutions above 80% of the quota; review reserved concurrency for every critical function.",
    securityCost: "Capping the import makes it run longer but costs the same per invocation. Reserved concurrency is free.",
  },
  {
    slug: "rds-connections-exhausted", title: "RDS connections exhausted", level: "advanced", services: ["RDS", "Lambda", "PostgreSQL"], order: 30,
    summary: "Orders fail with 'too many clients' during a marketing campaign; CPU on the database is only 35%.",
    businessImpact: "New orders fail for 15 minutes at the start of a campaign. Revenue loss and a spike in support tickets.",
    architecture: "API Gateway → orders Lambda (Node.js) → RDS for PostgreSQL db.r6g.large, max_connections about 1,700, no RDS Proxy.",
    symptoms: ["DatabaseConnections climbs to the max within minutes of traffic rising", "Database CPU stays near 35%", "Lambda errors show 'sorry, too many clients already'", "Lambda concurrency jumps from 50 to 1,800"],
    alert: "ALARM: orders-db-connections · DatabaseConnections > 1,500",
    logs: `# Lambda logs (synthetic)
2026-12-21T18:00:41Z ERROR error: sorry, too many clients already
    at Client._handleErrorMessage (node_modules/pg/lib/client.js)
# handler.js
exports.handler = async (event) => {
  const client = new Client(config);   // new connection every invocation
  await client.connect();
  ...`,
    metrics: [
      { name: "DatabaseConnections", unit: "count", points: [60, 70, 65, 420, 980, 1500, 1690, 1700, 1700, 1698, 1700, 1200, 300], threshold: 1500 },
      { name: "CPUUtilization", unit: "%", points: [12, 13, 12, 22, 30, 34, 35, 35, 36, 34, 33, 25, 15] },
    ],
    questions: ["Why is CPU low if the database is refusing work?", "How do Lambda concurrency and database connections relate?", "Where should the connection be created in a Lambda handler?"],
    rootCauses: [
      { cause: "Each Lambda invocation opens a new connection and never reuses or closes it, so connections grow with concurrency until max_connections", correct: true, why: "Connections are created inside the handler. With 1,800 concurrent environments, each holding at least one connection, PostgreSQL runs out of slots before CPU becomes a constraint." },
      { cause: "The instance class is too small for the CPU load", correct: false, why: "CPU is 35%; the limit hit is connection slots, not compute." },
      { cause: "Long-running queries are blocking each other", correct: false, why: "Locking would show in wait events and high query latency, with connection counts staying normal." },
      { cause: "The security group is dropping connections", correct: false, why: "The database actively rejects with a PostgreSQL error, so traffic is reaching it." },
    ],
    commands: `SELECT count(*), state, usename FROM pg_stat_activity GROUP BY 2, 3 ORDER BY 1 DESC;
SHOW max_connections;
aws rds describe-db-instances --db-instance-identifier orders-db --query "DBInstances[0].DBInstanceClass"
aws lambda get-function-concurrency --function-name orders`,
    rca: "The handler creates a database client per invocation. Lambda scaled to about 1,800 concurrent environments during the campaign, and each one held a connection, exhausting PostgreSQL's connection slots.",
    mitigation: "Cap the orders function with reserved concurrency (for example 300) so connections stay below the limit, and restart idle sessions with pg_terminate_backend for idle connections older than 5 minutes.",
    resolution: "Put RDS Proxy between Lambda and the database to pool connections, and create the client outside the handler so warm environments reuse it.",
    verification: "Under a load test at campaign volume, DatabaseConnections at the database stays below 400 and no 'too many clients' errors appear.",
    prevention: "Alarm at 70% of max_connections; load-test before campaigns; include connection handling in the Lambda code review checklist.",
    securityCost: "RDS Proxy adds an hourly cost per vCPU of the database but lets you use IAM authentication and Secrets Manager rotation instead of a password in code.",
  },
  {
    slug: "ec2-cpu-99-retry-storm", title: "EC2 CPU at 99% after a downstream outage", level: "beginner", services: ["EC2", "Auto Scaling"], order: 40,
    summary: "A partner API goes down and every web instance sits at 99% CPU even though user traffic is normal.",
    businessImpact: "Pages load in 8–12 seconds and Auto Scaling keeps adding instances, doubling the hourly bill.",
    architecture: "ALB → Auto Scaling group of c6i.large web servers → calls a partner shipping-rates API over HTTPS.",
    symptoms: ["CPUUtilization at 95–99% on all instances", "RequestCount at the ALB is flat", "Outbound network packets to the partner rise sharply", "The partner's status page shows an outage"],
    alert: "ALARM: web-cpu-high · CPUUtilization > 85% for 5 of 5 minutes",
    logs: `# app.log (synthetic)
WARN shipping-rates call failed: ECONNRESET, retrying (attempt 1)
WARN shipping-rates call failed: ECONNRESET, retrying (attempt 1)
WARN shipping-rates call failed: ECONNRESET, retrying (attempt 1)
... 48,000 lines per minute ...
# retry.js
while (!ok) { ok = await callRates(); }   // no limit, no delay`,
    metrics: [
      { name: "CPUUtilization (avg)", unit: "%", points: [32, 34, 31, 33, 88, 97, 99, 99, 98, 99, 99, 60, 35], threshold: 85 },
      { name: "ALB RequestCount (per min)", unit: "count", points: flat(13, 4200) },
    ],
    questions: ["If traffic is flat, what is using the CPU?", "Is adding instances helping?", "What should a client do when a dependency fails?"],
    rootCauses: [
      { cause: "A retry loop with no limit and no backoff hammers the failing partner API, burning CPU on TLS handshakes and error handling", correct: true, why: "The code retries immediately and forever. With the partner down, every request turns into a tight loop, so CPU rises while user traffic is unchanged." },
      { cause: "The instances ran out of CPU credits", correct: false, why: "c6i is not a burstable family and has no CPU credits." },
      { cause: "A traffic spike from real users", correct: false, why: "ALB RequestCount is flat." },
      { cause: "A noisy neighbour on the host", correct: false, why: "Every instance in the group is affected at the same moment the partner failed." },
    ],
    commands: `top -o %CPU
pidstat -u 1 5
ss -s
grep -c "retrying" /var/log/app/app.log
aws autoscaling describe-scaling-activities --auto-scaling-group-name web-asg --max-items 10`,
    rca: "The shipping-rates client retried failed calls immediately with no cap. When the partner API failed, each user request spun in a retry loop, saturating CPU. Auto Scaling added instances, which only multiplied the load on the partner.",
    mitigation: "Turn on the feature flag that serves cached or flat-rate shipping prices, and temporarily suspend scale-out to stop the extra cost.",
    resolution: "Use capped retries with exponential backoff and jitter, a timeout per call, and a circuit breaker that fails fast and falls back to cached rates.",
    verification: "Simulate the partner failing in staging: CPU stays under 50%, pages return with fallback prices, and retries per minute stay bounded.",
    prevention: "Make the shared HTTP client the only way to call external APIs, with backoff, timeouts and circuit breaking built in; add dependency failure to game days.",
    securityCost: "The retry storm can look like an attack to the partner and get you rate-limited or blocked. Extra instances added during the incident cost money for no benefit.",
  },
  {
    slug: "apigw-429-usage-plan", title: "API Gateway returns HTTP 429", level: "intermediate", services: ["API Gateway", "Usage plans"], order: 50,
    summary: "One large customer gets 429 Too Many Requests every morning at 09:00; other customers are fine.",
    businessImpact: "The customer's morning sync fails and their staff cannot see updated stock levels until it is rerun.",
    architecture: "REST API in API Gateway with API keys and usage plans: Standard plan 50 requests per second, burst 100. Backend is Lambda.",
    symptoms: ["429 responses only for one API key", "Their requests arrive as a burst of about 400 per second at 09:00", "Other keys and overall 4XXError are normal", "Backend Lambda shows no throttles"],
    alert: "Customer ticket: 'Your API rejects our sync with Too Many Requests'",
    logs: `# API Gateway access log (synthetic)
{"requestId":"a1..","apiKeyId":"key-retailer-17","status":"429","integrationStatus":"-","ip":"192.0.2.10"}
{"requestId":"a2..","apiKeyId":"key-retailer-17","status":"429","integrationStatus":"-","ip":"192.0.2.10"}
# usage plan
throttle: rateLimit=50, burstLimit=100`,
    metrics: [
      { name: "429 responses for key-retailer-17 (per min)", unit: "count", points: [0, 0, 0, 0, 5200, 6100, 4800, 900, 0, 0, 0] },
      { name: "Lambda Throttles", unit: "count", points: Array(11).fill(0) },
    ],
    questions: ["Is the limit coming from Lambda, the account or the plan?", "What does 'integrationStatus: -' mean?", "What should the client change?"],
    rootCauses: [
      { cause: "The customer's burst of about 400 rps exceeds their usage plan's 50 rps rate and 100 burst, and their client retries immediately", correct: true, why: "API Gateway applies per-key usage plan limits before calling the backend, which is why integrationStatus is empty and Lambda never sees the extra requests." },
      { cause: "Lambda reserved concurrency is too low", correct: false, why: "Lambda shows no throttles and the requests never reached the integration." },
      { cause: "The Region-level API Gateway account quota was reached", correct: false, why: "Only one API key is affected; an account limit would hit everyone." },
      { cause: "A WAF rate-based rule", correct: false, why: "WAF blocks return 403, not 429, by default." },
    ],
    commands: `aws apigateway get-usage-plans
aws apigateway get-usage --usage-plan-id <PLAN_ID> --key-id <KEY_ID> --start-date 2026-12-20 --end-date 2026-12-21
# Logs Insights on the access log group
fields @timestamp, status, apiKeyId | filter status = "429" | stats count() by apiKeyId, bin(1m)`,
    rca: "The customer's sync job sends all requests at once. Their key's usage plan allows 50 requests per second with a burst of 100, so most of the burst is rejected with 429. Immediate retries add to the burst.",
    mitigation: "Ask the customer to spread the sync over five minutes; temporarily move them to a plan with a higher rate if the business agrees.",
    resolution: "Document the limits, return a Retry-After header, provide a bulk endpoint for syncs, and recommend exponential backoff with jitter in the client SDK.",
    verification: "The next morning's sync completes with fewer than 1% 429 responses for that key.",
    prevention: "Alarm on 429 count per key; show customers their current usage against plan limits.",
    securityCost: "Usage plans protect the backend from abuse and protect your Lambda bill. Raising a limit should be a business decision, not an automatic fix.",
  },
  {
    slug: "k8s-crashloop-oomkilled", title: "Kubernetes pods in CrashLoopBackOff", level: "intermediate", services: ["EKS", "Kubernetes", "Java"], order: 60,
    summary: "After a release, the reporting service's pods restart every few minutes and end up in CrashLoopBackOff.",
    businessImpact: "Scheduled reports are not delivered, and the reports page returns errors for internal users.",
    architecture: "EKS cluster; reporting Deployment with 3 replicas, Java 17 service, container memory limit 512Mi, liveness probe on /healthz.",
    symptoms: ["Pods restart about every 4 minutes", "The release added a large in-memory report cache", "kubectl describe shows the last state reason", "Node memory is not under pressure"],
    alert: "ALARM: reporting-restarts · kube_pod_container_status_restarts_total increase > 3 in 10m",
    logs: `$ kubectl get pods -n reporting
NAME                         READY   STATUS             RESTARTS   AGE
reporting-6d9f7c9c8b-2xkqp   0/1     CrashLoopBackOff   7          31m

$ kubectl describe pod reporting-6d9f7c9c8b-2xkqp -n reporting
    Last State:     Terminated
      Reason:       OOMKilled
      Exit Code:    137
    Limits:
      memory:  512Mi
# deployment env
JAVA_OPTS=-Xmx768m`,
    metrics: [
      { name: "container memory working set (MiB)", unit: "MiB", points: [280, 350, 430, 500, 512, 120, 300, 420, 505, 512, 110, 290], threshold: 512 },
    ],
    questions: ["What does exit code 137 mean?", "How does the JVM heap setting compare with the container limit?", "Would raising the liveness probe timeout help?"],
    rootCauses: [
      { cause: "The JVM is allowed a 768 MiB heap inside a 512 MiB container limit, so the kernel OOM-kills it as the new cache grows", correct: true, why: "Exit code 137 with reason OOMKilled means the container exceeded its memory limit. -Xmx768m lets the heap alone exceed the limit, before counting metaspace and threads." },
      { cause: "The liveness probe is too aggressive", correct: false, why: "A failed liveness probe shows as 'Liveness probe failed' events and exit code 143, not OOMKilled 137." },
      { cause: "A missing Secret or ConfigMap", correct: false, why: "That fails before start with CreateContainerConfigError, not after minutes of running." },
      { cause: "The node is out of memory", correct: false, why: "Node memory is fine; the limit hit is the container's own cgroup limit." },
    ],
    commands: `kubectl describe pod <pod> -n reporting | grep -A5 "Last State"
kubectl logs <pod> -n reporting --previous
kubectl top pod -n reporting
kubectl get deploy reporting -n reporting -o jsonpath='{.spec.template.spec.containers[0].resources}'`,
    rca: "The release added an in-memory cache and kept -Xmx768m, larger than the 512Mi container limit. Heap growth pushed the container past its limit and the kernel killed it (exit 137); Kubernetes restarted it with growing back-off.",
    mitigation: "Roll back to the previous image, or raise the memory limit to 1Gi temporarily.",
    resolution: "Remove the fixed -Xmx and use -XX:MaxRAMPercentage=75 so the heap follows the container limit; size the limit from load-test data and bound the cache size.",
    verification: "No restarts for 24 hours; memory working set stays below 80% of the limit under report load.",
    prevention: "Alert on OOMKilled events; require memory requests and limits from load tests; lint deployments for -Xmx larger than the limit.",
    securityCost: "A higher memory limit can mean fewer pods per node and a slightly higher node bill; bounding the cache avoids that.",
  },
];

/* ------------------------------------------------------------------ */
/* Question bank                                                       */
/* ------------------------------------------------------------------ */

type O = [string, boolean, string];
export interface StarterQuestion {
  key: string; kind: "single" | "multi" | "truefalse" | "scenario" | "architecture" | "troubleshooting";
  prompt: string; context?: string; options: O[]; explanation: string; reference?: string;
  difficulty: "beginner" | "intermediate" | "advanced" | "expert"; domain: "aws" | "devops" | "sre" | "platform" | "ai";
  service: string; certifications: Array<"clf" | "saa" | "dva" | "soa">; tags: string[];
}

export const STARTER_QUESTIONS: StarterQuestion[] = [
  { key: "ec2-memory-metric", kind: "single", difficulty: "beginner", domain: "aws", service: "EC2", certifications: ["clf", "soa"], tags: ["monitoring"],
    prompt: "Which EC2 metric is NOT available in CloudWatch by default?",
    options: [["CPUUtilization", false, "Published by default."], ["NetworkIn", false, "Published by default."], ["Memory utilization", true, "The hypervisor cannot see inside the guest OS memory; install the CloudWatch agent."], ["StatusCheckFailed", false, "Published by default."]],
    explanation: "Memory and disk-space usage come from inside the operating system, so they need the CloudWatch agent.", reference: "https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/Install-CloudWatch-Agent.html" },
  { key: "ec2-spot-batch", kind: "single", difficulty: "beginner", domain: "aws", service: "EC2", certifications: ["clf", "saa"], tags: ["cost"],
    prompt: "A nightly batch job can be stopped and restarted at any time. Which purchase option is cheapest?",
    options: [["On-Demand Instances", false, "Flexible but the most expensive per hour."], ["Spot Instances", true, "Spare capacity at a large discount; fits interruptible work."], ["Dedicated Hosts", false, "For licensing or compliance needs; expensive."], ["Reserved Instances for 3 years", false, "Good for steady 24/7 load, not a short nightly job."]],
    explanation: "Spot is designed for fault-tolerant, interruptible workloads and can be up to about 90% cheaper than On-Demand." },
  { key: "ec2-system-check", kind: "single", difficulty: "intermediate", domain: "aws", service: "EC2", certifications: ["soa"], tags: ["troubleshooting"],
    prompt: "An EBS-backed instance fails its system status check. What is the usual fix?",
    options: [["Reboot the instance", false, "A reboot stays on the same host."], ["Stop and start the instance", true, "Starting again places it on a new, healthy host."], ["Detach the root volume", false, "Does not address the host problem."], ["Change the security group", false, "Unrelated to host health."]],
    explanation: "System status checks reflect the underlying host. Stop and start moves an EBS-backed instance to new hardware." },
  { key: "ec2-imdsv2", kind: "single", difficulty: "intermediate", domain: "aws", service: "EC2", certifications: ["saa", "soa"], tags: ["security"],
    prompt: "Why should you require IMDSv2 on EC2 instances?",
    options: [["It makes the metadata service faster", false, "Speed is not the reason."], ["It protects role credentials from server-side request forgery by requiring a session token", true, "A PUT request for a token is needed first, which most SSRF bugs cannot make."], ["It encrypts EBS volumes", false, "Encryption is a separate EBS setting."], ["It is needed for Session Manager", false, "Session Manager works with either version."]],
    explanation: "IMDSv2 uses session tokens obtained with a PUT request, blocking the common SSRF path to instance role credentials." },
  { key: "iam-explicit-deny", kind: "truefalse", difficulty: "beginner", domain: "aws", service: "IAM", certifications: ["clf", "saa"], tags: ["policy evaluation"],
    prompt: "An Allow in an identity policy overrides an explicit Deny in a service control policy.",
    options: [["True", false, "An explicit Deny always wins."], ["False", true, "Explicit Deny anywhere in the evaluation wins over any Allow."]],
    explanation: "IAM evaluation: default deny, then any explicit Deny wins, then an Allow is needed from the applicable policies." },
  { key: "iam-scp-grant", kind: "single", difficulty: "intermediate", domain: "aws", service: "IAM", certifications: ["saa", "soa"], tags: ["organizations"],
    prompt: "What does a service control policy (SCP) do?",
    options: [["Grants permissions to every user in the account", false, "SCPs never grant."], ["Sets the maximum permissions available in member accounts", true, "It filters what identity policies can allow."], ["Replaces IAM roles", false, "Roles are still needed."], ["Encrypts CloudTrail logs", false, "Unrelated."]],
    explanation: "SCPs are guardrails. An action must be allowed by both the SCP and an identity or resource policy." },
  { key: "iam-ec2-access", kind: "single", difficulty: "beginner", domain: "aws", service: "IAM", certifications: ["clf", "saa", "dva"], tags: ["roles"],
    prompt: "What is the most secure way for an application on EC2 to read from S3?",
    options: [["Store an access key in the application config", false, "Long-term keys can leak."], ["Attach an IAM role through an instance profile", true, "Temporary credentials are delivered and rotated automatically."], ["Make the bucket public", false, "Exposes the data to everyone."], ["Use the root user's keys", false, "Never use root keys."]],
    explanation: "Instance roles give short-lived credentials through the instance metadata service, with no secrets on disk." },
  { key: "iam-kms-deny", kind: "troubleshooting", difficulty: "advanced", domain: "aws", service: "IAM", certifications: ["soa", "dva"], tags: ["kms", "troubleshooting"],
    prompt: "A role has s3:GetObject on a bucket, but downloads fail with AccessDenied. The bucket uses SSE-KMS with a customer managed key. What is the most likely cause?",
    options: [["The bucket is in another Region", false, "Region mismatch gives a redirect error, not AccessDenied."], ["The role is missing kms:Decrypt on the key, or the key policy does not allow it", true, "Reading SSE-KMS objects also needs permission to decrypt with the key."], ["S3 Block Public Access is on", false, "Block Public Access does not affect a private role's access."], ["Versioning is disabled", false, "Unrelated to permissions."]],
    explanation: "For SSE-KMS objects, S3 calls KMS on your behalf; the caller needs kms:Decrypt allowed by both its IAM policy and the key policy." },
  { key: "cw-retention", kind: "single", difficulty: "beginner", domain: "aws", service: "CloudWatch", certifications: ["soa"], tags: ["logs", "cost"],
    prompt: "What is the default retention of a new CloudWatch Logs log group?",
    options: [["7 days", false, "Not the default."], ["30 days", false, "Not the default."], ["1 year", false, "Not the default."], ["Never expire", true, "Logs are kept until you set a retention policy."]],
    explanation: "New log groups never expire, which is why setting retention is a standard cost control." },
  { key: "cw-composite", kind: "single", difficulty: "intermediate", domain: "aws", service: "CloudWatch", certifications: ["soa"], tags: ["alarms"],
    prompt: "You want one page only when both high latency AND high error rate alarms fire. What do you use?",
    options: [["A metric filter", false, "Turns logs into metrics."], ["A composite alarm", true, "Combines alarm states with AND, OR and NOT."], ["Anomaly detection", false, "Builds a band for one metric."], ["A dashboard", false, "Shows data, does not alert."]],
    explanation: "Composite alarms reduce noise by alerting on a combination of other alarm states." },
  { key: "cw-cost-multi", kind: "multi", difficulty: "intermediate", domain: "aws", service: "CloudWatch", certifications: ["soa"], tags: ["cost"],
    prompt: "Which TWO actions most directly reduce a large CloudWatch Logs bill?",
    options: [["Lower the application log level from DEBUG to INFO in production", true, "Ingestion is usually the largest cost; less data in, less cost."], ["Set a retention policy on log groups", true, "Stops storage growing forever."], ["Enable detailed monitoring on EC2", false, "Adds metric cost; unrelated to logs."], ["Create more dashboards", false, "Dashboards cost money and do not reduce log volume."]],
    explanation: "Reduce what you ingest and how long you keep it. Ingestion per GB is typically the main driver." },
  { key: "cw-3of5", kind: "single", difficulty: "beginner", domain: "aws", service: "CloudWatch", certifications: ["soa"], tags: ["alarms"],
    prompt: "An alarm is set to 3 out of 5 datapoints. When does it go to ALARM?",
    options: [["After any single breaching datapoint", false, "That would be 1 of 1."], ["When 3 of the last 5 evaluation periods breach", true, "M out of N smooths out single spikes."], ["After 15 minutes regardless", false, "Depends on the period."], ["Only when all 5 breach", false, "That would be 5 of 5."]],
    explanation: "M out of N alarms trade a little speed for much less noise." },
  { key: "vpc-nat", kind: "single", difficulty: "beginner", domain: "aws", service: "VPC", certifications: ["clf", "saa"], tags: ["networking"],
    prompt: "Instances in a private subnet need to download OS updates from the internet, without being reachable from it. What do you add?",
    options: [["An internet gateway route in the private subnet", false, "That would make it a public subnet."], ["A NAT gateway in a public subnet, with a route from the private subnet", true, "Outbound only; no inbound connections."], ["A VPC peering connection", false, "Connects VPCs, not the internet."], ["An Elastic IP on each instance", false, "Makes instances reachable."]],
    explanation: "A NAT gateway allows outbound connections from private subnets while blocking inbound ones." },
  { key: "vpc-sg-stateful", kind: "truefalse", difficulty: "beginner", domain: "aws", service: "VPC", certifications: ["clf", "saa"], tags: ["security groups"],
    prompt: "Security groups are stateful: return traffic for an allowed inbound connection is allowed automatically.",
    options: [["True", true, "Security groups track connections."], ["False", false, "That describes network ACLs, which are stateless."]],
    explanation: "Security groups are stateful; network ACLs are stateless and need explicit rules both ways." },
  { key: "vpc-endpoint-cost", kind: "scenario", difficulty: "intermediate", domain: "aws", service: "VPC", certifications: ["saa", "soa"], tags: ["cost"],
    context: "Private EC2 instances upload 20 TB per month to S3 in the same Region through a NAT gateway. The NAT data processing charge is the largest line on the bill.",
    prompt: "What is the cheapest change?",
    options: [["Add a gateway VPC endpoint for S3 and route the private subnets to it", true, "Gateway endpoints for S3 have no hourly or data charge and bypass the NAT."], ["Move instances to public subnets", false, "Increases exposure; avoids NAT but is a poor security trade."], ["Use a larger NAT gateway", false, "NAT gateways do not have sizes; cost is per GB."], ["Enable S3 Transfer Acceleration", false, "Adds cost; meant for long-distance uploads."]],
    explanation: "S3 and DynamoDB gateway endpoints are free and keep traffic off the NAT gateway." },
  { key: "s3-versioning-delete", kind: "single", difficulty: "beginner", domain: "aws", service: "S3", certifications: ["clf", "saa"], tags: ["data protection"],
    prompt: "Which S3 feature lets you recover an object that was accidentally overwritten or deleted?",
    options: [["S3 Transfer Acceleration", false, "Speeds up uploads."], ["Versioning", true, "Keeps previous versions; a delete adds a delete marker."], ["Static website hosting", false, "Unrelated."], ["Requester Pays", false, "Billing setting."]],
    explanation: "With versioning on, overwrites create new versions and deletes add a delete marker that can be removed." },
  { key: "s3-strong-consistency", kind: "truefalse", difficulty: "intermediate", domain: "aws", service: "S3", certifications: ["saa", "dva"], tags: ["consistency"],
    prompt: "Amazon S3 provides strong read-after-write consistency for PUTs and DELETEs of objects.",
    options: [["True", true, "Since December 2020, all S3 GET, PUT, LIST and DELETE operations are strongly consistent."], ["False", false, "This was true of older S3 behaviour only."]],
    explanation: "S3 is strongly consistent for object operations, so a read right after a write returns the latest data.", reference: "https://aws.amazon.com/s3/consistency/" },
  { key: "lambda-concurrency", kind: "troubleshooting", difficulty: "intermediate", domain: "aws", service: "Lambda", certifications: ["dva", "soa"], tags: ["concurrency"],
    prompt: "A critical function is throttled whenever a batch function runs in the same account. What guarantees capacity for the critical function?",
    options: [["Increase its memory", false, "Does not change concurrency."], ["Configure reserved concurrency for the critical function", true, "Reserves part of the account pool that no other function can use."], ["Enable X-Ray", false, "Tracing only."], ["Use a larger timeout", false, "Longer timeouts can increase concurrency use."]],
    explanation: "Reserved concurrency both guarantees and caps a function's concurrency within the Regional account limit." },
  { key: "lambda-db-conn", kind: "single", difficulty: "advanced", domain: "aws", service: "Lambda", certifications: ["dva"], tags: ["rds"],
    prompt: "A Lambda function connected to RDS exhausts database connections at high concurrency. Which change helps most?",
    options: [["Use RDS Proxy and create the client outside the handler", true, "Pools and reuses connections across invocations."], ["Increase the Lambda timeout", false, "Holds connections longer."], ["Move the function out of the VPC", false, "It still needs network access to RDS."], ["Raise Lambda memory to 10 GB", false, "Does not reduce connections."]],
    explanation: "RDS Proxy pools connections, and reusing the client in warm environments avoids one new connection per invocation." },
  { key: "alb-502-keepalive", kind: "troubleshooting", difficulty: "advanced", domain: "aws", service: "ALB", certifications: ["soa"], tags: ["load balancing"],
    context: "ALB idle timeout is 60 seconds. The Node.js targets use the default keepAliveTimeout of 5 seconds. About 1% of requests return 502 with target_status_code '-'.",
    prompt: "What is the fix?",
    options: [["Set the target keep-alive timeout higher than the ALB idle timeout", true, "The ALB then never reuses a connection the target has closed."], ["Lower the health check interval", false, "Health checks pass; unrelated."], ["Enable sticky sessions", false, "Does not change connection reuse timing."], ["Add more targets", false, "The race happens on every target."]],
    explanation: "Targets should keep idle connections open longer than the load balancer does." },
  { key: "apigw-429", kind: "single", difficulty: "intermediate", domain: "aws", service: "API Gateway", certifications: ["dva", "soa"], tags: ["throttling"],
    prompt: "API Gateway returns 429 for one API key only; the backend shows no errors. What is the likely limit?",
    options: [["The usage plan's rate or burst limit for that key", true, "Per-key limits are enforced before the backend is called."], ["Lambda concurrency", false, "That would show Lambda throttles."], ["WAF rate rule", false, "WAF blocks are 403 by default."], ["S3 request rate", false, "Unrelated."]],
    explanation: "Usage plans throttle per API key; 429 responses with no integration status come from API Gateway itself." },
  { key: "k8s-137", kind: "single", difficulty: "intermediate", domain: "devops", service: "Kubernetes", certifications: [], tags: ["troubleshooting"],
    prompt: "A container terminates with reason OOMKilled and exit code 137. What happened?",
    options: [["It exceeded its memory limit and the kernel killed it", true, "137 = 128 + 9 (SIGKILL) from the OOM killer."], ["Its liveness probe failed", false, "Probe failures produce events and usually SIGTERM (143)."], ["The image could not be pulled", false, "That shows ImagePullBackOff."], ["A ConfigMap is missing", false, "That shows CreateContainerConfigError."]],
    explanation: "OOMKilled means the container's cgroup memory limit was exceeded." },
  { key: "k8s-requests", kind: "single", difficulty: "intermediate", domain: "devops", service: "Kubernetes", certifications: [], tags: ["scheduling"],
    prompt: "Which value does the Kubernetes scheduler use to decide whether a pod fits on a node?",
    options: [["Resource requests", true, "Scheduling sums requests against node allocatable capacity."], ["Resource limits", false, "Limits cap usage at runtime."], ["Current CPU usage", false, "The default scheduler does not use live usage."], ["Replica count", false, "Unrelated to a single pod's placement."]],
    explanation: "Requests drive scheduling; limits are enforced by the kubelet and kernel at runtime." },
  { key: "tf-state-lock", kind: "single", difficulty: "intermediate", domain: "devops", service: "Terraform", certifications: [], tags: ["state"],
    prompt: "Why use state locking with a Terraform S3 backend?",
    options: [["To stop two applies changing the same state at once", true, "Concurrent writes can corrupt state."], ["To encrypt the state file", false, "Encryption is a separate setting."], ["To make plans faster", false, "Locking adds a step."], ["To store provider plugins", false, "Unrelated."]],
    explanation: "Locking (a DynamoDB table, or S3 native locking in recent versions) prevents concurrent operations on the same state." },
  { key: "tf-plan-before", kind: "truefalse", difficulty: "beginner", domain: "devops", service: "Terraform", certifications: [], tags: ["workflow"],
    prompt: "`terraform plan` changes real infrastructure.",
    options: [["True", false, "Plan only shows proposed changes."], ["False", true, "Only apply makes changes."]],
    explanation: "Plan compares configuration with state and the real world, then shows a diff without changing anything." },
  { key: "cicd-oidc", kind: "architecture", difficulty: "advanced", domain: "devops", service: "GitHub Actions", certifications: [], tags: ["security", "ci/cd"],
    prompt: "What is the recommended way for GitHub Actions to deploy to AWS?",
    options: [["Store an IAM user's access keys as repository secrets", false, "Long-term keys can leak and must be rotated."], ["Use OIDC federation to assume an IAM role scoped by repository and branch", true, "Short-lived credentials, no stored secrets."], ["Use the root user", false, "Never."], ["Make the S3 bucket public", false, "Unrelated and unsafe."]],
    explanation: "GitHub's OIDC token is exchanged with STS for temporary role credentials; the trust policy limits which repo and branch can assume it." },
  { key: "sre-error-budget", kind: "single", difficulty: "beginner", domain: "sre", service: "SLOs", certifications: [], tags: ["slo"],
    prompt: "A service has a 99.9% monthly availability SLO. About how much downtime is the error budget in a 30-day month?",
    options: [["About 4.3 minutes", false, "That is closer to 99.99%."], ["About 43 minutes", true, "0.1% of 43,200 minutes is 43.2 minutes."], ["About 7.2 hours", false, "That is 99%."], ["About 1 day", false, "Far too much."]],
    explanation: "Error budget = (1 − SLO) × period. 0.001 × 30 × 24 × 60 ≈ 43 minutes." },
  { key: "sre-sli", kind: "single", difficulty: "beginner", domain: "sre", service: "SLOs", certifications: [], tags: ["sli"],
    prompt: "Which is a good availability SLI for an API?",
    options: [["CPU utilization of the servers", false, "A cause signal, not what users experience."], ["Proportion of requests that succeed within 500 ms", true, "Measures user-visible good events over total events."], ["Number of deployments per day", false, "A delivery metric."], ["Count of open tickets", false, "Not a service level indicator."]],
    explanation: "SLIs should measure what users feel, usually as good events divided by valid events." },
  { key: "sre-postmortem", kind: "multi", difficulty: "intermediate", domain: "sre", service: "Incident management", certifications: [], tags: ["postmortem"],
    prompt: "Which TWO belong in a blameless postmortem?",
    options: [["A timeline of what happened and when", true, "Shared facts first."], ["Action items with owners and dates", true, "So the fix actually happens."], ["The name of the engineer who caused it", false, "Blameless reviews focus on systems, not people."], ["A guarantee it will never happen again", false, "Not realistic; reduce likelihood and impact instead."]],
    explanation: "Good postmortems give a timeline, impact, contributing factors and owned follow-ups, without blame." },
  { key: "sre-retry-jitter", kind: "single", difficulty: "intermediate", domain: "sre", service: "Resilience", certifications: ["dva"], tags: ["retries"],
    prompt: "Why add jitter to exponential backoff?",
    options: [["So many clients do not retry at the same moment", true, "Spreads retries out and avoids synchronized waves."], ["To make each retry faster", false, "Jitter adds a random delay."], ["To skip retries entirely", false, "Retries still happen."], ["To encrypt retries", false, "Unrelated."]],
    explanation: "Without jitter, clients that failed together retry together, causing repeated load spikes." },
  { key: "platform-gitops", kind: "single", difficulty: "intermediate", domain: "platform", service: "GitOps", certifications: [], tags: ["gitops"],
    prompt: "What is the core idea of GitOps?",
    options: [["Git is the source of truth and an agent reconciles the cluster to match it", true, "Pull-based reconciliation from a repository."], ["Engineers run kubectl apply from laptops", false, "That is what GitOps replaces."], ["Store secrets in plain text in Git", false, "Never."], ["Use Git only for application code", false, "GitOps includes environment configuration."]],
    explanation: "Tools such as Argo CD or Flux watch a repository and continuously make the live state match it." },
  { key: "ai-rag", kind: "single", difficulty: "beginner", domain: "ai", service: "RAG", certifications: [], tags: ["llm"],
    prompt: "What does retrieval-augmented generation (RAG) add to a language model?",
    options: [["Relevant documents fetched at question time and given to the model as context", true, "Grounds answers in your own, current content."], ["New training of the model's weights", false, "That is fine-tuning."], ["A faster GPU", false, "Unrelated."], ["Guaranteed correct answers", false, "It reduces, not removes, errors."]],
    explanation: "RAG retrieves relevant chunks (often by vector search) and includes them in the prompt." },
];

/** Records ready to POST, all private drafts. */
export const starterQuestionRecord = (q: StarterQuestion) => ({
  kind: q.kind, prompt: q.prompt, ...(q.context ? { context: q.context } : {}), explanation: q.explanation, ...(q.reference ? { reference: q.reference } : {}),
  difficulty: q.difficulty, domain: q.domain, service: q.service, certifications: q.certifications, tags: q.tags, starterKey: q.key,
  options: q.options.map(([text, correct, why], i) => ({ id: "abcdefgh"[i]!, text, correct, why })),
});
