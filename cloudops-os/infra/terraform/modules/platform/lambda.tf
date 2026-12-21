data "archive_file" "handler" {
  for_each    = toset(local.handlers)
  type        = "zip"
  source_dir  = "${var.lambda_artifacts_dir}/${each.key}"
  output_path = "${path.module}/.build/${each.key}.zip"
}

resource "aws_cloudwatch_log_group" "lambda" {
  for_each          = toset(local.handlers)
  name              = "/aws/lambda/${local.name}-${each.key}"
  retention_in_days = var.log_retention_days
  kms_key_id        = aws_kms_key.app.arn
}

data "aws_iam_policy_document" "lambda_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "lambda" {
  for_each           = toset(local.handlers)
  name               = "${local.name}-${each.key}"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}

resource "aws_iam_role_policy_attachment" "basic" {
  for_each   = toset(local.handlers)
  role       = aws_iam_role.lambda[each.key].name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy_attachment" "xray" {
  for_each   = toset(local.handlers)
  role       = aws_iam_role.lambda[each.key].name
  policy_arn = "arn:aws:iam::aws:policy/AWSXRayDaemonWriteAccess"
}

# Owner API: full item access on the table, plus the YouTube Data API key for playlist import.
data "aws_iam_policy_document" "owner" {
  statement {
    actions   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:Query", "dynamodb:ConditionCheckItem"]
    resources = [aws_dynamodb_table.main.arn, "${aws_dynamodb_table.main.arn}/index/*"]
  }
  statement {
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_secretsmanager_secret.providers["youtube"].arn, aws_secretsmanager_secret.providers["whatsapp"].arn]
  }
  statement {
    actions   = ["kms:Decrypt", "kms:GenerateDataKey"]
    resources = [aws_kms_key.app.arn]
  }
}

# Public API: physically unable to read owner data. Read only the PUBLIC partition,
# write-only into CONTACT, and update RATE#* counters.
data "aws_iam_policy_document" "public" {
  statement {
    sid       = "ReadPublicPartition"
    actions   = ["dynamodb:Query", "dynamodb:GetItem"]
    resources = [aws_dynamodb_table.main.arn]
    condition {
      test     = "ForAllValues:StringEquals"
      variable = "dynamodb:LeadingKeys"
      values   = ["PUBLIC"]
    }
  }
  statement {
    sid       = "WriteContactInbox"
    actions   = ["dynamodb:PutItem"]
    resources = [aws_dynamodb_table.main.arn]
    condition {
      test     = "ForAllValues:StringEquals"
      variable = "dynamodb:LeadingKeys"
      values   = ["CONTACT"]
    }
  }
  statement {
    sid       = "RateLimitCounters"
    actions   = ["dynamodb:UpdateItem"]
    resources = [aws_dynamodb_table.main.arn]
    condition {
      test     = "ForAllValues:StringLike"
      variable = "dynamodb:LeadingKeys"
      values   = ["RATE#*"]
    }
  }
  statement {
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_secretsmanager_secret.turnstile.arn]
  }
  statement {
    actions   = ["kms:Decrypt", "kms:GenerateDataKey"]
    resources = [aws_kms_key.app.arn]
  }
}

# Notifier: only the owner's own partition (items and the owner's GSI1 entries), plus the WhatsApp secret.
data "aws_iam_policy_document" "notifier" {
  statement {
    sid       = "OwnerPartitionOnly"
    actions   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:Query", "dynamodb:ConditionCheckItem"]
    resources = [aws_dynamodb_table.main.arn, "${aws_dynamodb_table.main.arn}/index/GSI1"]
    condition {
      test     = "ForAllValues:StringLike"
      variable = "dynamodb:LeadingKeys"
      values   = ["OWNER#${aws_cognito_user.owner.sub}", "OWNER#${aws_cognito_user.owner.sub}#*"]
    }
  }
  statement {
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_secretsmanager_secret.providers["whatsapp"].arn]
  }
  statement {
    actions   = ["kms:Decrypt", "kms:GenerateDataKey"]
    resources = [aws_kms_key.app.arn]
  }
}

data "aws_iam_policy_document" "health" {
  statement {
    actions   = ["dynamodb:DescribeTable"]
    resources = [aws_dynamodb_table.main.arn]
  }
}

resource "aws_iam_role_policy" "app" {
  for_each = {
    owner    = data.aws_iam_policy_document.owner.json
    public   = data.aws_iam_policy_document.public.json
    health   = data.aws_iam_policy_document.health.json
    notifier = data.aws_iam_policy_document.notifier.json
  }
  name   = "app"
  role   = aws_iam_role.lambda[each.key].id
  policy = each.value
}

resource "aws_lambda_function" "handler" {
  for_each         = toset(local.handlers)
  function_name    = "${local.name}-${each.key}"
  role             = aws_iam_role.lambda[each.key].arn
  runtime          = "nodejs22.x"
  architectures    = ["arm64"]
  handler          = "index.handler"
  filename         = data.archive_file.handler[each.key].output_path
  source_code_hash = data.archive_file.handler[each.key].output_base64sha256
  memory_size      = each.key == "owner" ? 512 : 256
  timeout          = each.key == "notifier" ? 60 : 10
  publish          = true # immutable versions; the "live" alias enables instant rollback
  kms_key_arn      = aws_kms_key.app.arn

  reserved_concurrent_executions = each.key == "public" ? var.public_lambda_concurrency : -1

  tracing_config {
    mode = "Active"
  }

  logging_config {
    log_format = "Text" # handlers already emit structured JSON lines
    log_group  = aws_cloudwatch_log_group.lambda[each.key].name
  }

  environment {
    variables = merge(
      {
        TABLE_NAME                          = aws_dynamodb_table.main.name
        APP_VERSION                         = var.app_version
        NODE_OPTIONS                        = "--enable-source-maps"
        AWS_NODEJS_CONNECTION_REUSE_ENABLED = "1"
      },
      each.key == "owner" ? {
        YOUTUBE_SECRET_ARN  = aws_secretsmanager_secret.providers["youtube"].arn
        WHATSAPP_SECRET_ARN = aws_secretsmanager_secret.providers["whatsapp"].arn
      } : {},
      each.key == "notifier" ? {
        WHATSAPP_SECRET_ARN = aws_secretsmanager_secret.providers["whatsapp"].arn
        OWNER_SUB           = aws_cognito_user.owner.sub
      } : {},
      each.key == "public" ? {
        TURNSTILE_SECRET_ARN = aws_secretsmanager_secret.turnstile.arn
        ORIGIN_VERIFY_SECRET = random_password.origin_verify.result
      } : {}
    )
  }

  depends_on = [aws_iam_role_policy_attachment.basic, aws_cloudwatch_log_group.lambda]
}

resource "aws_lambda_alias" "live" {
  for_each         = toset(local.handlers)
  name             = "live"
  function_name    = aws_lambda_function.handler[each.key].function_name
  function_version = aws_lambda_function.handler[each.key].version
}
