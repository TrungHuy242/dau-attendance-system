"""Models cho Phiên check-in và Bản ghi điểm danh (Chức năng 7)."""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utcnow
from app.db.base import Base

# Trạng thái phiên check-in
SESSION_STATUS_OPEN = "OPEN"
SESSION_STATUS_CLOSED = "CLOSED"
SESSION_STATUS_CONFIRMED = "CONFIRMED"
VALID_SESSION_STATUSES = {SESSION_STATUS_OPEN, SESSION_STATUS_CLOSED, SESSION_STATUS_CONFIRMED}

# Trạng thái điểm danh
ATTENDANCE_STATUS_PRESENT = "PRESENT"
ATTENDANCE_STATUS_ABSENT = "ABSENT"

# Nguồn điểm danh
ATTENDANCE_SOURCE_FACE = "FACE"
ATTENDANCE_SOURCE_MANUAL = "MANUAL"

# 6 nguyên nhân điểm danh thủ công (BR-17)
MANUAL_REASON_RECOGNITION_FAILED = "RECOGNITION_FAILED"
MANUAL_REASON_LIVENESS_FAILED = "LIVENESS_FAILED"
MANUAL_REASON_CAMERA_ERROR = "CAMERA_ERROR"
MANUAL_REASON_NO_FACE_PROFILE = "NO_FACE_PROFILE"
MANUAL_REASON_PROFILE_DISABLED = "PROFILE_DISABLED"
MANUAL_REASON_MANUAL_CHOICE = "MANUAL_CHOICE"

VALID_MANUAL_REASONS = {
    MANUAL_REASON_RECOGNITION_FAILED,
    MANUAL_REASON_LIVENESS_FAILED,
    MANUAL_REASON_CAMERA_ERROR,
    MANUAL_REASON_NO_FACE_PROFILE,
    MANUAL_REASON_PROFILE_DISABLED,
    MANUAL_REASON_MANUAL_CHOICE,
}


class CheckinSession(Base):
    """Bảng phiên check-in của sự kiện (mỗi sự kiện duy nhất 1 phiên, BR-10)."""

    __tablename__ = "checkin_sessions"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    event_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("events.id"),
        unique=True,
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=SESSION_STATUS_OPEN,
    )
    opened_by_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id"),
        nullable=False,
    )
    opened_by_name: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    opened_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )
    closed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    confirmed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    event = relationship("Event", foreign_keys=[event_id])
    opened_by = relationship("User", foreign_keys=[opened_by_id])
    records = relationship("AttendanceRecord", back_populates="session", cascade="all, delete-orphan")


class AttendanceRecord(Base):
    """Bảng lưu kết quả điểm danh của người tham gia trong phiên check-in."""

    __tablename__ = "attendance_records"
    __table_args__ = (
        UniqueConstraint("session_id", "participant_id", name="uq_attendance_session_participant"),
    )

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
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default=ATTENDANCE_STATUS_ABSENT,
    )
    source: Mapped[Optional[str]] = mapped_column(
        String(20),
        nullable=True,
    )
    manual_reason: Mapped[Optional[str]] = mapped_column(
        String(50),
        nullable=True,
    )
    reason_note: Mapped[Optional[str]] = mapped_column(
        String(300),
        nullable=True,
    )
    similarity_score: Mapped[Optional[float]] = mapped_column(
        Float,
        nullable=True,
    )
    liveness_passed: Mapped[Optional[bool]] = mapped_column(
        Boolean,
        nullable=True,
    )
    recorded_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    has_corrections: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
    )
    identity_verified: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
    )

    session = relationship("CheckinSession", back_populates="records")
    participant = relationship("User", foreign_keys=[participant_id])
