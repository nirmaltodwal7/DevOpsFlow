variable "name_prefix" { type = string }
variable "github_repo" {
  type    = string
  default = "your-org/devopsflow"
}
variable "create_github_oidc" {
  type    = bool
  default = false
}
variable "github_oidc_provider_arn" {
  type    = string
  default = ""
}
variable "ecr_repository_arns" {
  type    = list(string)
  default = ["*"]
}
variable "tags" {
  type    = map(string)
  default = {}
}
