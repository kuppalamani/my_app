import available from "./aws-icons.generated.json";

/**
 * AWS services shown on Learn with Mani. Official AWS Architecture Icons are used only when
 * their SVGs have been copied in by `npm run icons:aws -- <unzipped asset package>` (see
 * scripts/import-aws-icons.mjs); until then a plain neutral tile with the short name is shown.
 * The icons are never redrawn or changed here.
 */
export type AwsService = { key: string; name: string; short: string; group: string; what: string; match: string[]; file: string };

export const AWS_SERVICES: AwsService[] = [
  { key: "ec2", name: "Amazon EC2", short: "EC2", group: "Compute", what: "Virtual servers you size, patch and scale yourself.", match: ["ec2"], file: "Amazon-EC2" },
  { key: "lambda", name: "AWS Lambda", short: "λ", group: "Compute", what: "Run code on events without managing servers.", match: ["lambda"], file: "AWS-Lambda" },
  { key: "s3", name: "Amazon S3", short: "S3", group: "Storage", what: "Object storage for files, backups, logs and static sites.", match: ["s3"], file: "Amazon-Simple-Storage-Service" },
  { key: "rds", name: "Amazon RDS", short: "RDS", group: "Database", what: "Managed relational databases with backups and failover.", match: ["rds", "aurora"], file: "Amazon-RDS" },
  { key: "dynamodb", name: "Amazon DynamoDB", short: "DDB", group: "Database", what: "Serverless key-value database with single-digit ms reads.", match: ["dynamodb"], file: "Amazon-DynamoDB" },
  { key: "vpc", name: "Amazon VPC", short: "VPC", group: "Networking", what: "Your private network: subnets, routes and gateways.", match: ["vpc", "networking"], file: "Amazon-Virtual-Private-Cloud" },
  { key: "iam", name: "AWS IAM", short: "IAM", group: "Security", what: "Who can do what: users, roles and least-privilege policies.", match: ["iam"], file: "AWS-Identity-and-Access-Management" },
  { key: "cloudfront", name: "Amazon CloudFront", short: "CF", group: "Networking", what: "Content delivery close to your users, with caching and TLS.", match: ["cloudfront"], file: "Amazon-CloudFront" },
  { key: "route53", name: "Amazon Route 53", short: "R53", group: "Networking", what: "DNS, health checks and traffic routing.", match: ["route 53", "route53"], file: "Amazon-Route-53" },
  { key: "elb", name: "Elastic Load Balancing", short: "ELB", group: "Networking", what: "Spread traffic across healthy targets in many zones.", match: ["elb", "load balanc", "alb"], file: "Elastic-Load-Balancing" },
  { key: "cloudwatch", name: "Amazon CloudWatch", short: "CW", group: "Operations", what: "Metrics, logs and alarms: how you see production.", match: ["cloudwatch", "monitoring"], file: "Amazon-CloudWatch" },
  { key: "eks", name: "Amazon EKS", short: "EKS", group: "Containers", what: "Managed Kubernetes control plane on AWS.", match: ["eks", "kubernetes"], file: "Amazon-Elastic-Kubernetes-Service" },
  { key: "ecs", name: "Amazon ECS", short: "ECS", group: "Containers", what: "Run containers with Fargate or your own instances.", match: ["ecs", "fargate"], file: "Amazon-Elastic-Container-Service" },
  { key: "sqs", name: "Amazon SQS", short: "SQS", group: "Integration", what: "Queues that decouple producers from consumers.", match: ["sqs"], file: "Amazon-Simple-Queue-Service" },
  { key: "cloudformation", name: "AWS CloudFormation", short: "CFN", group: "Operations", what: "Infrastructure as code, native to AWS.", match: ["cloudformation"], file: "AWS-CloudFormation" },
  { key: "bedrock", name: "Amazon Bedrock", short: "BR", group: "AI", what: "Foundation models and agents through one API.", match: ["bedrock", "agentic"], file: "Amazon-Bedrock" },
];

const ICONS = available as Record<string, string>;
export const iconFor = (key: string): string | null => ICONS[key] ?? null;
export const serviceByKey = new Map(AWS_SERVICES.map((s) => [s.key, s]));
export const matchesService = (s: AwsService, text: string) => { const t = text.toLowerCase(); return s.match.some((m) => t.includes(m)); };
