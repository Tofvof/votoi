output "public_ip" {
  description = "Public IP of VOTOI EC2"
  value       = aws_instance.votoi.public_ip
}