variable "subscription_id" {
  type        = string
  description = "Azure subscription ID."
}

variable "github_repository" {
  type        = string
  description = "GitHub repository in owner/name form, e.g. nalan/rideshare."
}

variable "github_oidc_subject_prefix" {
  type        = string
  default     = ""
  description = <<-EOT
    Prefix of the `sub` claim in GitHub's OIDC tokens. Newer repositories use
    immutable subjects (repo:owner@<owner-id>/name@<repo-id>), so the plain
    repo:owner/name form no longer matches. Get the value with:
      gh api repos/OWNER/REPO/actions/oidc/customization/sub --jq .sub_claim_prefix
    Empty means repo:<github_repository>.
  EOT
}

variable "alert_email" {
  type        = string
  description = "Where budget alerts are sent."
}

variable "prefix" {
  type    = string
  default = "rideshare"
}

variable "location" {
  type    = string
  default = "swedencentral" # West Europe rejects new subscriptions
}

variable "create_budget" {
  type        = bool
  default     = true
  description = "Some sponsorship offers do not support Cost Management budgets. Set to false and create the alert in the portal if apply fails."
}

variable "budget_amount" {
  type    = number
  default = 5
}
