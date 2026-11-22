variable "subscription_id" {
  type        = string
  description = "Azure subscription ID."
}

variable "github_repository" {
  type        = string
  description = "GitHub repository in owner/name form, e.g. nalan/rideshare."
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
