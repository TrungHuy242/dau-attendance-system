"""Lệnh tạo dữ liệu người dùng mẫu ban đầu (Seed Data).

Từ chối chạy khi ENVIRONMENT=production. Chạy lại nhiều lần an toàn không trùng lặp.
"""

import sys
from typing import List
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User

# Dữ liệu GIẢ (CLAUDE.md mục 9): tên giả, không số điện thoại thật, đơn vị ngoài trường là tên giả.
MAU_USERS = [
    {
        "email": "admin@dau.edu.vn",
        "full_name": "Quản trị viên Hệ thống",
        "roles": [ROLE_ADMIN],
        "organization": "Trường Đại học Kiến trúc Đà Nẵng",
        "student_code": None,
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": False,
    },
    {
        "email": "quanly.nguyen@dau.edu.vn",
        "full_name": "Nguyễn Quản Lý",
        "roles": [ROLE_PARTICIPANT, ROLE_ORGANIZER],
        "organization": "Khoa Công nghệ thông tin",
        "student_code": None,
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": False,
    },
    {
        "email": "sv.2100000001@dau.edu.vn",
        "full_name": "Trần Sinh Viên",
        "roles": [ROLE_PARTICIPANT],
        "organization": "Khoa Kiến trúc",
        "student_code": "2100000001",
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": False,
    },
    {
        "email": "khach01@truong-ngoai.test",
        "full_name": "Lê Khách Mời",
        "roles": [ROLE_PARTICIPANT],
        "organization": "Trường Đại học Giả lập (khách ngoài trường)",
        "student_code": None,
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": False,
    },
    {
        "email": "khoa.taikhoan@dau.edu.vn",
        "full_name": "Phạm Bị Khóa",
        "roles": [ROLE_PARTICIPANT],
        "organization": "Khoa Xây dựng",
        "student_code": "2100000099",
        "phone": None,
        "email_verified": True,
        "is_active": False,  # Bị khóa tài khoản
        "must_change_password": False,
    },
    {
        "email": "tamthoi.doimatkhau@dau.edu.vn",
        "full_name": "Hoàng Mật Khẩu Tạm",
        "roles": [ROLE_PARTICIPANT],
        "organization": "Khoa Đô thị",
        "student_code": "2100000088",
        "phone": None,
        "email_verified": True,
        "is_active": True,
        "must_change_password": True,  # Bắt buộc đổi mật khẩu
    },
]


def seed_data() -> None:
    """Tạo dữ liệu người dùng mẫu vào database."""
    if settings.ENVIRONMENT == "production":
        print("LỖI: Tuyệt đối không chạy lệnh seed dữ liệu trong môi trường production!")
        sys.exit(1)

    db: Session = SessionLocal()
    hashed_pwd = hash_password("123456")

    try:
        so_luong_moi = 0
        so_luong_cap_nhat = 0

        for item in MAU_USERS:
            user = db.query(User).filter(User.email == item["email"]).first()
            if not user:
                user = User(
                    email=item["email"],
                    full_name=item["full_name"],
                    hashed_password=hashed_pwd,
                    roles=item["roles"],
                    organization=item["organization"],
                    student_code=item["student_code"],
                    phone=item["phone"],
                    email_verified=item["email_verified"],
                    is_active=item["is_active"],
                    must_change_password=item["must_change_password"],
                    token_version=1,
                )
                db.add(user)
                so_luong_moi += 1
            else:
                user.full_name = item["full_name"]
                user.roles = item["roles"]
                user.organization = item["organization"]
                user.student_code = item["student_code"]
                user.phone = item["phone"]
                user.email_verified = item["email_verified"]
                user.is_active = item["is_active"]
                user.must_change_password = item["must_change_password"]
                user.hashed_password = hashed_pwd
                so_luong_cap_nhat += 1

        db.commit()
        print(f"Seed hoàn tất! Thêm mới: {so_luong_moi}, Cập nhật: {so_luong_cap_nhat} tài khoản.")
        print("Mật khẩu chung cho toàn bộ tài khoản mẫu là: 123456")
    finally:
        db.close()


if __name__ == "__main__":
    seed_data()
