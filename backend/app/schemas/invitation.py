"""Schemas dữ liệu cho Khách mời sự kiện (Event Invitation)."""

from typing import Optional
from pydantic import Field, field_validator

from app.schemas.auth import ThongTinNguoiDangKy
from app.schemas.base import ApiSchema, UtcDateTime


class InvitationCreateRequest(ApiSchema):
    """Body gửi lên khi thêm một khách mời đơn lẻ."""

    # max_length khớp cột String(255): thiếu thì chuỗi dài lọt xuống CSDL và thành lỗi 500
    full_name: str = Field(..., max_length=255, description="Họ và tên")
    email: str = Field(..., max_length=255, description="Địa chỉ email")
    organization: str = Field(..., max_length=255, description="Đơn vị: khoa, trường hoặc cơ quan")
    note: Optional[str] = Field(None, description="Ghi chú (tùy chọn, tối đa 500 ký tự)")

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: str) -> str:
        return ThongTinNguoiDangKy.validate_full_name(v)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        return ThongTinNguoiDangKy.validate_email(v)

    @field_validator("organization")
    @classmethod
    def validate_organization(cls, v: str) -> str:
        return ThongTinNguoiDangKy.validate_organization(v)

    @field_validator("note")
    @classmethod
    def validate_note(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        v = v.strip()
        if not v:
            return None
        if len(v) > 500:
            raise ValueError("Ghi chú tối đa 500 ký tự")
        return v


class InvitationUpdateRequest(ApiSchema):
    """Body gửi lên khi cập nhật thông tin khách mời."""

    full_name: Optional[str] = Field(None, max_length=255, description="Họ và tên")
    email: Optional[str] = Field(None, max_length=255, description="Địa chỉ email")
    organization: Optional[str] = Field(None, max_length=255, description="Đơn vị: khoa, trường hoặc cơ quan")
    note: Optional[str] = Field(None, description="Ghi chú (tùy chọn, tối đa 500 ký tự)")

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return ThongTinNguoiDangKy.validate_full_name(v)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return ThongTinNguoiDangKy.validate_email(v)

    @field_validator("organization")
    @classmethod
    def validate_organization(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return ThongTinNguoiDangKy.validate_organization(v)

    @field_validator("note")
    @classmethod
    def validate_note(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        v = v.strip()
        if not v:
            return None
        if len(v) > 500:
            raise ValueError("Ghi chú tối đa 500 ký tự")
        return v


class InvitationResponse(ApiSchema):
    """Phản hồi thông tin khách mời (đúng 9 trường camelCase)."""

    id: str
    event_id: str
    full_name: str
    email: Optional[str] = None
    organization: str
    note: Optional[str] = None
    status: str
    created_at: UtcDateTime
    updated_at: UtcDateTime


class InvitationImportRow(ApiSchema):
    """Một dòng trong danh sách nhập (chuỗi lỏng, không chặn Pydantic toàn request)."""

    full_name: Optional[str] = None
    email: Optional[str] = None
    organization: Optional[str] = None
    note: Optional[str] = None


class InvitationImportRequest(ApiSchema):
    """Body gửi lên khi nhập danh sách khách mời (tối đa 200 dòng)."""

    rows: list[InvitationImportRow]


class InvitationSkippedRow(ApiSchema):
    """Thông tin một dòng bị bỏ qua khi nhập danh sách."""

    index: int
    email: Optional[str] = None
    reason: str


class InvitationImportResult(ApiSchema):
    """Kết quả nhập danh sách khách mời."""

    created: int
    skipped: list[InvitationSkippedRow]

