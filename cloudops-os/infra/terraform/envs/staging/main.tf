terraform {
  required_version = ">= 1.10.0"
  backend "s3" {
    # bucket/region come from backend.hcl (see bootstrap outputs)
    key          = "cloudops-os/staging/terraform.tfstate"
    encrypt      = true
    use_lockfile = true # native S3 state locking (Terraform >= 1.10)
  }
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 6.0" }
    archive = { source = "hashicorp/archive", version = "~> 2.7" }
    random  = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

locals {
  tags = {
    Project     = "cloudops-os"
    Environment = "staging"
    Owner       = "manikanta"
    ManagedBy   = "terraform"
    CostCenter  = "personal"
  }
}

provider "aws" {
  region = var.region
  default_tags { tags = local.tags }
}

provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1" # CloudFront-scoped WAF must live here
  default_tags { tags = local.tags }
}

module "platform" {
  source    = "../../modules/platform"
  providers = { aws = aws, aws.us_east_1 = aws.us_east_1 }

  environment              = "staging"
  site_origin              = var.site_origin
  owner_email              = var.owner_email
  lambda_artifacts_dir     = "${path.root}/../../../../services/api/dist"
  app_version              = var.app_version
  monthly_budget_usd       = 15
  log_retention_days       = 14
  github_repository_url    = var.github_repository_url
  github_token_secret_name = var.github_token_secret_name
  amplify_branch           = "staging"
  custom_domain            = var.custom_domain
  turnstile_site_key       = var.turnstile_site_key
  enable_waf               = false
}

variable "region" {
  type    = string
  default = "ap-south-1"
}
variable "site_origin" {
  type    = string
  default = "https://staging.REPLACE.amplifyapp.com"
}
variable "owner_email" { type = string }
variable "app_version" {
  type    = string
  default = "dev"
}
variable "github_repository_url" {
  type    = string
  default = ""
}
variable "github_token_secret_name" {
  type    = string
  default = ""
}
variable "custom_domain" {
  type    = string
  default = ""
}
variable "turnstile_site_key" {
  type    = string
  default = ""
}

output "platform" {
  value = module.platform
}
