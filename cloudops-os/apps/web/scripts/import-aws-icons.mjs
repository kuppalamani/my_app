#!/usr/bin/env node
/**
 * Copies official AWS Architecture Icons into public/aws-icons for Learn with Mani.
 *
 * 1. Download the "Asset package" from https://aws.amazon.com/architecture/icons/ and unzip it.
 * 2. From apps/web run:  npm run icons:aws -- "/path/to/unzipped/Asset-Package"
 *
 * It finds each service's 64px service icon (Arch_<name>_64.svg), copies it unchanged,
 * and records which icons are present in src/lib/aws-icons.generated.json.
 */
import { copyFileSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const src = process.argv[2];
if (!src) { console.error('Give the unzipped AWS asset package folder: npm run icons:aws -- "/path/to/Asset-Package"'); process.exit(1); }

// Same keys and file names as src/lib/aws-icons.ts.
const WANT = {
  ec2: "Amazon-EC2", lambda: "AWS-Lambda", s3: "Amazon-Simple-Storage-Service", rds: "Amazon-RDS", dynamodb: "Amazon-DynamoDB",
  vpc: "Amazon-Virtual-Private-Cloud", iam: "AWS-Identity-and-Access-Management", cloudfront: "Amazon-CloudFront", route53: "Amazon-Route-53",
  elb: "Elastic-Load-Balancing", cloudwatch: "Amazon-CloudWatch", eks: "Amazon-Elastic-Kubernetes-Service", ecs: "Amazon-Elastic-Container-Service",
  sqs: "Amazon-Simple-Queue-Service", cloudformation: "AWS-CloudFormation", bedrock: "Amazon-Bedrock",
};

const files = [];
(function walk(dir) {
  for (const n of readdirSync(dir)) {
    if (n.startsWith(".") || n === "__MACOSX") continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p); else if (n.toLowerCase().endsWith(".svg")) files.push(p);
  }
})(resolve(src));

const out = join(root, "public", "aws-icons");
mkdirSync(out, { recursive: true });
const found = {}, missing = [];
for (const [key, name] of Object.entries(WANT)) {
  const want = `arch_${name}_64.svg`.toLowerCase();
  const hit = files.find((f) => basename(f).toLowerCase() === want)
    ?? files.find((f) => basename(f).toLowerCase().startsWith(`arch_${name.toLowerCase()}`) && /_64\.svg$/i.test(f));
  if (!hit) { missing.push(name); continue; }
  copyFileSync(hit, join(out, `${key}.svg`));
  found[key] = `/aws-icons/${key}.svg`;
}
writeFileSync(join(root, "src", "lib", "aws-icons.generated.json"), JSON.stringify(found, null, 2) + "\n");
console.log(`Copied ${Object.keys(found).length} icons to public/aws-icons.`);
if (missing.length) console.log(`Not found (a plain tile is shown instead): ${missing.join(", ")}`);
