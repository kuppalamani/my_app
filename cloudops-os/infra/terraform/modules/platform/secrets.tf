# Turnstile secret: the value is set out-of-band (see docs/DEPLOYMENT.md), never in Terraform state.
resource "aws_secretsmanager_secret" "turnstile" {
  name                    = "${local.name}/turnstile-secret"
  kms_key_id              = aws_kms_key.app.arn
  recovery_window_in_days = local.is_prod ? 30 : 0
}

# Social and WhatsApp provider credentials (phases 4–5) follow the same pattern:
# one secret per provider, read by the worker Lambda at cold start.
resource "aws_secretsmanager_secret" "providers" {
  for_each                = toset(["whatsapp", "linkedin", "meta", "youtube"])
  name                    = "${local.name}/providers/${each.key}"
  kms_key_id              = aws_kms_key.app.arn
  recovery_window_in_days = local.is_prod ? 30 : 0
}

# Shared secret CloudFront adds to requests so the contact endpoint rejects direct execute-api calls.
resource "random_password" "origin_verify" {
  length  = 48
  special = false
}
