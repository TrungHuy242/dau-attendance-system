"""Mã số sinh viên (BR-45, docs/06) — tên đăng nhập của sinh viên (BR-47) và mật khẩu ban đầu (BR-46).

MSSV chỉ lấy từ ô / cột MSSV khi cấp tài khoản, KHÔNG đoán từ email: email chỉ là thông tin liên hệ.
"""

import re

MSSV_PATTERN = re.compile(r"\d{10}")


def is_student_code(value: str) -> bool:
    return MSSV_PATTERN.fullmatch(value.strip()) is not None
