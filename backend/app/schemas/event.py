"""Schemas dữ liệu cho Sự kiện (Event) - Chức năng 5."""

import re
from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import Field, StrictInt, field_validator, model_validator

from app.core.constants import EVENT_CAPACITY_MAX
from app.core.time import to_utc
from app.schemas.base import MAX_TEXT_LENGTH, ApiSchema, UtcDateTime
from app.schemas.registration_form import RegistrationFormConfig
from app.schemas.session import CheckinSessionBrief

# Khớp `reasonSchema` của frontend (tối đa 300 ký tự).
MAX_REASON_LENGTH = 300
# Mô tả nhiều đoạn theo biểu mẫu thật của trường (thời gian, đối tượng, quyền lợi, nghĩa vụ, lưu ý — docs/09 mục 4).
MAX_DESCRIPTION_LENGTH = 4000


def validate_tz_datetime(v: Any) -> datetime:
    """Kiểm tra thời điểm bắt buộc phải có múi giờ (ISO 8601) và chuyển về UTC."""
    if isinstance(v, str):
        s = v.strip()
        # Chuỗi phải có phần bù múi giờ: Z hoặc +HH:MM hoặc -HH:MM
        if not re.search(r"(Z|[+-]\d{2}(:?\d{2})?)$", s, re.IGNORECASE):
            raise ValueError("Thời gian bắt buộc phải có múi giờ (ISO 8601)")
        try:
            dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except Exception:
            raise ValueError("Sai định dạng ngày giờ (ISO 8601)")
        if dt.tzinfo is None:
            raise ValueError("Thời gian bắt buộc phải có múi giờ (ISO 8601)")
        return to_utc(dt)
    elif isinstance(v, datetime):
        if v.tzinfo is None:
            raise ValueError("Thời gian bắt buộc phải có múi giờ (ISO 8601)")
        return to_utc(v)
    raise ValueError("Sai định dạng ngày giờ")


class EventFormRequest(ApiSchema):
    """Dữ liệu form tạo hoặc sửa thông tin sự kiện."""

    name: str = Field(..., description="Tên sự kiện (1-200 ký tự)")
    description: Optional[str] = Field("", description="Mô tả sự kiện (tối đa 4000 ký tự)")
    starts_at: datetime = Field(..., description="Thời gian bắt đầu (bắt buộc có múi giờ)")
    ends_at: datetime = Field(..., description="Thời gian kết thúc (bắt buộc có múi giờ)")
    venue_name: str = Field(..., description="Tên địa điểm tổ chức")
    venue_type: Literal["INDOOR", "OUTDOOR"] = Field(..., description="Loại địa điểm")
    capacity: Optional[StrictInt] = Field(None, description="Số lượng chỗ (nguyên dương hoặc null)")
    registration_deadline: datetime = Field(..., description="Hạn đăng ký (bắt buộc có múi giờ)")
    audience: Literal["INTERNAL", "PUBLIC"] = Field(..., description="Đối tượng tham gia")
    has_gifts: bool = Field(False, description="Sự kiện có phát quà hay không")
    gift_quantity: Optional[StrictInt] = Field(None, description="Số lượng quà tặng (nguyên dương hoặc null)")
    min_presence_percent: Optional[StrictInt] = Field(
        None, description="BR-66: ngưỡng đủ thời lượng (1-100 %), null = không xét"
    )
    registration_form: Optional[RegistrationFormConfig] = Field(
        None, description="Biểu mẫu đăng ký (docs/09 mục 4); null = chỉ các ô cố định"
    )

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Nhập tên sự kiện")
        if len(v) > 200:
            raise ValueError("Tên sự kiện tối đa 200 ký tự")
        return v

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: Optional[str]) -> str:
        if v is None:
            return ""
        if len(v) > MAX_DESCRIPTION_LENGTH:
            raise ValueError(f"Mô tả tối đa {MAX_DESCRIPTION_LENGTH} ký tự")
        return v

    @field_validator("venue_name")
    @classmethod
    def validate_venue_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Nhập địa điểm tổ chức")
        # Cột venue_name là String(255): dài hơn thì CSDL từ chối và thành lỗi 500
        if len(v) > MAX_TEXT_LENGTH:
            raise ValueError(f"Địa điểm tối đa {MAX_TEXT_LENGTH} ký tự")
        return v

    @field_validator("capacity")
    @classmethod
    def validate_capacity(cls, v: Optional[int]) -> Optional[int]:
        if v is not None and v <= 0:
            raise ValueError("Số lượng chỗ phải lớn hơn 0")
        # Trần trên: số quá lớn vượt kiểu INTEGER của CSDL -> 500 thay vì báo dưới ô.
        if v is not None and v > EVENT_CAPACITY_MAX:
            raise ValueError(f"Tối đa {EVENT_CAPACITY_MAX:,} người".replace(",", "."))
        return v

    @field_validator("gift_quantity")
    @classmethod
    def validate_gift_quantity(cls, v: Optional[int]) -> Optional[int]:
        if v is not None and v <= 0:
            raise ValueError("Số lượng quà phải lớn hơn 0")
        if v is not None and v > EVENT_CAPACITY_MAX:
            raise ValueError(f"Tối đa {EVENT_CAPACITY_MAX:,} phần quà".replace(",", "."))
        return v

    @field_validator("min_presence_percent")
    @classmethod
    def validate_min_presence_percent(cls, v: Optional[int]) -> Optional[int]:
        if v is not None and not (1 <= v <= 100):
            raise ValueError("Ngưỡng thời lượng từ 1 đến 100 %")
        return v

    @model_validator(mode="after")
    def validate_gift_logic(self) -> "EventFormRequest":
        if not self.has_gifts and self.gift_quantity is not None:
            raise ValueError("Không được nhập số lượng quà khi không bật tính năng quà tặng")
        return self

    @field_validator("starts_at", "ends_at", "registration_deadline", mode="before")
    @classmethod
    def validate_datetimes(cls, v: Any) -> datetime:
        return validate_tz_datetime(v)


class EventPatchRequest(ApiSchema):
    """Body gửi lên khi sửa sự kiện (PATCH /events/{id})."""

    values: EventFormRequest
    reason: Optional[str] = Field(None, max_length=MAX_REASON_LENGTH)


class EventOrganizerChangeRequest(ApiSchema):
    """Body gửi lên khi đổi người quản lý sự kiện (PUT /events/{id}/organizer)."""

    organizer_id: str
    reason: str = Field(..., max_length=MAX_REASON_LENGTH)


class EventResponse(ApiSchema):
    """Dữ liệu chi tiết sự kiện trả về — đủ 21 trường chuẩn camelCase."""

    id: str
    code: str
    name: str
    description: str
    starts_at: UtcDateTime
    ends_at: UtcDateTime
    venue_name: str
    venue_type: str
    capacity: Optional[int] = None
    registration_deadline: UtcDateTime
    audience: str
    status: str
    published_at: Optional[UtcDateTime] = None
    organizer_id: str
    organizer_name: str
    registered_count: int
    checkin_session: Optional[CheckinSessionBrief] = None
    created_at: UtcDateTime
    my_access: Optional[str] = None
    has_gifts: bool = False
    gift_quantity: Optional[int] = None
    min_presence_percent: Optional[int] = None
    registration_form: Optional[RegistrationFormConfig] = None
