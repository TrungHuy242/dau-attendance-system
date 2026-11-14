"""Schemas dữ liệu cho Quà tặng sự kiện (Event Gifts, docs/08 mục 7, BR-55)."""

from typing import List, Optional
from pydantic import Field, field_validator

from app.schemas.admin import validate_reason_field
from app.schemas.base import MAX_TEXT_LENGTH, ApiSchema, UtcDateTime


class GiftSummaryResponse(ApiSchema):
    """Tổng quan quà tặng sự kiện."""

    quantity: Optional[int] = None
    given: int = 0
    remaining: Optional[int] = None


class GiftRowResponse(ApiSchema):
    """Thông tin một dòng người tham gia trong danh sách quà tặng (đúng 8 trường camelCase)."""

    participant_id: str
    full_name: str
    organization: str
    is_guest: bool
    attendance_status: str
    gift_received: bool
    given_at: Optional[UtcDateTime] = None
    given_by_name: Optional[str] = None


class GiftListResponse(ApiSchema):
    """Phản hồi danh sách quà tặng sự kiện."""

    summary: GiftSummaryResponse
    rows: List[GiftRowResponse]


class GiftGiveRequest(ApiSchema):
    """Body gửi lên khi phát quà cho một người tham gia."""

    participant_id: str = Field(..., max_length=MAX_TEXT_LENGTH, description="ID người nhận quà")


class GiftRevokeRequest(ApiSchema):
    """Body gửi lên khi thu hồi/bỏ đánh dấu nhận quà."""

    reason: str = Field(..., max_length=MAX_TEXT_LENGTH, description="Lý do thu hồi quà (tối thiểu 5 ký tự)")

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: Optional[str]) -> str:
        return validate_reason_field(v)

