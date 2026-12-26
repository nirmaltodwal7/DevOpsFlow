output "cluster_name" { value = module.eks.cluster_name }
output "ecr_urls" { value = module.ecr.repository_urls }
output "rds_endpoint" { value = module.rds.db_endpoint }
output "github_deploy_role_arn" { value = module.iam.github_actions_deploy_role_arn }
