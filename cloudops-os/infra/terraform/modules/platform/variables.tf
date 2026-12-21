variable "project" {
  type    = string
  default = "cloudops-os"
}

variable "environment" {
  type = string
  validation {
    condition     = contains(["development", "staging", "production"], var.environment)
    error_message = "environment must be development, staging or production."
  }
}

variable "site_origin" {
  description = "Public web origin, e.g. https://manikanta.dev. Used for OAuth callbacks and CORS."
  type        = string
}

variable "owner_email" {
  description = "Email for the single owner account and for operational alerts."
  type        = string
}

variable "lambda_artifacts_dir" {
  description = "Path to services/api/dist (built by CI before plan)."
  type        = string
}

variable "app_version" {
  description = "Git SHA or release tag, surfaced by /health."
  type        = string
  default     = "dev"
}

variable "monthly_budget_usd" {
  description = "AWS Budget for this environment's own infrastructure."
  type        = number
  default     = 25
}

variable "log_retention_days" {
  type    = number
  default = 30
}

variable "public_lambda_concurrency" {
  description = "Reserved concurrency cap for the unauthenticated Lambda (limits abuse blast radius)."
  type        = number
  default     = 10
}

variable "enable_amplify" {
  description = "Create the Amplify Hosting app for the Next.js frontend."
  type        = bool
  default     = true
}

variable "github_repository_url" {
  type    = string
  default = ""
}

variable "github_token_secret_name" {
  description = "Secrets Manager secret holding a fine-grained GitHub token Amplify uses to read the repo."
  type        = string
  default     = ""
}

variable "amplify_branch" {
  type    = string
  default = "main"
}

variable "custom_domain" {
  description = "Optional apex domain hosted in Route 53 (e.g. manikanta.dev). Empty uses the Amplify default domain."
  type        = string
  default     = ""
}

variable "turnstile_site_key" {
  description = "Cloudflare Turnstile site key (public by design)."
  type        = string
  default     = ""
}

variable "enable_waf" {
  description = "Attach AWS WAF to the public API edge (~US$8/month fixed). Keep on in production."
  type        = bool
  default     = true
}

variable "notifications_enabled" {
  description = "Run the WhatsApp notifier schedule. Without WhatsApp credentials it only logs what it would send."
  type        = bool
  default     = true
}
