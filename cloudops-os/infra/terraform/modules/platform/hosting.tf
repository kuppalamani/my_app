# Next.js SSR on Amplify Hosting (WEB_COMPUTE). Auto-build is off: CI triggers a job only after
# tests, the dev deploy and (for production) manual approval have passed.

data "aws_secretsmanager_secret_version" "github" {
  count     = var.enable_amplify && var.github_token_secret_name != "" ? 1 : 0
  secret_id = var.github_token_secret_name
}

resource "aws_iam_role" "amplify_compute" {
  count = var.enable_amplify ? 1 : 0
  name  = "${local.name}-amplify-compute"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "sts:AssumeRole", Principal = { Service = "amplify.amazonaws.com" } }]
  })
}

resource "aws_amplify_app" "web" {
  count                       = var.enable_amplify ? 1 : 0
  name                        = local.name
  repository                  = var.github_repository_url
  access_token                = try(data.aws_secretsmanager_secret_version.github[0].secret_string, null)
  platform                    = "WEB_COMPUTE"
  compute_role_arn            = aws_iam_role.amplify_compute[0].arn
  enable_auto_branch_creation = false

  build_spec = <<-YAML
    version: 1
    applications:
      - appRoot: apps/web
        frontend:
          phases:
            preBuild:
              commands:
                - cd ../.. && npm ci && npm run build -w packages/core && cd apps/web
            build:
              commands:
                - npm run build
          artifacts:
            baseDirectory: .next
            files: ["**/*"]
          cache:
            paths: ["../../node_modules/**/*", ".next/cache/**/*"]
  YAML

  environment_variables = {
    AMPLIFY_MONOREPO_APP_ROOT      = "apps/web"
    API_BASE_URL                   = aws_apigatewayv2_api.http.api_endpoint
    NEXT_PUBLIC_API_ORIGIN         = "https://${aws_cloudfront_distribution.public_api.domain_name}"
    APP_ORIGIN                     = var.site_origin
    COGNITO_REGION                 = local.region
    COGNITO_USER_POOL_ID           = aws_cognito_user_pool.main.id
    COGNITO_CLIENT_ID              = aws_cognito_user_pool_client.web.id
    COGNITO_DOMAIN                 = "https://${aws_cognito_user_pool_domain.main.domain}.auth.${local.region}.amazoncognito.com"
    NEXT_PUBLIC_TURNSTILE_SITE_KEY = var.turnstile_site_key
    DEV_AUTH_BYPASS                = "false"
  }
}

resource "aws_amplify_branch" "main" {
  count             = var.enable_amplify ? 1 : 0
  app_id            = aws_amplify_app.web[0].id
  branch_name       = var.amplify_branch
  stage             = local.is_prod ? "PRODUCTION" : "DEVELOPMENT"
  enable_auto_build = false
  framework         = "Next.js - SSR"
}

resource "aws_amplify_domain_association" "web" {
  count                 = var.enable_amplify && var.custom_domain != "" ? 1 : 0
  app_id                = aws_amplify_app.web[0].id
  domain_name           = var.custom_domain
  wait_for_verification = false
  sub_domain {
    branch_name = aws_amplify_branch.main[0].branch_name
    prefix      = local.is_prod ? "" : var.environment
  }
}
