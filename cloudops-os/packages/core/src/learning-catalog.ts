/**
 * The owner's learning map: categories and topics, plus honest playback tracking.
 * Completion is counted only from seconds actually played in the embedded player
 * (seeking ahead never fills the gap), and only when the unique watched share
 * reaches the completion threshold (90% by default).
 */

export const LEARNING_CATALOG: Array<{ name: string; topics: string[] }> = [
  { name: "AWS Cloud", topics: ["Cloud Fundamentals", "IAM", "EC2", "VPC", "S3", "Elastic Load Balancing", "Auto Scaling", "Lambda", "API Gateway", "CloudWatch", "CloudTrail", "RDS and Aurora", "DynamoDB", "Route 53", "CloudFront", "ECS", "EKS", "Elastic Beanstalk", "OpenSearch", "ElastiCache", "SNS and SQS", "EventBridge", "Systems Manager", "AWS Backup", "AWS Security", "AWS Cost Optimization", "AWS Well-Architected Framework"] },
  { name: "DevOps", topics: ["Linux", "Networking", "Git and GitHub", "Python", "Shell Scripting", "Terraform", "CloudFormation", "Ansible", "Docker", "Kubernetes", "Jenkins", "GitHub Actions", "CI/CD", "GitOps"] },
  { name: "Site Reliability Engineering", topics: ["Incident Management", "Root Cause Analysis", "Observability", "Monitoring and Alerting", "Prometheus", "Grafana", "Distributed Systems", "SLI, SLO and SLA", "Error Budgets", "Capacity Planning", "Disaster Recovery", "Production Troubleshooting"] },
  { name: "Platform Engineering", topics: ["Internal Developer Platforms", "Infrastructure Automation", "Developer Self-Service", "Kubernetes Platforms", "Infrastructure Security", "Platform Observability"] },
  { name: "Agentic AI", topics: ["AI Fundamentals", "Large Language Models", "Prompt Engineering", "RAG", "Vector Databases", "AI Agents", "Multi-Agent Systems", "Model Context Protocol", "AI Automation", "Claude Code", "AI for Cloud Operations"] },
  { name: "Certifications", topics: ["AWS Certified Cloud Practitioner", "AWS Certified Solutions Architect – Associate", "AWS Certified Developer – Associate", "AWS Certified CloudOps Engineer – Associate", "HashiCorp Terraform Associate", "Kubernetes Certifications"] },
];

export const DEFAULT_COMPLETION_THRESHOLD = 0.9;

export type Range = [number, number];

/** Merges overlapping or touching ranges (seconds) and drops empty ones. */
export function mergeRanges(ranges: Range[]): Range[] {
  const sorted = ranges.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a).map(([a, b]) => [Math.max(0, a), b] as Range).sort((x, y) => x[0] - y[0]);
  const out: Range[] = [];
  for (const r of sorted) {
    const last = out.at(-1);
    if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

/** Seconds of the video actually seen, counting every second once, capped at the duration. */
export function uniqueSeconds(ranges: Range[], duration?: number): number {
  return mergeRanges(ranges).reduce((s, [a, b]) => s + (Math.min(b, duration ?? b) - Math.min(a, duration ?? a)), 0);
}

export function watchShare(ranges: Range[], duration: number): number {
  return duration > 0 ? Math.min(1, uniqueSeconds(ranges, duration) / duration) : 0;
}

export function isWatchedEnough(ranges: Range[], duration: number, threshold = DEFAULT_COMPLETION_THRESHOLD): boolean {
  return duration > 0 && watchShare(ranges, duration) >= Math.min(1, Math.max(0.5, threshold));
}

/** Learning time per day from activity records, and the helpers the analytics need. */
export function minutesBetween(acts: Array<{ date: string; minutes: number }>, from: string, to: string) {
  return acts.filter((a) => a.date >= from && a.date <= to).reduce((s, a) => s + a.minutes, 0);
}

/** Days needed to finish the remaining minutes at the recent daily average (last 14 days). */
export function estimateDaysLeft(remainingMinutes: number, acts: Array<{ date: string; minutes: number }>, today: string): number | null {
  if (remainingMinutes <= 0) return 0;
  const from = new Date(`${today}T00:00:00Z`); from.setUTCDate(from.getUTCDate() - 13);
  const recent = minutesBetween(acts, from.toISOString().slice(0, 10), today) / 14;
  return recent > 0 ? Math.ceil(remainingMinutes / recent) : null;
}
