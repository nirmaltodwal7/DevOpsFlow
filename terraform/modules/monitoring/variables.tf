variable "name_prefix" { type = string }
variable "environment" { type = string }
variable "vpc_id" { type = string }
variable "log_retention_days" {
  type    = number
  default = 14
}
variable "monthly_budget_usd" {
  type    = number
  default = 400
}
variable "alert_emails" {
  type    = list(string)
  default = ["devops-alerts@example.com"]
}
variable "tags" {
  type    = map(string)
  default = {}
}
