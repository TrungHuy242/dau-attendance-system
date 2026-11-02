"""Model Người dùng (bảng users) và định nghĩa các vai trò hợp lệ."""

import uuid
from datetime import datetime
from typing import List, Optional

from sqlalchemy import Boolean, DateTime, Integer, String, false, true
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from app.core.time import utcnow
from app.db.base import Base

# 3 vai trò trong hệ thống (CLAUDE.md mục 5)
ROLE_ADMIN = "ADMIN"
ROLE_ORGANIZER = "ORGANIZER"
ROLE_PARTICIPANT = "PARTICIPANT"

# Tập vai trò hợp lệ CHỈ CÓ 3 bộ (CLAUDE.md mục 1):
# {ADMIN}, {PARTICIPANT}, {PARTICIPANT, ORGANIZER}
VALID_ROLE_SETS = {
    frozenset([ROLE_ADMIN]),
    frozenset([ROLE_PARTICIPANT]),
    frozenset([ROLE_PARTICIPANT, ROLE_ORGANIZER]),
}


def is_valid_role_set(roles: List[str]) -> bool:
    """Kiểm tra danh sách vai trò có thuộc 3 tập hợp lệ không.

    Từ chối danh sách có phần tử trùng (vd. ["PARTICIPANT", "PARTICIPANT"]): đổi sang frozenset sẽ
    gộp mất phần tử trùng và cho qua nhầm. Khớp `isValidRoleSet` của frontend.
    """
    if len(set(roles)) != len(roles):
        return False
    return frozenset(roles) in VALID_ROLE_SETS


class User(Base):
    """Bảng người dùng lưu thông tin tài khoản, mật khẩu băm và vai trò."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    # Email luôn lưu chữ thường, bỏ khoảng trắng hai đầu, là duy nhất
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)

    # Danh sách vai trò lưu dạng JSONB (ví dụ ["PARTICIPANT", "ORGANIZER"]) — lọc "có chứa" bằng toán tử @>
    roles: Mapped[List[str]] = mapped_column(JSONB, nullable=False)

    organization: Mapped[str] = mapped_column(String(255), nullable=False)
    # BR-45: mỗi MSSV một tài khoản — đăng nhập bằng MSSV (BR-47) dựa vào đây. NULL: giảng viên, khách.
    student_code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True, unique=True, index=True)
    phone: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)

    email_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    # False = tài khoản khách tạo từ biểu mẫu đăng ký qua link / QR (docs/05): chưa từng đặt mật khẩu,
    # `hashed_password` là chuỗi băm ngẫu nhiên không ai biết — đăng nhập bằng mật khẩu luôn sai cho tới khi
    # tự đặt (BR-40).
    has_password: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    # True = tài khoản KHÁCH tạo từ biểu mẫu đăng ký qua link / QR (docs/05 v0.2) — không có mã email, danh tính
    # chưa ai xác minh. Ảnh khuôn mặt của khách luôn "Chờ xác minh" để người quản lý đối chiếu giấy tờ tại sự kiện.
    # Tách khỏi `has_password`: khách đặt mật khẩu (tuỳ chọn) rồi vẫn là khách.
    is_guest: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false(), nullable=False)

    # Tăng phiên bản token khi đổi mật khẩu để hủy mọi phiên cũ ngay lập tức
    token_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )

    face_profile: Mapped[Optional["FaceProfile"]] = relationship(
        "FaceProfile",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )

    @validates("email")
    def validate_email(self, key: str, value: str) -> str:
        """Chuẩn hóa email về chữ thường và xóa khoảng trắng thừa."""
        return value.strip().lower()

    @validates("roles")
    def validate_roles_attr(self, key: str, roles: List[str]) -> List[str]:
        """Lớp chặn cuối ở tầng dữ liệu: tập vai trò sai thì không bao giờ được lưu.

        Ném lỗi Python thường (ValueError) — tầng dữ liệu không biết gì về HTTP. Service phải kiểm
        `is_valid_role_set` TRƯỚC và tự đổi thành lỗi API; tới được đây nghĩa là service quên kiểm.
        """
        if not is_valid_role_set(list(roles)):
            raise ValueError(
                f"Tập vai trò không hợp lệ: {roles}. Chỉ chấp nhận {{ADMIN}}, {{PARTICIPANT}}, {{PARTICIPANT, ORGANIZER}}."
            )
        return list(roles)
