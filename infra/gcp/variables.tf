variable "project_id" {
  type = string
}

variable "project_number" {
  type = string
}

variable "tfstate_resource_group" {
  type        = string
  description = "Azure state backend (this stack reads the azure stack's outputs)."
}

variable "tfstate_storage_account" {
  type = string
}

variable "region" {
  type    = string
  default = "us-central1"
}

variable "prefix" {
  type    = string
  default = "rideshare"
}

variable "environment" {
  type    = string
  default = "prod"
}

variable "ticket_time_zone" {
  type        = string
  default     = "Europe/Istanbul"
  description = "Time zone used to print departure times on tickets."
}
