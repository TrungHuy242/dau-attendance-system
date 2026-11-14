"""Model ghi nhận phát quà sự kiện (docs/08 mục 5, BR-55)."""

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utcnow
from app.db.base import Base


class EventGiftReceipt(Base):
    """Ghi nhận một phần quà đã được phát cho người tham gia."""

    __tablename__ = "event_gift_receipts"
    __table_args__ = (
        UniqueConstraint("event_id", "participant_id", name="uq_event_gift_receipts_event_participant"),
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
    given_by_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id"),
        nullable=False,
    )
    given_by_name: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    given_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )

    event: Mapped["Event"] = relationship("Event")  # noqa: F821
    participant: Mapped["User"] = relationship("User", foreign_keys=[participant_id])  # noqa: F821
    given_by: Mapped["User"] = relationship("User", foreign_keys=[given_by_id])  # noqa: F821

