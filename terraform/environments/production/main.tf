terraform {
  required_version = ">= 1.10.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }
  backend "s3" {
    bucket       = "devopsflow-terraform-state-prod-REPLACE-ACCOUNT-ID"
    key          = "environments/production/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = {
      Project     = "DevOpsFlow"
      Environment = "production"
      ManagedBy   = "Terraform"
    }
  }
}

locals {
  name_prefix = "devopsflow-prod"
  cluster     = "devopsflow-prod-eks"
}

module "vpc" {
  source               = "../../modules/vpc"
  name_prefix          = local.name_prefix
  aws_region           = var.aws_region
  cluster_name         = local.cluster
  vpc_cidr             = "10.30.0.0/16"
  availability_zones   = ["us-east-1a", "us-east-1b"]
  public_subnet_cidrs  = ["10.30.1.0/24", "10.30.2.0/24"]
  private_subnet_cidrs = ["10.30.11.0/24", "10.30.12.0/24"]
  single_nat_gateway   = false
}

module "ecr" {
  source = "../../modules/ecr"
}

module "iam" {
  source             = "../../modules/iam"
  name_prefix        = local.name_prefix
  github_repo        = var.github_repo
  create_github_oidc = true
}

module "eks" {
  source                 = "../../modules/eks"
  name_prefix            = local.name_prefix
  cluster_name           = local.cluster
  vpc_id                 = module.vpc.vpc_id
  private_subnet_ids     = module.vpc.private_subnet_ids
  cluster_role_arn       = module.iam.eks_cluster_role_arn
  nodes_role_arn         = module.iam.eks_nodes_role_arn
  capacity_type          = "ON_DEMAND"
  instance_types         = ["t3.medium", "t3.large"]
  desired_size           = 3
  min_size               = 2
  max_size               = 8
  endpoint_public_access = false
}

module "rds" {
  source                = "../../modules/rds"
  name_prefix           = local.name_prefix
  vpc_id                = module.vpc.vpc_id
  private_subnet_ids    = module.vpc.private_subnet_ids
  eks_security_group_id = module.eks.cluster_security_group_id
  instance_class        = "db.t4g.small"
  multi_az              = true
  backup_retention_days = 14
  skip_final_snapshot   = false
  deletion_protection   = true
}

module "monitoring" {
  source             = "../../modules/monitoring"
  name_prefix        = local.name_prefix
  environment        = "production"
  vpc_id             = module.vpc.vpc_id
  log_retention_days = 30
  monthly_budget_usd = 800
}
