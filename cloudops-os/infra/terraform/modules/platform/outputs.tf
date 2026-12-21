output "api_endpoint" {
  description = "execute-api URL; set as API_BASE_URL for the Next.js server."
  value       = aws_apigatewayv2_api.http.api_endpoint
}

output "public_api_origin" {
  description = "CloudFront origin for browser calls; set as NEXT_PUBLIC_API_ORIGIN."
  value       = "https://${aws_cloudfront_distribution.public_api.domain_name}"
}

output "table_name" {
  value = aws_dynamodb_table.main.name
}

output "cognito" {
  value = {
    user_pool_id = aws_cognito_user_pool.main.id
    client_id    = aws_cognito_user_pool_client.web.id
    domain       = "https://${aws_cognito_user_pool_domain.main.domain}.auth.${local.region}.amazoncognito.com"
  }
}

output "owner_sub" {
  description = "Cognito sub of the owner; used by the seed script."
  value       = aws_cognito_user.owner.sub
}

output "amplify_app_id" {
  value = try(aws_amplify_app.web[0].id, null)
}

output "amplify_default_domain" {
  value = try("https://${aws_amplify_branch.main[0].branch_name}.${aws_amplify_app.web[0].default_domain}", null)
}

output "turnstile_secret_arn" {
  value = aws_secretsmanager_secret.turnstile.arn
}

output "lambda_function_names" {
  value = { for k, f in aws_lambda_function.handler : k => f.function_name }
}
