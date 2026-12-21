/**
 * Seed and demo content. Everything here is safe to publish: no customer names, tenant ids,
 * account ids or exact internal metrics. Edit freely; the seeder writes it once per environment.
 * Values marked SAMPLE are illustrative and labelled as such in the UI.
 */

export const seedProfile = {
  fullName: "Manikanta Kuppala",
  headline: "Cloud Operations Engineer building reliable, observable, secure, and cost-efficient cloud platforms.",
  summary:
    "I run production cloud workloads day to day: watching the signals, catching problems before customers do, and turning repeated manual work into automation. My focus is AWS operations, SRE practice and FinOps, and I'm currently deepening Terraform, Kubernetes and agentic AI for operations.",
  location: "Bengaluru, India",
  primarySkills: ["AWS", "CloudWatch", "Incident response", "Terraform", "Python", "Docker", "FinOps"],
  skillGroups: [
    { category: "AWS", skills: ["EC2", "Lambda", "S3", "IAM", "RDS", "DynamoDB", "API Gateway", "CloudWatch", "Cost Explorer"] },
    { category: "Cloud Operations", skills: ["Production monitoring", "Alert triage", "Proactive ticketing", "Shift handover", "Runbooks"] },
    { category: "SRE", skills: ["SLIs and SLOs", "MTTD / MTTR", "Post-incident reviews", "Toil reduction"] },
    { category: "Observability", skills: ["CloudWatch dashboards", "Log investigation", "Metrics design", "Synthetic checks"] },
    { category: "DevOps & IaC", skills: ["Terraform", "GitHub Actions", "Docker", "Kubernetes (learning)"] },
    { category: "Automation", skills: ["Python", "Bash", "Scheduled reports", "API integrations"] },
    { category: "FinOps", skills: ["Cost allocation", "Rightsizing", "Savings Plans", "Anomaly detection", "Tag governance"] },
    { category: "Data & Networking", skills: ["SQL", "DynamoDB modelling", "VPC basics", "DNS troubleshooting"] },
  ],
};

export const seedExperience = [
  {
    role: "Cloud Operations Engineer",
    organization: "Current organization (edit before publishing)",
    startDate: "2023-01-01",
    endDate: null,
    responsibilities: [
      "Monitor production services and API platforms across shifts, triaging alerts by priority.",
      "Investigate incidents end to end and raise proactive tickets before customers are affected.",
      "Build dashboards and automated reports that replace manual daily checks.",
    ],
    technologies: ["AWS", "CloudWatch", "Zendesk", "Python", "SQL"],
    achievements: ["Detected an API usage spike early and drove a caching fix", "Automated a daily operational report"],
  },
];

export const seedAchievements = [
  { title: "Caught an API usage spike before it hit rate limits", date: "2025-08-14", category: "detection", description: "Noticed abnormal call growth on a dashboard, traced it to a polling loop and coordinated a caching change.", metricLabel: "API calls", sanitizedValue: "~40% fewer calls after the fix" },
  { title: "Automated the daily operations report", date: "2025-05-02", category: "automation", description: "Replaced a manual spreadsheet routine with a scheduled script and dashboard.", metricLabel: "Time saved", sanitizedValue: "Roughly an hour of toil removed per day" },
  { title: "Added alerting for a scheduler service", date: "2025-10-20", category: "reliability", description: "Added alarms on job lag and failure counts after spotting silent scheduler failures.", metricLabel: "Coverage", sanitizedValue: "Silent failures now alert within minutes" },
];

