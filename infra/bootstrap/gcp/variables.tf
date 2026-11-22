variable "project_id" {
  type        = string
  description = "Existing Google Cloud project ID (created in the console and linked to billing)."
}

variable "github_repository" {
  type        = string
  description = "GitHub repository in owner/name form."
}

variable "region" {
  type    = string
  default = "us-central1" # Cloud Storage always-free tier applies in us-central1/us-east1/us-west1
}

variable "prefix" {
  type    = string
  default = "rideshare"
}

variable "billing_account_id" {
  type        = string
  default     = ""
  description = "Billing account ID (XXXXXX-XXXXXX-XXXXXX). Leave empty to create the budget in the console instead."
}

variable "budget_amount" {
  type    = number
  default = 5
}

variable "budget_currency" {
  type    = string
  default = "USD"
}

variable "azure_tenant_id" {
  type        = string
  description = "Entra tenant ID (infra/identity output tenant_id)."
}

variable "azure_federation_audience" {
  type        = string
  description = "infra/identity output gcp_federation_audience, e.g. api://<client-id>."
}
