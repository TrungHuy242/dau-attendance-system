"""Model Sự kiện (bảng events) và các hằng số liên quan."""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utcnow
from app.db.base import Base

VENUE_TYPE_INDOOR = "INDOOR"
VENUE_TYPE_OUTDOOR = "OUTDOOR"
VALID_VENUE_TYPES = {VENUE_TYPE_INDOOR, VENUE_TYPE_OUTDOOR}

AUDIENCE_INTERNAL = "INTERNAL"
AUDIENCE_PUBLIC = "PUBLIC"
VALID_AUDIENCES = {AUDIENCE_INTERNAL, AUDIENCE_PUBLIC}

EVENT_STATUS_DRAFT = "DRAFT"
EVENT_STATUS_PUBLISHED = "PUBLISHED"
EVENT_STATUS_ONGOING = "ONGOING"
EVENT_STATUS_ENDED = "ENDED"


class Event(Base):
    """Bảng sự kiện lưu thông tin tổ chức, thời gian và địa điểm."""

    __tablename__ = "events"
    __table_args__ = (
        CheckConstraint(
            "gift_quantity IS NULL OR gift_quantity > 0",
            name="chk_events_gift_quantity_positive",
        ),
    )

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    code: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        index=True,
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")

    starts_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )
    ends_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    registration_deadline: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    venue_name: Mapped[str] = mapped_column(String(255), nullable=False)
    venue_type: Mapped[str] = mapped_column(String(20), nullable=False)
    capacity: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    audience: Mapped[str] = mapped_column(String(20), nullable=False)
    has_gifts: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    gift_quantity: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    # BR-66: ngưỡng "đủ thời lượng" (% thời gian sự kiện). NULL = không xét. Chỉ là NHÃN, không tự đổi Có mặt -> Vắng.
    min_presence_percent: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    # Biểu mẫu đăng ký theo mẫu trường (docs/09 mục 4, BR-80). NULL = chỉ các ô cố định. Kiểm ở schemas/registration_form.py.
    registration_form: Mapped[Optional[dict]] = mapped_column(JSONB(none_as_null=True), nullable=True)

    published_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    organizer_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
        index=True,
    )

    organizer = relationship("User", foreign_keys=[organizer_id])