export const seedProjects = [
  {
    slug: "adp-api-calls-dashboard", demoUrl: "https://kuppalamani.github.io/demos/api-calls.html",
    title: "ADP API Calls Dashboard",
    tagline: "Making third-party API consumption visible, so spikes are caught before they become outages or overage bills.",
    order: 1,
    awsServices: ["Lambda", "EventBridge Scheduler", "DynamoDB", "CloudWatch", "S3", "API Gateway"],
    caseStudy: {
      problem: "API consumption against an external payroll platform was only visible after the fact, so usage spikes surfaced as throttling or unexpected cost.",
      context: "Several internal services call the same external API. No single team owned the total picture.",
      architecture: "A scheduled Lambda collects usage counters, normalises them into DynamoDB, and publishes CloudWatch custom metrics. A dashboard shows per-service trends with alarms on rate-of-change, not just absolute thresholds.",
      technologies: ["Python", "AWS Lambda", "DynamoDB", "CloudWatch", "EventBridge"],
      implementation: "Collector runs every five minutes with idempotent writes keyed by service and window. Alarms use anomaly detection bands to avoid static thresholds that go stale.",
      security: "Read-only API credentials in Secrets Manager, least-privilege execution role, no payload data stored, only counts.",
      reliability: "Retries with backoff and a dead-letter queue; a freshness alarm fires if the collector stops reporting.",
      monitoring: "Dashboards by service and hour; alarms route to the on-call channel with a runbook link.",
      costConsiderations: "Serverless and on-demand capacity; metric cardinality kept deliberately low.",
      challenges: "Separating legitimate growth from runaway loops. Rate-of-change alarms plus a per-caller breakdown made the difference.",
      outcome: "A polling loop was identified within the first weeks and replaced with caching, cutting calls substantially.",
      futureImprovements: "Forecast monthly consumption against contract limits and alert on projected overage.",
    },
  },
  {
    slug: "customer-support-india-dashboard", demoUrl: "https://kuppalamani.github.io/demos/support.html",
    title: "Customer Support India Dashboard",
    tagline: "One view of ticket load, priority mix, proactive work and shift coverage for a support operations team.",
    order: 2,
    awsServices: ["Lambda", "DynamoDB", "S3", "Cognito", "CloudFront"],
    caseStudy: {
      problem: "Ticket priorities, proactive work and shift coverage lived in separate tools, making monthly reporting slow and team performance hard to discuss fairly.",
      context: "A follow-the-sun support team handling P1–P3 tickets from Zendesk across rotating shifts.",
      architecture: "Scheduled ingestion from the Zendesk API into DynamoDB, aggregated views per shift and month, with an admin-only area for skill ratings.",
      technologies: ["Zendesk API", "Python", "React", "DynamoDB", "Cognito"],
      implementation: "Incremental ticket export with cursor tracking, P1/P2/P3 and proactive tagging, roster imported from CSV, monthly report export.",
      security: "Role-based access with an admin group for performance data; no customer identifiers in reports.",
      reliability: "Cursor checkpoints make ingestion resumable; failed pages are retried individually.",
      monitoring: "Ingestion lag and error-count alarms.",
      costConsiderations: "Pay-per-request storage and static hosting on CloudFront.",
      challenges: "Fair performance views across uneven shift loads; normalising by tickets per shift hour helped.",
      outcome: "Monthly reporting moved from a manual exercise to an export, and shift gaps became visible in advance.",
      futureImprovements: "SLA breach prediction from queue depth and roster coverage.",
    },
  },
  {
    slug: "aws-finops-dashboard", demoUrl: "https://kuppalamani.github.io/demos/finops.html",
    title: "AWS FinOps Cost Optimization Dashboard",
    tagline: "Cost visibility, anomaly detection and a tracked path from recommendation to realised savings.",
    order: 3,
    awsServices: ["Cost Explorer", "CUR 2.0", "Athena", "S3", "Compute Optimizer", "Budgets", "Cost Anomaly Detection", "Lambda"],
    caseStudy: {
      problem: "Cost data was available but not actionable: recommendations were seen, rarely implemented, and savings were never verified.",
      context: "Multi-account AWS Organization with inconsistent tagging.",
      architecture: "CUR exports land in S3 and are queried with Athena; Cost Explorer, Compute Optimizer and Budgets APIs are read through read-only cross-account roles. Recommendations flow into an action tracker with owners, rollback plans and verification.",
      technologies: ["Athena", "Python", "Lambda", "DynamoDB", "React", "ECharts"],
      implementation: "Daily ingestion, cost allocation by tag with an unallocated bucket, 19 recommendation types, and a status flow from New to Verified.",
      security: "No access keys stored; STS AssumeRole with external id into read-only roles only.",
      reliability: "Data-freshness metrics and alarms; ingestion is idempotent per account and day.",
      monitoring: "Freshness, ingestion errors and API throttling are tracked on an ops dashboard.",
      costConsiderations: "Athena queries partitioned by month; results cached to keep query spend negligible.",
      challenges: "Proving savings, not just estimating them. Verification compares post-change cost against a pre-change baseline.",
      outcome: "Demonstrates the full loop from detection to verified savings. Figures shown publicly are sample data.",
      futureImprovements: "Unit-economics views (cost per tenant or per API call).",
    },
  },
];

