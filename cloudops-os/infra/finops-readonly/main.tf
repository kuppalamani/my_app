# Read-only access to AWS Cost Explorer for the CloudOps OS FinOps screen on Vercel.
#
# Vercel signs a short-lived OIDC token for each function run; AWS exchanges it for temporary
# credentials of this role. No access keys exist anywhere. The role can only read cost data.
#
#   cd infra/finops-readonly
#   terraform init
#   terraform apply -var vercel_team_slug=<team> -var vercel_project=<project>
#   → copy the output role_arn into Vercel as AWS_ROLE_ARN

terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = { source = "hashicorp/aws", version = ">= 5.81" }
  }
}

provider "aws" {
  region = var.region
}

variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "vercel_team_slug" {
  description = "The path in your Vercel team URL, e.g. 'manikanta-projects' from vercel.com/manikanta-projects"
  type        = string
}

variable "vercel_project" {
  description = "The Vercel project name, e.g. 'cloudops-os'"
  type        = string
}

variable "create_oidc_provider" {
  description = "Set false if this AWS account already has the oidc.vercel.com/<team> provider"
  type        = bool
  default     = true
}

locals {
  issuer_host = "oidc.vercel.com/${var.vercel_team_slug}"
  audience    = "https://vercel.com/${var.vercel_team_slug}"
}

data "aws_caller_identity" "me" {}

resource "aws_iam_openid_connect_provider" "vercel" {
  count          = var.create_oidc_provider ? 1 : 0
  url            = "https://${local.issuer_host}"
  client_id_list = [local.audience]
}

locals {
  provider_arn = var.create_oidc_provider ? aws_iam_openid_connect_provider.vercel[0].arn : "arn:aws:iam::${data.aws_caller_identity.me.account_id}:oidc-provider/${local.issuer_host}"
}

resource "aws_iam_role" "finops_readonly" {
  name                 = "cloudops-os-finops-readonly"
  description          = "CloudOps OS on Vercel: read AWS costs (Cost Explorer) only"
  max_session_duration = 3600
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = local.provider_arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "${local.issuer_host}:aud" = local.audience
          # Only this project's production deployment can use the role.
          "${local.issuer_host}:sub" = "owner:${var.vercel_team_slug}:project:${var.vercel_project}:environment:production"
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "cost_read" {
  name = "cost-explorer-read"
  role = aws_iam_role.finops_readonly.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid      = "ReadCostsOnly"
      Effect   = "Allow"
      Action   = ["ce:GetCostAndUsage", "ce:GetCostForecast"]
      Resource = "*"
    }]
  })
}

output "role_arn" {
  description = "Add this to Vercel → Settings → Environment Variables as AWS_ROLE_ARN"
  value       = aws_iam_role.finops_readonly.arn
}
