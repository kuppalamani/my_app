resource "aws_sns_topic" "alerts" {
  name              = "${local.name}-alerts"
  kms_master_key_id = aws_kms_key.app.id
}

resource "aws_sns_topic_subscription" "owner" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.owner_email
}

resource "aws_sns_topic_policy" "alerts" {
  arn = aws_sns_topic.alerts.arn
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = ["cloudwatch.amazonaws.com", "budgets.amazonaws.com"] }
      Action    = "SNS:Publish"
      Resource  = aws_sns_topic.alerts.arn
    }]
  })
}

locals {
  lambda_alarms = merge([for h in local.handlers : {
    "${h}-errors"    = { fn = h, metric = "Errors", threshold = 3, stat = "Sum" }
    "${h}-throttles" = { fn = h, metric = "Throttles", threshold = 1, stat = "Sum" }
  }]...)
}

resource "aws_cloudwatch_metric_alarm" "lambda" {
  for_each            = local.lambda_alarms
  alarm_name          = "${local.name}-${each.key}"
  namespace           = "AWS/Lambda"
  metric_name         = each.value.metric
  dimensions          = { FunctionName = aws_lambda_function.handler[each.value.fn].function_name }
  statistic           = each.value.stat
  period              = 300
  evaluation_periods  = 1
  threshold           = each.value.threshold
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "api_5xx" {
  alarm_name          = "${local.name}-api-5xx"
  namespace           = "AWS/ApiGateway"
  metric_name         = "5xx"
  dimensions          = { ApiId = aws_apigatewayv2_api.http.id, Stage = "$default" }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 5
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "api_latency" {
  alarm_name          = "${local.name}-api-p95-latency"
  namespace           = "AWS/ApiGateway"
  metric_name         = "Latency"
  dimensions          = { ApiId = aws_apigatewayv2_api.http.id, Stage = "$default" }
  extended_statistic  = "p95"
  period              = 300
  evaluation_periods  = 3
  datapoints_to_alarm = 2
  threshold           = 1500
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "ddb_throttles" {
  alarm_name          = "${local.name}-dynamodb-throttles"
  namespace           = "AWS/DynamoDB"
  metric_name         = "ThrottledRequests"
  dimensions          = { TableName = aws_dynamodb_table.main.name }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}

# Log-based metric from the handlers' structured JSON (level=error).
resource "aws_cloudwatch_log_metric_filter" "app_errors" {
  for_each       = toset(local.handlers)
  name           = "${local.name}-${each.key}-app-errors"
  log_group_name = aws_cloudwatch_log_group.lambda[each.key].name
  pattern        = "{ $.level = \"error\" }"
  metric_transformation {
    name       = "AppErrors"
    namespace  = "CloudOpsOS/${var.environment}"
    value      = "1"
    dimensions = { Handler = "$.route" }
  }
}

resource "aws_cloudwatch_dashboard" "ops" {
  dashboard_name = local.name
  dashboard_body = jsonencode({
    widgets = [
      { type = "metric", x = 0, y = 0, width = 12, height = 6, properties = { title = "API requests and errors", region = local.region, stat = "Sum", period = 300,
      metrics = [["AWS/ApiGateway", "Count", "ApiId", aws_apigatewayv2_api.http.id], [".", "4xx", ".", "."], [".", "5xx", ".", "."]] } },
      { type = "metric", x = 12, y = 0, width = 12, height = 6, properties = { title = "API latency p50 / p95", region = local.region, period = 300,
      metrics = [["AWS/ApiGateway", "Latency", "ApiId", aws_apigatewayv2_api.http.id, { stat = "p50" }], ["...", { stat = "p95" }]] } },
      { type = "metric", x = 0, y = 6, width = 12, height = 6, properties = { title = "Lambda errors and throttles", region = local.region, stat = "Sum", period = 300,
      metrics = flatten([for h in local.handlers : [["AWS/Lambda", "Errors", "FunctionName", aws_lambda_function.handler[h].function_name], [".", "Throttles", ".", "."]]]) } },
      { type = "metric", x = 12, y = 6, width = 12, height = 6, properties = { title = "DynamoDB consumed capacity and throttles", region = local.region, stat = "Sum", period = 300,
      metrics = [["AWS/DynamoDB", "ConsumedReadCapacityUnits", "TableName", aws_dynamodb_table.main.name], [".", "ConsumedWriteCapacityUnits", ".", "."], [".", "ThrottledRequests", ".", "."]] } },
    ]
  })
}

resource "aws_budgets_budget" "app" {
  name         = "${local.name}-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_filter {
    name   = "TagKeyValue"
    values = [format("user:Project$%s", var.project)]
  }

  dynamic "notification" {
    for_each = [50, 80, 100]
    content {
      comparison_operator       = "GREATER_THAN"
      threshold                 = notification.value
      threshold_type            = "PERCENTAGE"
      notification_type         = notification.value == 100 ? "ACTUAL" : "FORECASTED"
      subscriber_sns_topic_arns = [aws_sns_topic.alerts.arn]
    }
  }
}
