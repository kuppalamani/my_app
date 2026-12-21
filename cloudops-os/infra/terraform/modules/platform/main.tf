locals {
  name    = "${var.project}-${var.environment}"
  is_prod = var.environment == "production"
  # Handlers behind API Gateway, plus the scheduled notifier (no HTTP route).
  api_handlers = ["owner", "public", "health"]
  handlers     = concat(local.api_handlers, ["notifier"])
  account_id   = data.aws_caller_identity.current.account_id
  region       = data.aws_region.current.region
}

data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

# One customer-managed key for table, logs, secrets and Lambda environment encryption.
resource "aws_kms_key" "app" {
  description             = "${local.name} application data"
  enable_key_rotation     = true
  deletion_window_in_days = local.is_prod ? 30 : 7
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "AccountAdmin"
        Effect    = "Allow"
        Principal = { AWS = "arn:aws:iam::${local.account_id}:root" }
        Action    = "kms:*"
        Resource  = "*"
      },
      {
        Sid       = "CloudWatchLogs"
        Effect    = "Allow"
        Principal = { Service = "logs.${local.region}.amazonaws.com" }
        Action    = ["kms:Encrypt*", "kms:Decrypt*", "kms:ReEncrypt*", "kms:GenerateDataKey*", "kms:Describe*"]
        Resource  = "*"
        Condition = { ArnLike = { "kms:EncryptionContext:aws:logs:arn" = "arn:aws:logs:${local.region}:${local.account_id}:*" } }
      },
    ]
  })
}

resource "aws_kms_alias" "app" {
  name          = "alias/${local.name}"
  target_key_id = aws_kms_key.app.key_id
}
