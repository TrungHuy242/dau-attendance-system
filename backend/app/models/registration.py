"""Model Đăng ký sự kiện (bảng registrations)."""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utcnow
from app.db.base import Base


class Registration(Base):
    """Bảng lưu thông tin người tham gia đăng ký sự kiện."""

    __tablename__ = "registrations"
    __table_args__ = (
        UniqueConstraint("event_id", "participant_id", name="uq_registrations_event_participant"),
    )

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    event_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("events.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    participant_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )
    registered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )
    contact_consent: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )
    contact_consented_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    # Câu trả lời biểu mẫu đăng ký (docs/09 BR-80): {"version", "fields": {...}, "answers": {...}}. NULL = không có ô thêm.
    form_answers: Mapped[Optional[dict]] = mapped_column(JSONB(none_as_null=True), nullable=True)

    event = relationship("Event", foreign_keys=[event_id])
    participant = relationship("User", foreign_keys=[participant_id])