export const seedLearningTracks = [
  "Terraform", "Agentic AI", "Retrieval-Augmented Generation", "Large Language Models", "Prompt Engineering",
  "Docker", "Kubernetes", "AWS EC2", "AWS Lambda", "Amazon S3", "AWS IAM", "Amazon RDS", "Amazon DynamoDB",
  "Amazon API Gateway", "Amazon Kiro", "AWS Database Migration Service", "AWS Networking", "AWS Security",
  "AWS Monitoring", "DevOps tools", "Python automation", "FinOps",
].map((name, i) => ({
  name,
  category: /AWS|Amazon/.test(name) ? "AWS" : /AI|RAG|Language|Prompt|Retrieval/.test(name) ? "AI" : name === "FinOps" ? "FinOps" : "DevOps",
  status: i < 2 ? "in_progress" : i < 7 ? "planned" : "not_started",
  priority: i < 3 ? "high" : "medium",
  estimatedHours: 20,
  sequenced: name === "Terraform" || name === "Agentic AI",
  ...(name === "Agentic AI" ? {
    description: "From what an agent is to running one on AWS: tool use, MCP, stateful agents with human approval, and AgentCore. Add your own YouTube channels and notes as you go.",
    estimatedHours: 40, targetLevel: 3,
  } : {}),
}));

/** Resources for the two in-progress tracks. URLs point at official documentation. */
export const seedLearningResources: Record<string, Array<{ kind: string; title: string; url: string; totalItems: number; completedItems: number; totalMinutes: number; watchedMinutes: number; status: string; practiceTask?: string }>> = {
  Terraform: [
    { kind: "documentation", title: "Terraform: Get started on AWS", url: "https://developer.hashicorp.com/terraform/tutorials/aws-get-started", totalItems: 8, completedItems: 8, totalMinutes: 120, watchedMinutes: 120, status: "completed" },
    { kind: "documentation", title: "Terraform language: modules", url: "https://developer.hashicorp.com/terraform/language/modules", totalItems: 6, completedItems: 3, totalMinutes: 90, watchedMinutes: 45, status: "in_progress" },
    { kind: "documentation", title: "State and remote backends", url: "https://developer.hashicorp.com/terraform/language/state", totalItems: 5, completedItems: 0, totalMinutes: 75, watchedMinutes: 0, status: "locked" },
  ],
  // A sequenced path: each step unlocks the next. Add your own YouTube channels, playlists and
  // uploaded notes to the track as you go; they slot in after these.
  "Agentic AI": [
    { kind: "article", title: "1. Agents vs workflows: Building effective agents", url: "https://www.anthropic.com/engineering/building-effective-agents", totalItems: 1, completedItems: 0, totalMinutes: 45, watchedMinutes: 0, status: "available",
      practiceTask: "Write a one-page note: for three on-call tasks you do, would a fixed workflow or an agent fit better, and why?" },
    { kind: "documentation", title: "2. Tool use: letting a model call your code", url: "https://docs.claude.com/en/docs/agents-and-tools/tool-use/overview", totalItems: 4, completedItems: 0, totalMinutes: 90, watchedMinutes: 0, status: "locked",
      practiceTask: "Build a script where the model answers \"what did Lambda cost this week?\" by calling a get_cost(service) tool you write." },
    { kind: "documentation", title: "3. Model Context Protocol (MCP)", url: "https://modelcontextprotocol.io/docs/getting-started/intro", totalItems: 3, completedItems: 0, totalMinutes: 90, watchedMinutes: 0, status: "locked",
      practiceTask: "Build a small MCP server that exposes this week's shift roster as a tool, and query it from an MCP client." },
    { kind: "documentation", title: "4. Stateful agents with LangGraph", url: "https://docs.langchain.com/oss/python/langgraph/overview", totalItems: 4, completedItems: 0, totalMinutes: 120, watchedMinutes: 0, status: "locked",
      practiceTask: "Build a two-step ops agent: it reads a CloudWatch alarm, proposes a fix, and waits for your approval before doing anything." },
    { kind: "documentation", title: "5. Running agents on AWS: Amazon Bedrock AgentCore", url: "https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/what-is-bedrock-agentcore.html", totalItems: 3, completedItems: 0, totalMinutes: 120, watchedMinutes: 0, status: "locked",
      practiceTask: "Deploy the approval agent to AgentCore Runtime and follow one request through its traces in CloudWatch." },
  ],
};

