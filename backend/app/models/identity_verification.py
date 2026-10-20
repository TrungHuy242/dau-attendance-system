"""Model cho Xác minh giấy tờ tại sự kiện (IdentityVerification - Chức năng 12 & 13, BR-36)."""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, Float, ForeignKey, Index, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utcnow
from app.db.base import Base

# Trạng thái xác minh giấy tờ
IDENTITY_VERIFICATION_STATUS_PENDING = "PENDING"
IDENTITY_VERIFICATION_STATUS_MATCHED = "MATCHED"
IDENTITY_VERIFICATION_STATUS_MISMATCHED = "MISMATCHED"
VALID_IDENTITY_VERIFICATION_STATUSES = {
    IDENTITY_VERIFICATION_STATUS_PENDING,
    IDENTITY_VERIFICATION_STATUS_MATCHED,
    IDENTITY_VERIFICATION_STATUS_MISMATCHED,
}


class IdentityVerification(Base):
    """Bảng lưu lượt chờ/kết quả xác minh giấy tờ của người tham gia tại phiên check-in (BR-36)."""

    __tablename__ = "identity_verifications"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    session_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("checkin_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    participant_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )
    similarity: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=IDENTITY_VERIFICATION_STATUS_PENDING,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )
    decided_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    decided_by_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("users.id"),
        nullable=True,
    )
    reason: Mapped[Optional[str]] = mapped_column(
        Text,
        nullable=True,
    )

    session = relationship("CheckinSession", backref="identity_verifications")
    participant = relationship("User", foreign_keys=[participant_id])
    decided_by = relationship("User", foreign_keys=[decided_by_id])

    __table_args__ = (
        Index(
            "uq_identity_verifications_session_participant_pending",
            "session_id",
            "participant_id",
            unique=True,
            postgresql_where=text("status = 'PENDING'"),
        ),
    )
