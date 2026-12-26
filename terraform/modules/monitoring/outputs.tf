output "log_group_name" { value = aws_cloudwatch_log_group.app.name }
output "alb_security_group_id" { value = aws_security_group.alb.id }