export const seedGoalTemplates = [
  { key: "terraform", title: "Complete Terraform", category: "learning", milestones: ["Core workflow", "Modules", "Remote state", "Deploy this app with Terraform"] },
  { key: "agentic_ai", title: "Learn Agentic AI", category: "learning", milestones: ["Tool use", "Agent loops", "Evaluation", "Ship an ops agent"] },
  { key: "rag_app", title: "Build a RAG application", category: "projects", milestones: ["Chunking & embeddings", "Retrieval", "Evaluation set", "Deploy"] },
  { key: "docker", title: "Learn Docker", category: "learning", milestones: ["Images", "Compose", "Multi-stage builds"] },
  { key: "kubernetes", title: "Learn Kubernetes", category: "learning", milestones: ["Pods & deployments", "Services & ingress", "EKS", "Observability"] },
  { key: "aws_core", title: "Master AWS core services", category: "learning", milestones: ["Compute", "Storage", "IAM", "Networking", "Databases"] },
  { key: "youtube_channel", title: "Create a YouTube channel", category: "content", milestones: ["Niche & name", "Characters", "First 3 videos", "Publish cadence"] },
  { key: "devops_instagram", title: "Launch a DevOps Instagram page", category: "social", milestones: ["Handle & bio", "30 meme drafts", "Daily posting for 4 weeks"] },
  { key: "finops_dashboard", title: "Complete the FinOps dashboard", category: "projects", milestones: ["CUR ingestion", "KPIs", "Recommendations", "Savings tracking"] },
  { key: "cloud_interviews", title: "Prepare for cloud interviews", category: "career", milestones: ["Question bank 100+", "Mock rounds", "System design practice"] },
];

