terraform {
  required_version = ">= 1.10.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }
  backend "s3" {
    bucket       = "devopsflow-terraform-state-REPLACE-ACCOUNT-ID"
    key          = "environments/development/terraform.tfstate"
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
      Environment = "development"
      ManagedBy   = "Terraform"
    }
  }
}

locals {
  name_prefix = "devopsflow-dev"
  cluster     = "devopsflow-dev-eks"
}

module "vpc" {
  source               = "../../modules/vpc"
  name_prefix          = local.name_prefix
  aws_region           = var.aws_region
  cluster_name         = local.cluster
  vpc_cidr             = "10.10.0.0/16"
  availability_zones   = ["us-east-1a", "us-east-1b"]
  public_subnet_cidrs  = ["10.10.1.0/24", "10.10.2.0/24"]
  private_subnet_cidrs = ["10.10.11.0/24", "10.10.12.0/24"]
  single_nat_gateway   = true
}

module "ecr" {
  source = "../../modules/ecr"
}

module "iam" {
  source             = "../../modules/iam"
  name_prefix        = local.name_prefix
  github_repo        = var.github_repo
  create_github_oidc = false
}

module "eks" {
  source             = "../../modules/eks"
  name_prefix        = local.name_prefix
  cluster_name       = local.cluster
  vpc_id             = module.vpc.vpc_id
  private_subnet_ids = module.vpc.private_subnet_ids
  cluster_role_arn   = module.iam.eks_cluster_role_arn
  nodes_role_arn     = module.iam.eks_nodes_role_arn
  capacity_type      = "SPOT"
  instance_types     = ["t3.small"]
  desired_size       = 1
  min_size           = 1
  max_size           = 3
}

module "rds" {
  source                = "../../modules/rds"
  name_prefix           = local.name_prefix
  vpc_id                = module.vpc.vpc_id
  private_subnet_ids    = module.vpc.private_subnet_ids
  eks_security_group_id = module.eks.cluster_security_group_id
  instance_class        = "db.t4g.micro"
  multi_az              = false
  skip_final_snapshot   = true
  deletion_protection   = false
}

module "monitoring" {
  source             = "../../modules/monitoring"
  name_prefix        = local.name_prefix
  environment        = "development"
  vpc_id             = module.vpc.vpc_id
  log_retention_days = 7
  monthly_budget_usd = 150
}
