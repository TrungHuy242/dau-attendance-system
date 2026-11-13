"""Schemas dữ liệu cho Quản trị tài khoản và Nhật ký thao tác (Chức năng 4)."""

import re
from typing import List, Optional

from pydantic import Field, field_validator

from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, is_valid_role_set
from app.schemas.auth import UserResponse
from app.schemas.base import MAX_TEXT_LENGTH, ApiSchema, UtcDateTime
from app.core.student_code import is_student_code


def validate_reason_field(v: Optional[str]) -> str:
    """Kiểm tra trường lý do: bắt buộc và tối thiểu 5 ký tự sau khi bỏ khoảng trắng thừa."""
    if not v or len(v.strip()) < 5:
        raise ValueError("Nhập lý do, tối thiểu 5 ký tự")
    return v.strip()


class UserAdminCreateRequest(ApiSchema):
    """Dữ liệu quản trị viên tạo tài khoản hộ (POST /api/users).
    
    Theo BR-35: Chỉ cho phép tạo tài khoản có vai trò {PARTICIPANT} hoặc {ADMIN}.
    """

    full_name: str = Field(..., max_length=MAX_TEXT_LENGTH, description="Họ và tên")
    # Sinh viên (có MSSV): bỏ trống, máy chủ tự sinh. Giảng viên, cán bộ, quản trị viên: bắt buộc (kiểm ở service).
    email: Optional[str] = Field(None, max_length=MAX_TEXT_LENGTH, description="Email")
    organization: str = Field(..., max_length=MAX_TEXT_LENGTH, description="Đơn vị")
    roles: List[str] = Field(..., description="Danh sách vai trò ({PARTICIPANT} hoặc {ADMIN})")
    reason: str = Field(..., description="Lý do tạo tài khoản hộ (tối thiểu 5 ký tự)")
    # BR-45: sinh viên nhập MSSV — là tên đăng nhập (BR-47) và mật khẩu ban đầu (BR-46). Cán bộ bỏ trống, dùng email.
    student_code: Optional[str] = Field(None, description="Mã số sinh viên, 10 chữ số (tùy chọn)")

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Nhập họ tên")
        return v

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: Optional[str]) -> Optional[str]:
        v = (v or "").strip().lower()
        if not v:
            return None
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", v):
            raise ValueError("Email không hợp lệ")
        return v

    @field_validator("organization")
    @classmethod
    def validate_organization(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Nhập đơn vị")
        return v

    @field_validator("roles")
    @classmethod
    def validate_roles(cls, v: List[str]) -> List[str]:
        # Theo BR-35: tạo hộ CHỈ ĐƯỢC {PARTICIPANT} hoặc {ADMIN}.
        # Từ chối {PARTICIPANT, ORGANIZER} hoặc tập vai trò sai.
        if len(set(v)) != len(v):
            raise ValueError("Chọn vai trò")
        role_set = frozenset(v)
        if role_set not in {frozenset([ROLE_PARTICIPANT]), frozenset([ROLE_ADMIN])}:
            raise ValueError("Chọn vai trò")
        return v

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        return validate_reason_field(v)

    @field_validator("student_code")
    @classmethod
    def validate_student_code(cls, v: Optional[str]) -> Optional[str]:
        return chuan_hoa_mssv(v)


def chuan_hoa_mssv(v: Optional[str]) -> Optional[str]:
    """Ô MSSV tùy chọn: rỗng -> None; có giá trị thì đúng 10 chữ số (BR-45)."""
    if v is None or not v.strip():
        return None
    v = v.strip()
    if not is_student_code(v):
        raise ValueError("MSSV gồm 10 chữ số")
    return v


# BR-48: Argon2 ~0,18 s / tài khoản -> 200 dòng ~36 s cho một request. Lớn hơn thì chia file.
IMPORT_MAX_ROWS = 200


class UserImportRow(ApiSchema):
    """Một dòng CSV. Kiểm từng ô ở service để báo lỗi THEO SỐ DÒNG, không phải lỗi 422 chung của Pydantic."""

    full_name: str = ""
    organization: str = ""
    student_code: Optional[str] = None


class UserImportRequest(ApiSchema):
    """POST /api/users/import — nhập danh sách sinh viên (BR-48)."""

    rows: List[UserImportRow] = Field(..., description="Các dòng của file CSV, theo đúng thứ tự")
    reason: str = Field(..., description="Lý do nhập danh sách (tối thiểu 5 ký tự)")

    @field_validator("rows")
    @classmethod
    def validate_rows(cls, v: List[UserImportRow]) -> List[UserImportRow]:
        if not v:
            raise ValueError("File không có dòng dữ liệu nào")
        if len(v) > IMPORT_MAX_ROWS:
            raise ValueError(f"Tối đa {IMPORT_MAX_ROWS} dòng một lần — chia file nhỏ hơn")
        return v

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        return validate_reason_field(v)


class UserImportSkipped(ApiSchema):
    row: int
    student_code: str


class UserImportResponse(ApiSchema):
    """Kết quả nhập: số tài khoản tạo mới + các dòng bỏ qua vì MSSV đã có tài khoản."""

    created: int
    skipped: List[UserImportSkipped]


class UserAdminCreateResponse(UserResponse):
    """Phản hồi sau khi tạo tài khoản hộ: đủ 11 trường User + temporaryPassword."""

    temporary_password: str


class UserAdminUpdateRequest(ApiSchema):
    """Dữ liệu sửa thông tin người dùng (PATCH /api/users/{id})."""

    full_name: Optional[str] = Field(None, max_length=MAX_TEXT_LENGTH, description="Họ và tên mới")
    email: Optional[str] = Field(None, max_length=MAX_TEXT_LENGTH, description="Email mới")
    organization: Optional[str] = Field(None, max_length=MAX_TEXT_LENGTH, description="Đơn vị mới")
    roles: Optional[List[str]] = Field(None, description="Danh sách vai trò mới")
    reason: str = Field(..., description="Lý do cập nhật (tối thiểu 5 ký tự)")

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            v = v.strip()
            if not v:
                raise ValueError("Nhập họ tên")
        return v

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            v = v.strip().lower()
            if not v or not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", v):
                raise ValueError("Email không hợp lệ")
        return v

    @field_validator("organization")
    @classmethod
    def validate_organization(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            v = v.strip()
            if not v:
                raise ValueError("Nhập đơn vị")
        return v

    @field_validator("roles")
    @classmethod
    def validate_roles(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        if v is not None:
            if not is_valid_role_set(v):
                raise ValueError("Chọn vai trò")
        return v

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        return validate_reason_field(v)


class UserLockRequest(ApiSchema):
    """Dữ liệu yêu cầu khóa hoặc mở khóa tài khoản (POST /api/users/{id}/lock)."""

    is_active: bool = Field(..., description="Trạng thái kích hoạt (false: khóa, true: mở)")
    reason: str = Field(..., description="Lý do khóa/mở khóa (tối thiểu 5 ký tự)")

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        return validate_reason_field(v)


class ResetPasswordRequest(ApiSchema):
    """Dữ liệu yêu cầu cấp lại mật khẩu tạm (POST /api/users/{id}/reset-password)."""

    reason: str = Field(..., description="Lý do cấp lại mật khẩu (tối thiểu 5 ký tự)")

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        return validate_reason_field(v)


class ResetPasswordResponse(ApiSchema):
    """Phản hồi mật khẩu tạm."""

    temporary_password: str


class OrganizerGrantRequest(ApiSchema):
    """Dữ liệu cấp hoặc thu quyền Người quản lý sự kiện (POST /api/users/{id}/organizer)."""

    grant: bool = Field(..., description="True: Cấp quyền, False: Thu quyền")
    reason: str = Field(..., description="Lý do cấp/thu quyền (tối thiểu 5 ký tự)")

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        return validate_reason_field(v)


class AuditLogResponse(ApiSchema):
    """Thông tin một dòng nhật ký thao tác trả ra cho quản trị viên."""

    id: str
    actor_id: str
    actor_name: str
    actor_role: str
    action: str
    target_type: str
    target_id: str
    target_label: str
    reason: Optional[str] = None
    created_at: UtcDateTime
