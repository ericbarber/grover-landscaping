mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
  mock_data "aws_region" {
    defaults = { region = "us-east-1" }
  }
}

run "plan_phone_preview" {
  command = plan
  variables {
    app_origin     = "https://review.example.org"
    dev_account_id = "123456789012"
  }
}

run "reject_insecure_phone_origin" {
  command = plan
  variables {
    app_origin = "http://192.168.50.32:8444"
  }
  expect_failures = [var.app_origin]
}
