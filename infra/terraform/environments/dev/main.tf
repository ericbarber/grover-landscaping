terraform {
  required_version = ">= 1.8.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.49"
    }
  }
}

provider "aws" {
  region              = var.aws_region
  allowed_account_ids = var.dev_account_id == null ? null : [var.dev_account_id]
}

module "cognito" {
  source = "../../modules/cognito"

  application_name    = "yardfolio"
  environment         = "dev"
  callback_urls       = ["${var.app_origin}/auth/callback"]
  logout_urls         = ["${var.app_origin}/"]
  mfa_configuration   = "OPTIONAL"
  deletion_protection = false
}
