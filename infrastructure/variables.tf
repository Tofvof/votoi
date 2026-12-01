variable "ssh_cidr" {
  description = "IP được phép SSH"
  type        = string
}
variable "instance_type" {
  description = "Cấu hình EC2"
  type        = string
}
variable "key_name" {
  description = "Tên SSH Key Pair"
  type        = string
}