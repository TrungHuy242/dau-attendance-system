"""Hằng nghiệp vụ dùng chung giữa các tầng (schema, service).

Đặt ở `app/core` để tầng dưới (schema) không phải import từ tầng trên (service).
"""

# Độ dài tối thiểu khi ĐẶT mật khẩu mới (tạo tài khoản, đổi mật khẩu). Không áp lúc đăng nhập:
# tài khoản mẫu đang dùng "123456". Khớp MIN_PASSWORD_LENGTH của frontend.
MIN_PASSWORD_LENGTH = 8
