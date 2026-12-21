# One-time, per AWS account: Terraform state bucket and the GitHub Actions OIDC deploy role.
# Run locally with admin credentials:  terraform init && terraform apply -var github_repo=<owner>/<repo>
terraform {
  required_version = ">= 1.10.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { Project = "cloudops-os", ManagedBy = "terraform", Environment = "shared" }
  }
}

variable "region" {
  type    = string
  default = "ap-south-1"
}
variable "github_repo" {
  description = "owner/repo allowed to assume the deploy role"
  type        = string
}

data "aws_caller_identity" "me" {}

resource "aws_s3_bucket" "state" {
  bucket = "cloudops-os-tfstate-${data.aws_caller_identity.me.account_id}"
}

resource "aws_s3_bucket_versioning" "state" {
  bucket = aws_s3_bucket.state.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "state" {
  bucket = aws_s3_bucket.state.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "aws:kms"
    }
    bucket_key_enabled = true
  }
}

resource "aws_s3_bucket_public_access_block" "state" {
  bucket                  = aws_s3_bucket.state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "state" {
  bucket = aws_s3_bucket.state.id
  rule {
    id     = "expire-old-state-versions"
    status = "Enabled"
    filter {}
    noncurrent_version_expiration {
      noncurrent_days = 90
    }
  }
}

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

# Separate roles per GitHub environment so production can only be assumed from the protected environment.
resource "aws_iam_role" "deploy" {
  for_each = toset(["development", "staging", "production"])
  name     = "cloudops-os-deploy-${each.key}"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = "repo:${var.github_repo}:environment:${each.key}"
        }
      }
    }]
  })
  max_session_duration = 3600
}

# Broad because Terraform manages IAM, KMS and networking-adjacent resources. Narrow further once stable.
resource "aws_iam_role_policy_attachment" "deploy" {
  for_each   = aws_iam_role.deploy
  role       = each.value.name
  policy_arn = "arn:aws:iam::aws:policy/AdministratorAccess"
}

# Read-only role for PR plans (no environment protection needed).
resource "aws_iam_role" "plan" {
  name = "cloudops-os-plan"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = { "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com" }
        StringLike   = { "token.actions.githubusercontent.com:sub" = "repo:${var.github_repo}:pull_request" }
      }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "plan_ro" {
  role       = aws_iam_role.plan.name
  policy_arn = "arn:aws:iam::aws:policy/ReadOnlyAccess"
}

resource "aws_iam_role_policy" "plan_state" {
  name = "state-lock"
  role = aws_iam_role.plan.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:ListBucket"]
      Resource = [aws_s3_bucket.state.arn, "${aws_s3_bucket.state.arn}/*"]
      },
      {
        # Plans read the Amplify GitHub token data source and decrypt KMS-encrypted resources.
        Effect    = "Allow"
        Action    = ["secretsmanager:GetSecretValue", "kms:Decrypt"]
        Resource  = "*"
        Condition = { StringEquals = { "aws:ResourceTag/Project" = "cloudops-os" } }
    }]
  })
}

output "state_bucket" {
  value = aws_s3_bucket.state.bucket
}
output "deploy_role_arns" {
  value = { for k, r in aws_iam_role.deploy : k => r.arn }
}
output "plan_role_arn" {
  value = aws_iam_role.plan.arn
}
