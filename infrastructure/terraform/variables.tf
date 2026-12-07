variable "subscription_id" {
  description = "Azure subscription ID for SmartQueue staging."
  type        = string
}

variable "location" {
  description = "Azure region for the staging resources."
  type        = string
  default     = "westeurope"
}

variable "name_suffix" {
  description = "Unique lowercase suffix for the registry and staging resources."
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9]{4,10}$", var.name_suffix))
    error_message = "Use 4 to 10 lowercase letters or digits."
  }
}