export const seedInterviewQuestions = [
  { category: "aws", difficulty: 2, question: "How would you troubleshoot a Lambda function that suddenly started timing out?",
    recommendedAnswer: "Check CloudWatch metrics first: Duration against the timeout, Throttles, Errors and ConcurrentExecutions. Read the logs for the slow invocations and use X-Ray to see which downstream call is slow. Common causes: a slow dependency (database, external API), a VPC function without a NAT path or endpoint, cold starts after a package or memory change, or connection pools not reused. Fix the cause, then set timeouts on downstream calls shorter than the function timeout and add an alarm on Duration." },
  { category: "sre", difficulty: 3, question: "Define an SLO for an internal API and explain how you'd use its error budget.",
    recommendedAnswer: "Pick an SLI users feel, such as the share of requests answered successfully in under 300 ms, measured at the load balancer. Set an SLO like 99.9% over 28 days, which allows about 40 minutes of bad requests. The error budget is that 0.1%. While budget remains, the team ships normally; when it burns fast (burn-rate alerts at, say, 14x over 1 hour), page someone; when it's exhausted, pause risky releases and spend time on reliability until it recovers." },
  { category: "networking", difficulty: 3, question: "An EC2 instance in a private subnet can't reach the internet. Walk through your checks.",
    recommendedAnswer: "Work along the path. Route table of the private subnet: 0.0.0.0/0 must point to a NAT gateway. The NAT gateway must sit in a public subnet whose route table sends 0.0.0.0/0 to an internet gateway, and it needs an Elastic IP. Security group: outbound rules must allow the traffic. Network ACLs on both subnets: allow outbound and the return ephemeral ports (1024-65535). DNS: VPC DNS resolution enabled. Then test with curl and use VPC Reachability Analyzer or flow logs to find where packets stop." },
  { category: "terraform", difficulty: 2, question: "What problems does remote state with locking solve?",
    recommendedAnswer: "Remote state (for example in S3) gives the whole team one shared, versioned source of truth instead of state files on laptops, keeps secrets in state off developer machines, and lets CI run plans. Locking (DynamoDB, or S3 native locking) stops two applies from running at once and corrupting state. Add bucket versioning and encryption so a bad apply can be rolled back." },
  { category: "kubernetes", difficulty: 3, question: "A pod is stuck in CrashLoopBackOff. What do you look at first?",
    recommendedAnswer: "kubectl describe pod for events, exit code and last state; kubectl logs --previous for the crashed container's output. Exit code 137 usually means OOMKilled, so check memory limits; 1 often means an app error or missing config. Check that ConfigMaps, Secrets and environment variables exist, that the image and command are right, and that liveness probes aren't killing a slow-starting app (use a startup probe)." },
  { category: "finops", difficulty: 2, question: "Explain the difference between Savings Plans coverage and utilization.",
    recommendedAnswer: "Coverage is the share of eligible spend that a Savings Plan covers; the rest runs at On-Demand rates, so low coverage means money left on the table. Utilization is how much of the commitment you actually use each hour; below 100% means you are paying for commitment you don't use. Aim for high utilization first, then raise coverage gradually as usage proves steady." },
  { category: "aws", difficulty: 2, question: "An Elastic Beanstalk environment turns Severe with many 5xx errors. How do you respond?",
    recommendedAnswer: "Check the health page for which instances are failing and why (5xx share, latency, CPU). Read the load balancer metrics: are 5xx from the targets or the load balancer itself? Pull recent application and web server logs and look for the first errors after the last deployment or configuration change. If a deploy caused it, roll back to the previous version. If instances are overloaded, scale out and then find the cause. Afterwards add an alarm on target 5xx rate so it's caught before the health turns Severe." },
  { category: "aws", difficulty: 3, question: "DynamoDB writes are being throttled during a batch job. What can cause it and how do you fix it?",
    recommendedAnswer: "Either the table or index lacks capacity, or writes concentrate on a hot partition key. Check ThrottledRequests, consumed against provisioned capacity, and whether a GSI is throttling (a throttled GSI throttles the table). Fixes: spread writes with a better key or write sharding, use exponential backoff with jitter (the SDKs do this), raise capacity or use on-demand for spiky jobs, and pace the batch job instead of firing everything at once." },
  { category: "linux", difficulty: 2, question: "A Linux server's disk is full. How do you find and fix it safely?",
    recommendedAnswer: "df -h to see which filesystem, then du -xh --max-depth=1 / | sort -h to find the big directories. Also check df -i for inode exhaustion. Look for large logs in /var/log and rotate or compress them with logrotate. If space doesn't come back after deleting, a process still holds the deleted file: lsof +L1 shows it, so restart that process. Then fix the cause: log rotation, retention, or a bigger volume, and add a disk alarm at 80%." },
  { category: "monitoring", difficulty: 2, question: "How would you use CloudWatch Logs Insights to find what caused a burst of 5xx errors?",
    recommendedAnswer: "Query the application or load balancer logs for the time window: filter status >= 500, then stats count() by bin(1m) to see when it started, and stats count() by path, tenant or error message to see what's common. Take a request ID from a failing request and follow it through the related service logs. Compare against the deploy and configuration change timeline." },
  { category: "security", difficulty: 3, question: "How do you give an application on EC2 access to S3 without storing keys?",
    recommendedAnswer: "Create an IAM role with a least-privilege policy for the specific bucket and actions, attach it to the instance through an instance profile, and let the SDK fetch temporary credentials from the instance metadata service. Require IMDSv2. Never put access keys in code, user data or environment files. Add a bucket policy that limits access to that role or VPC endpoint if needed." },
  { category: "incident_management", difficulty: 2, question: "Walk me through how you handle a P1 incident from alert to closure.",
    recommendedAnswer: "Acknowledge the alert and confirm the impact (who, how many, since when). Open an incident channel, name an incident lead and post updates on a fixed rhythm. Mitigate first: roll back, fail over or scale; root cause can wait. Keep a timeline as you go. Once stable, confirm with monitoring and the affected customers, then close. Within a few days run a blameless review with the timeline, root cause, what helped, and action items with owners and dates." },
  { category: "devops", difficulty: 2, question: "What makes a CI/CD pipeline safe to deploy to production several times a day?",
    recommendedAnswer: "Every change goes through the same automated path: build once, run tests and security scans, deploy to staging, then production. Production deploys are small, gradual (canary or blue/green) and watched by automated checks that roll back on errors. Infrastructure is code, credentials come from short-lived roles (OIDC), and feature flags separate deploy from release." },
  { category: "networking", difficulty: 3, question: "Why might you see unexpected NAT Gateway costs, and how do you reduce them?",
    recommendedAnswer: "NAT gateways charge per GB processed, so heavy traffic to AWS services (S3, ECR image pulls, DynamoDB) or across AZs adds up. Use gateway endpoints for S3 and DynamoDB (free) and interface endpoints for ECR, CloudWatch and others where volume justifies them. Keep a NAT gateway per AZ so traffic doesn't cross AZs. Find the top talkers with VPC flow logs." },
  { category: "python", difficulty: 2, question: "How would you write a Python script with Boto3 that lists unattached EBS volumes across all regions?",
    recommendedAnswer: "Get the regions with ec2.describe_regions, then for each region create an EC2 client and use the describe_volumes paginator with Filters=[{'Name': 'status', 'Values': ['available']}]. Collect volume ID, size, type, creation date and tags, and write them to CSV. Handle throttling with the SDK's retry config, use a read-only role, and never delete in the same script without a dry-run flag." },
];

