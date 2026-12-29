variable "aws_region" {
  description = "AWS region for development Cognito resources."
  type        = string
  default     = "us-east-1"
}

variable "app_origin" {
  description = "Phone-reachable HTTPS origin for Grover, or localhost for desktop development."
  type        = string
  default     = "http://localhost:5173"

  validation {
    condition     = can(regex("^(https://[A-Za-z0-9.-]+(:[0-9]+)?|http://localhost(:[0-9]+)?)$", var.app_origin))
    error_message = "Supply an HTTPS origin or HTTP localhost, without a path or trailing slash."
  }
}

variable "dev_account_id" {
  description = "Optional AWS account allowlist for this development deployment."
  type        = string
  default     = null
}
