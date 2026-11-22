variable "subscription_id" {
  type = string
}

variable "tfstate_resource_group" {
  type = string
}

variable "tfstate_storage_account" {
  type = string
}

variable "api_image" {
  type        = string
  description = "Container image of the API, e.g. ghcr.io/owner/rideshare-api:<git-sha>. Set by CI."
}

variable "gcp_project_id" {
  type = string
}

variable "gcp_project_number" {
  type = string
}

variable "prefix" {
  type    = string
  default = "rideshare"
}

variable "environment" {
  type    = string
  default = "prod"
}

variable "owner" {
  type    = string
  default = "student"
}

variable "location" {
  type    = string
  default = "westeurope"
}

variable "static_web_app_location" {
  type        = string
  default     = "westeurope"
  description = "Static Web Apps is only offered in a few regions."
}

variable "sql_location" {
  type        = string
  default     = "westeurope"
  description = "Change if the free offer or your student subscription is not allowed in this region."
}

variable "developer_ip" {
  type        = string
  default     = ""
  description = "Optional: your public IP, to query the database from your machine."
}
