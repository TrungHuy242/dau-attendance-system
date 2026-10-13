"""Schemas dữ liệu xác thực (Auth) và Người dùng (User) kế thừa ApiSchema (tự động camelCase)."""

from typing import List, Optional
from pydantic import Field, field_validator

from app.schemas.base import ApiSchema, UtcDateTime


class UserResponse(ApiSchema):
    """Thông tin người dùng trả ra cho Frontend — đúng 11 trường, không lộ hashed_password."""

    id: str
    full_name: str
    email: str
    roles: List[str]
    organization: str
    student_code: Optional[str] = None
    phone: Optional[str] = None
    email_verified: bool
    is_active: bool
    must_change_password: bool
    created_at: UtcDateTime


class LoginRequest(ApiSchema):
    """Dữ liệu gửi lên khi đăng nhập."""

    email: str = Field(..., description="Email người dùng")
    password: str = Field(..., description="Mật khẩu thô")

    @field_validator("email")
    @classmethod
    def chuan_hoa_email(cls, v: str) -> str:
        v = v.strip().lower()
        if not v:
            raise ValueError("Nhập email")
        return v

    @field_validator("password")
    @classmethod
    def mat_khau_khong_rong(cls, v: str) -> str:
        # Không áp độ dài tối thiểu lúc đăng nhập — quy tắc 8 ký tự chỉ áp khi ĐẶT mật khẩu mới.
        if not v:
            raise ValueError("Nhập mật khẩu")
        return v


class AuthResponse(ApiSchema):
    """Phản hồi thành công cho /auth/login và /auth/refresh."""

    access_token: str
    user: UserResponse


class ChangePasswordRequest(ApiSchema):
    """Dữ liệu gửi lên khi đổi mật khẩu."""

    current_password: str = Field(..., min_length=1, description="Mật khẩu hiện tại")
    new_password: str = Field(..., description="Mật khẩu mới (tối thiểu 8 ký tự)")
    confirm_password: Optional[str] = Field(None, description="Nhập lại mật khẩu mới (nếu có)")
