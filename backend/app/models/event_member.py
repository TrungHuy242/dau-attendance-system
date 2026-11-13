"""Model Thành viên ban tổ chức sự kiện (bảng event_members) và các hằng số liên quan."""

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utcnow
from app.db.base import Base

EVENT_TEAM_OPERATIONS = "OPERATIONS"
EVENT_TEAM_GUESTS = "GUESTS"
EVENT_TEAMS = (EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS)

EVENT_ACCESS_LEAD = "LEAD"
EVENT_ACCESS_OPERATIONS = "OPERATIONS"
EVENT_ACCESS_GUESTS = "GUESTS"


class EventMember(Base):
    """Bảng lưu thành viên ban tổ chức sự kiện theo từng nhóm."""

    __tablename__ = "event_members"
    __table_args__ = (
        UniqueConstraint("event_id", "user_id", name="uq_event_members_event_user"),
        CheckConstraint("team IN ('OPERATIONS', 'GUESTS')", name="chk_event_members_team"),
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
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    team: Mapped[str] = mapped_column(String(20), nullable=False)
    added_by_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id"),
        nullable=False,
    )
    added_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )

    event = relationship("Event", foreign_keys=[event_id])
    user = relationship("User", foreign_keys=[user_id])
    added_by = relationship("User", foreign_keys=[added_by_id])

