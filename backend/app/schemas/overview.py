"""Schema số liệu tổng quan của quản trị viên — khớp `adminOverviewSchema` của frontend."""

from pydantic import Field

from app.schemas.base import ApiSchema, UtcDateTime


class AdminOverviewResponse(ApiSchema):
    event_count: int = Field(ge=0)
    upcoming_event_count: int = Field(ge=0)
    participant_count: int = Field(ge=0)
    face_profile_active_count: int = Field(ge=0)
    face_profile_active_percent: float = Field(ge=0, le=100)
    face_profile_pending_verification_count: int = Field(ge=0)
    open_session_count: int = Field(ge=0)
    manual_rate_percent: float = Field(ge=0, le=100)
    total_participations: int = Field(ge=0)
    manual_participations: int = Field(ge=0)
    generated_at: UtcDateTime
