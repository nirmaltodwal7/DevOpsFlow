variable "repository_names" {
  type    = list(string)
  default = ["devopsflow/backend", "devopsflow/frontend"]
}
variable "tags" {
  type    = map(string)
  default = {}
}