export const seedSocialDrafts = [
  { platform: "linkedin", postType: "text", pillar: "Incident lessons", caption: "Most alerts that wake you up at 3 a.m. are measuring the wrong thing. Three changes that made our alerts quieter and more useful…", status: "draft" },
  { platform: "linkedin", postType: "carousel", pillar: "FinOps", caption: "Five AWS costs that hide in plain sight: idle NAT Gateways, unattached EBS volumes, log retention set to never…", status: "idea" },
  { platform: "instagram", postType: "meme", pillar: "DevOps memes", memeCategory: "DNS", caption: "It's not DNS. There's no way it's DNS. It was DNS.", status: "draft" },
  { platform: "instagram", postType: "meme", pillar: "DevOps memes", memeCategory: "AWS bills", caption: "Me: deletes the test environment. The NAT Gateway: I am eternal.", status: "draft" },
  { platform: "instagram", postType: "meme", pillar: "DevOps memes", memeCategory: "On-call", caption: "The pager goes off exactly when the food arrives.", status: "idea" },
];

/** SAMPLE DATA — generic work records for local runs. No real customer, tenant or system names. */
export const seedWorkRecords = [
  { title: "Restored a failed identity sync after a credential expiry", category: "incident", priority: "high", daysAgo: 1, description: "Scheduled user sync to a connected app started failing with 401 errors.", rootCause: "An app credential had expired.", actionsTaken: "Confirmed the failure in Logs Insights by request ID, rotated the credential with the app owner, re-ran the sync.", resolution: "Sync completed and alarms cleared.", impact: "No missed provisioning after the fix.", technologies: ["CloudWatch Logs Insights", "IAM", "Python"], achievementValue: "Sync restored within 40 minutes" },
  { title: "Replaced unhealthy EC2 instances behind a load balancer", category: "infrastructure", priority: "medium", daysAgo: 3, description: "Target group showed two unhealthy targets after high CPU.", actionsTaken: "Detached the instances from the Auto Scaling group, let it launch replacements, checked target health.", resolution: "All targets healthy.", technologies: ["EC2", "Auto Scaling", "ALB"], achievementValue: "Zero downtime replacement" },
  { title: "Added a WAF rule to block scanner traffic", category: "proactive_ticket", priority: "medium", daysAgo: 6, description: "Spotted a rise in 404s from scanners probing for admin paths.", actionsTaken: "Added a rate-based rule and a managed rule group in count mode, then switched to block.", impact: "Fewer unwanted 404s and cleaner error metrics.", technologies: ["AWS WAF", "CloudWatch"], achievementValue: "Scanner 404s down sharply" },
  { title: "Automated the daily error summary email", category: "automation", priority: "medium", daysAgo: 12, description: "Wrote a Lambda that queries the previous day's errors and emails a summary.", technologies: ["Lambda", "Python", "SES"], achievementValue: "About an hour of manual checking saved each day" },
  { title: "Investigated DynamoDB throttling during a batch job", category: "investigation", priority: "high", daysAgo: 24, description: "PutItem calls were throttled during a nightly import.", rootCause: "Burst of concurrent writes on one partition key.", actionsTaken: "Added jittered retries and spread the writes.", resolution: "No throttling on the next three runs.", technologies: ["DynamoDB", "CloudWatch"] },
];

