"""Schemas cho Hồ sơ khuôn mặt, Tải ảnh lên và Hàng chờ xác minh (Chức năng 10)."""

from typing import List, Optional

from pydantic import field_validator

from app.schemas.base import ApiSchema, UtcDateTime


def validate_reason_field(v: Optional[str]) -> str:
    """Kiểm tra trường lý do: bắt buộc, 5–300 ký tự sau khi bỏ khoảng trắng thừa."""
    if not v or len(v.strip()) < 5:
        raise ValueError("Nhập lý do, tối thiểu 5 ký tự")
    if len(v.strip()) > 300:
        raise ValueError("Lý do tối đa 300 ký tự")
    return v.strip()


class FaceProfileResponse(ApiSchema):
    """Thông tin hồ sơ khuôn mặt (khớp faceProfileSchema của frontend).
    
    Quy tắc riêng tư: KHÔNG BAO GIỜ chứa embedding, feature hay ảnh.
    """

    user_id: str
    full_name: str
    email: str
    organization: str
    status: str
    version: int
    updated_at: Optional[UtcDateTime] = None
    has_consent: bool


class UploadFaceRequest(ApiSchema):
    """Yêu cầu tải ảnh khuôn mặt lên từ người tham gia."""

    image_base64: str
    consent_accepted: bool
    consent_version: str


class DisableFaceProfileRequest(ApiSchema):
    """Yêu cầu vô hiệu hóa hồ sơ khuôn mặt từ quản trị viên."""

    reason: str

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        return validate_reason_field(v)


class DeleteFaceProfileAdminRequest(ApiSchema):
    """Yêu cầu xóa hồ sơ khuôn mặt từ quản trị viên."""

    reason: str

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        return validate_reason_field(v)


class FaceVerificationMatched(ApiSchema):
    """Thông tin tài khoản bị trùng lặp khuôn mặt."""

    full_name: str
    email: str
    organization: str


class FaceVerificationResponse(ApiSchema):
    """Một phần tử trong hàng chờ xác minh của Admin.
    
    ĐÚNG 9 trường, không thêm bớt trường nào (Frontend dùng .strict() để parse).
    """

    user_id: str
    full_name: str
    email: str
    organization: str
    reason: str
    method: str
    submitted_at: UtcDateTime
    similarity: Optional[float] = None
    matched: Optional[FaceVerificationMatched] = None


class FaceProfilePageResponse(ApiSchema):
    """Danh sách hồ sơ khuôn mặt có phân trang cho Admin."""

    items: List[FaceProfileResponse]
    total: int
    page: int
    page_size: int
