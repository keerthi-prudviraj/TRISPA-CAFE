terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

# AWS Provider
provider "aws" {
  region              = "ap-southeast-2"
  profile             = "trispa-tf"
  allowed_account_ids = ["881776924579"]

  default_tags {
    tags = {
      Project     = "TRISPA-CAFE"
      Environment = "Development"
      ManagedBy   = "Terraform"
    }
  }
}

# Variables
variable "ssh_cidr" {
  description = "Trusted public IP address for SSH"
  type        = string

  validation {
    condition = (
      can(cidrnetmask(var.ssh_cidr)) &&
      endswith(var.ssh_cidr, "/32")
    )
    error_message = "Provide a valid IPv4 address with /32."
  }
}

variable "instance_type" {
  description = "EC2 instance type"
  type        = string
  default     = "t3.small"
}

# Existing VPC
data "aws_vpc" "trispa" {
  id = "vpc-0a7f80cd9a2812380"
}

# Existing Public Subnet
data "aws_subnet" "trispa" {
  id = "subnet-0295b19c2467fdc6f"
}

# Ubuntu 24.04 LTS AMI
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }

  filter {
    name   = "state"
    values = ["available"]
  }
}

# SSH Key Pair
resource "aws_key_pair" "trispa" {
  key_name   = "trispa-cafe-key"
  public_key = file(pathexpand("~/.ssh/trispa-ec2.pub"))
}

# Security Group
resource "aws_security_group" "trispa_web_sg" {
  name        = "trispa-cafe-web-sg"
  description = "TRISPA CAFE application security group"
  vpc_id      = data.aws_vpc.trispa.id

  ingress {
    description = "SSH from trusted IP"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.ssh_cidr]
  }

  ingress {
    description = "Public HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "Public HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "trispa-cafe-sg"
  }
}

# EC2 Instance
resource "aws_instance" "trispa" {
  iam_instance_profile        = aws_iam_instance_profile.trispa_backend.name
  ami                         = data.aws_ami.ubuntu.id
  instance_type               = var.instance_type
  subnet_id                   = data.aws_subnet.trispa.id
  associate_public_ip_address = true

  key_name = aws_key_pair.trispa.key_name

  vpc_security_group_ids = [
    aws_security_group.trispa_web_sg.id
  ]

  # Avoid additional unlimited CPU credit charges
  credit_specification {
    cpu_credits = "standard"
  }

  # Secure Instance Metadata Service
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  # Encrypted Storage
  root_block_device {
    volume_size           = 20
    volume_type           = "gp3"
    encrypted             = true
    delete_on_termination = true
  }

  tags = {
    Name = "TRISPA-CAFE-SERVER"
  }
}

# Outputs
output "instance_id" {
  value = aws_instance.trispa.id
}

output "public_ip" {
  value = aws_instance.trispa.public_ip
}

output "public_dns" {
  value = aws_instance.trispa.public_dns
}

output "application_url" {
  value = "http://${aws_instance.trispa.public_ip}"
}

output "ssh_command" {
  value = "ssh -i ~/.ssh/trispa-ec2 ubuntu@${aws_instance.trispa.public_ip}"
}