/** SAMPLE DATA — illustrative AWS cost figures, not from any real account. */
export const sampleFinOps = {
  isSampleData: true,
  monthToDateUsd: 18420.55, previousMonthUsd: 26310.12, forecastUsd: 27950, budgetUsd: 25000,
  dailyUsd: [812, 845, 830, 902, 877, 861, 1240, 1302, 890, 870, 865, 880, 910, 905, 888, 879, 870, 860, 905, 902, 915],
  byService: [
    { service: "Amazon EC2", usd: 6810 }, { service: "Amazon RDS", usd: 3420 }, { service: "Amazon S3", usd: 1980 },
    { service: "NAT Gateway", usd: 1610 }, { service: "CloudWatch", usd: 1420 }, { service: "Lambda", usd: 640 }, { service: "Other", usd: 2540 },
  ],
  recommendations: [
    { kind: "nat_idle", resourceId: "nat-SAMPLE-01", region: "ap-south-1", currentMonthlyUsd: 410, optimizedMonthlyUsd: 0, risk: "medium", confidence: "high", recommendedAction: "Remove the NAT Gateway in the unused staging VPC after confirming no route-table dependencies." },
    { kind: "ebs_unattached", resourceId: "vol-SAMPLE-07", region: "ap-south-1", currentMonthlyUsd: 96, optimizedMonthlyUsd: 0, risk: "low", confidence: "high", recommendedAction: "Snapshot, then delete the volume unattached for 45 days." },
    { kind: "cw_log_retention", resourceId: "/aws/lambda/SAMPLE-ingest", region: "us-east-1", currentMonthlyUsd: 220, optimizedMonthlyUsd: 40, risk: "low", confidence: "high", recommendedAction: "Set retention to 30 days; archive to S3 if audit requires longer." },
    { kind: "ec2_underutilized", resourceId: "i-SAMPLE-3f", region: "ap-south-1", currentMonthlyUsd: 560, optimizedMonthlyUsd: 280, risk: "medium", confidence: "medium", recommendedAction: "Downsize m5.2xlarge → m5.xlarge; CPU p95 under 18% for 30 days." },
  ],
};
