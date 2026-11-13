"""Schemas dữ liệu xác thực (Auth) và Người dùng (User) kế thừa ApiSchema (tự động camelCase)."""

from typing import List, Optional
from pydantic import AliasChoices, Field, field_validator

from app.schemas.base import MAX_TEXT_LENGTH, ApiSchema, UtcDateTime
import re
from app.core.config import settings
from app.core.constants import MIN_PASSWORD_LENGTH



class UserResponse(ApiSchema):
    """Thông tin người dùng trả ra cho Frontend — đúng 13 trường, không lộ hashed_password."""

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
    # False: tài khoản khách tạo khi đăng ký qua link / QR, chưa đặt mật khẩu (BR-40).
    has_password: bool
    # True: tài khoản khách (docs/05 v0.2) — gửi khuôn mặt không cần xác nhận email, ảnh luôn "Chờ xác minh".
    is_guest: bool
    created_at: UtcDateTime


class LoginRequest(ApiSchema):
    """Dữ liệu gửi lên khi đăng nhập (BR-47): email HOẶC MSSV.

    Khóa JSON là `identifier`; khóa `email` cũ vẫn nhận để client / test đã viết không gãy.
    """

    identifier: str = Field(
        ...,
        validation_alias=AliasChoices("identifier", "email"),
        description="Email hoặc mã số sinh viên",
    )
    password: str = Field(..., description="Mật khẩu thô")

    @field_validator("identifier")
    @classmethod
    def chuan_hoa(cls, v: str) -> str:
        v = v.strip().lower()
        if not v:
            raise ValueError("Nhập email hoặc MSSV")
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

class ThongTinNguoiDangKy(ApiSchema):
    """Bốn trường hồ sơ người tham gia (BR-04) — biểu mẫu đăng ký khách qua link (docs/05)."""

    # max_length khớp cột String(255) của bảng users: thiếu thì chuỗi dài lọt xuống CSDL thành lỗi 500,
    # mà biểu mẫu /dk không cần đăng nhập.
    full_name: str = Field(..., max_length=MAX_TEXT_LENGTH, description="Họ và tên")
    email: str = Field(..., max_length=MAX_TEXT_LENGTH, description="Địa chỉ email")
    organization: str = Field(..., max_length=MAX_TEXT_LENGTH, description="Đơn vị: khoa, trường hoặc cơ quan")
    phone: Optional[str] = Field(None, description="Số điện thoại (tùy chọn)")

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Nhập họ tên")
        return v

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        v = v.strip().lower()
        if not v or not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", v):
            raise ValueError("Email không hợp lệ")
        return v

    @field_validator("organization")
    @classmethod
    def validate_organization(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Nhập đơn vị (khoa, trường hoặc cơ quan)")
        return v

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        v = v.strip()
        if not v:
            return None
        if not re.match(r"^[0-9+ ]{8,15}$", v):
            raise ValueError("Số điện thoại chỉ gồm chữ số, 8–15 ký tự")
        return v


class SetPasswordRequest(ApiSchema):
    """Đặt mật khẩu lần đầu cho tài khoản tạo qua link / QR (POST /auth/set-password, BR-40)."""

    new_password: str = Field(..., description="Mật khẩu mới (tối thiểu 8 ký tự)")
    confirm_password: Optional[str] = Field(None, description="Nhập lại mật khẩu mới (nếu có)")

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, v: str) -> str:
        if len(v) < MIN_PASSWORD_LENGTH:
            raise ValueError(f"Mật khẩu tối thiểu {MIN_PASSWORD_LENGTH} ký tự")
        return v
