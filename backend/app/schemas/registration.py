"""Schemas dữ liệu cho Đăng ký sự kiện (Registration) - Chức năng 6."""

from typing import Optional
from pydantic import Field, field_validator

from app.schemas.admin import validate_reason_field
from app.schemas.base import MAX_TEXT_LENGTH, ApiSchema, UtcDateTime
from app.schemas.event import EventResponse
from app.schemas.registration_form import FormAnswers, StoredFormAnswers


class MyRegistration(ApiSchema):
    """Phản hồi thông tin sự kiện mà người dùng hiện tại đã đăng ký."""

    registration_id: str
    registered_at: UtcDateTime
    event: EventResponse


class RegistrationRow(ApiSchema):
    """Một dòng người tham gia trong danh sách đăng ký sự kiện của Người quản lý / Admin."""

    id: str
    event_id: str
    participant_id: str
    full_name: str
    email: Optional[str] = None
    organization: str
    student_code: Optional[str] = None
    registered_at: UtcDateTime
    face_profile_status: str
    contact_consent: bool = False
    # BR-84: null với Nhóm Check-in (không thấy câu trả lời, như không thấy email) hoặc khi không có ô thêm.
    form_answers: Optional[StoredFormAnswers] = None


class RegisterEventRequest(ApiSchema):
    """Body (không bắt buộc) của POST /events/{id}/registrations: câu trả lời biểu mẫu. Danh tính lấy từ token."""

    form_answers: Optional[FormAnswers] = None


class ContactConsentWithdrawRequest(ApiSchema):
    """Body gửi lên khi gỡ đồng ý nhận email liên hệ."""

    reason: str = Field(..., max_length=MAX_TEXT_LENGTH, description="Lý do gỡ đồng ý nhận email (tối thiểu 5 ký tự)")

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: Optional[str]) -> str:
        return validate_reason_field(v)

