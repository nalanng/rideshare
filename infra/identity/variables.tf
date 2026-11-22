variable "prefix" {
  type    = string
  default = "rideshare"
}

variable "tfstate_resource_group" {
  type        = string
  description = "From bootstrap/azure output TFSTATE_RESOURCE_GROUP."
}

variable "tfstate_storage_account" {
  type        = string
  description = "From bootstrap/azure output TFSTATE_STORAGE."
}
