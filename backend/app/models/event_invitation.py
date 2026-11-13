"""Model cho Khách mời của sự kiện (docs/08 mục 5, BR-54)."""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utcnow
from app.db.base import Base

# Trạng thái tính ra của khách mời (BR-54: không lưu trong CSDL)
INVITATION_STATUS_INVITED = "INVITED"
INVITATION_STATUS_REGISTERED = "REGISTERED"
INVITATION_STATUS_ATTENDED = "ATTENDED"
INVITATION_STATUS_GIFT_RECEIVED = "GIFT_RECEIVED"

VALID_INVITATION_STATUSES = {
    INVITATION_STATUS_INVITED,
    INVITATION_STATUS_REGISTERED,
    INVITATION_STATUS_ATTENDED,
    INVITATION_STATUS_GIFT_RECEIVED,
}


class EventInvitation(Base):
    """Khách mời được ban tổ chức thêm vào sự kiện."""

    __tablename__ = "event_invitations"
    __table_args__ = (
        UniqueConstraint("event_id", "email", name="uq_event_invitations_event_email"),
        CheckConstraint("email = lower(email)", name="chk_event_invitations_email_lower"),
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
    full_name: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    email: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        index=True,
    )
    organization: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    note: Mapped[Optional[str]] = mapped_column(
        String(500),
        nullable=True,
    )
    created_by_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id"),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        onupdate=utcnow,
        nullable=False,
    )

    event: Mapped["Event"] = relationship("Event")  # noqa: F821
    created_by: Mapped["User"] = relationship("User")  # noqa: F821

