resource "aws_iam_role" "trispa_backend" {
  name = "trispa-cafe-backend-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Principal = {
        Service = "ec2.amazonaws.com"
      }
      Action = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_instance_profile" "trispa_backend" {
  name = "trispa-cafe-backend-profile"
  role = aws_iam_role.trispa_backend.name
}