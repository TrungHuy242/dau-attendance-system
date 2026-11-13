"""Schemas dữ liệu cho Đăng ký sự kiện (Registration) - Chức năng 6."""

from typing import Optional

from app.schemas.base import ApiSchema, UtcDateTime
from app.schemas.event import EventResponse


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

