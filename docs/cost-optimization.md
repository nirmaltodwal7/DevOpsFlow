# AWS Cost Optimization & Estimated Breakdown

## Estimated Monthly Cost (Staging Reference Architecture)
> **Note**: Figures below are estimates for `us-east-1` and are not live billing data.

| AWS Resource | Est. Monthly Cost (USD) | Optimization Strategy |
| :--- | :---: | :--- |
| Amazon EKS Control Plane | $73.00 | Share cluster across `dev` and `staging` namespaces |
| EC2 Worker Nodes (2x `t3.medium` Spot) | $68.50 | `capacity_type = "SPOT"` in dev/staging (~60% savings vs On-Demand) |
| Amazon RDS (`db.t4g.micro` PostgreSQL) | $18.20 | Graviton `t4g` instance + single-AZ in non-prod |
| NAT Gateway (1x AZ in non-prod) | $45.00 | `single_nat_gateway = true` + free S3 Gateway VPC Endpoint |
| Application Load Balancer | $24.50 | Single ALB shared via Ingress path routing (`/api`, `/`) |
| CloudWatch Logs & Metrics | $19.20 | 7–14 day retention in non-prod |
| Amazon ECR & S3 Remote State | $5.00 | ECR lifecycle policy expiring untagged & >20 old images |
| EBS `gp3` & Data Transfer | $65.00 | `gp3` volumes (20% cheaper than `gp2`) |
| **Total** | **~$318.40/mo** | **AWS Budgets alert configured at 80% threshold** |
