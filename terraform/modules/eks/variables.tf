variable "name_prefix" { type = string }
variable "cluster_name" { type = string }
variable "kubernetes_version" {
  type    = string
  default = "1.31"
}
variable "vpc_id" { type = string }
variable "private_subnet_ids" { type = list(string) }
variable "cluster_role_arn" { type = string }
variable "nodes_role_arn" { type = string }
variable "capacity_type" {
  type    = string
  default = "SPOT"
}
variable "instance_types" {
  type    = list(string)
  default = ["t3.medium"]
}
variable "desired_size" { type = number }
variable "min_size" { type = number }
variable "max_size" { type = number }
variable "endpoint_public_access" {
  type    = bool
  default = true
}
variable "tags" {
  type    = map(string)
  default = {}
}
