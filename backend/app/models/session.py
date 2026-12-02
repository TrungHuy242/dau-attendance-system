"""Models cho Phiên check-in và Bản ghi điểm danh (Chức năng 7)."""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, String, Text, UniqueConstraint, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.config import settings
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

# Có THỨ TỰ (khớp MANUAL_REASON ở frontend): báo cáo trả manualByReason đủ 6 khóa theo đúng thứ tự này.
ALL_MANUAL_REASONS = (
    MANUAL_REASON_RECOGNITION_FAILED,
    MANUAL_REASON_LIVENESS_FAILED,
    MANUAL_REASON_CAMERA_ERROR,
    MANUAL_REASON_NO_FACE_PROFILE,
    MANUAL_REASON_PROFILE_DISABLED,
    MANUAL_REASON_MANUAL_CHOICE,
)
VALID_MANUAL_REASONS = set(ALL_MANUAL_REASONS)

# 3 nguyên nhân sửa bản ghi nhận diện khuôn mặt (BR-19)
FACE_CORRECTION_MISIDENTIFIED = "MISIDENTIFIED"
FACE_CORRECTION_LEFT_AFTER_CHECKIN = "LEFT_AFTER_CHECKIN"
FACE_CORRECTION_OTHER = "OTHER"

VALID_FACE_CORRECTIONS = {
    FACE_CORRECTION_MISIDENTIFIED,
    FACE_CORRECTION_LEFT_AFTER_CHECKIN,
    FACE_CORRECTION_OTHER,
}

# Ra / vào (docs/09 mục 2). Lượt VÀO đầu tiên là chính `attendance_records.recorded_at` (giữ nguyên mọi chỗ đang
# ghi có mặt); bảng `attendance_movements` chỉ chứa các lượt SAU đó: RA, VÀO LẠI, RA...
MOVEMENT_DIRECTION_IN = "IN"
MOVEMENT_DIRECTION_OUT = "OUT"
VALID_MOVEMENT_DIRECTIONS = {MOVEMENT_DIRECTION_IN, MOVEMENT_DIRECTION_OUT}

# Chế độ chống giả mạo của MỘT cửa (docs/09 mục 3.4–3.5, BR-74, BR-77):
# PASSIVE = mô hình thụ động, đi qua là nhận nhưng chặn ảnh in / màn hình; ACTION = thử thách động tác; OFF = tắt.
LIVENESS_MODE_PASSIVE = "PASSIVE"
LIVENESS_MODE_ACTION = "ACTION"
LIVENESS_MODE_OFF = "OFF"
VALID_LIVENESS_MODES = {LIVENESS_MODE_PASSIVE, LIVENESS_MODE_ACTION, LIVENESS_MODE_OFF}

# BR-63: nguyên nhân của lượt ra / vào lại thủ công = 6 nguyên nhân cũ + "Quên check-out". Để riêng, KHÔNG thêm vào
# ALL_MANUAL_REASONS: báo cáo manualByReason (NFR-01) đếm đúng 6 khóa của lượt check-in.
MOVEMENT_REASON_FORGOT_CHECKOUT = "FORGOT_CHECKOUT"
VALID_MOVEMENT_MANUAL_REASONS = VALID_MANUAL_REASONS | {MOVEMENT_REASON_FORGOT_CHECKOUT}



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
    # Chống giả mạo theo TỪNG CỬA (docs/09 mục 3.4–3.5, BR-74, BR-77): PASSIVE | ACTION | OFF. Chỉ Trưởng ban đổi;
    # gửi khuôn mặt (MH-31) luôn có thử thách. Phiên mới lấy theo DEFAULT_LIVENESS_MODE (mặc định PASSIVE).
    liveness_mode_in: Mapped[str] = mapped_column(
        String(10), nullable=False, default=lambda: settings.DEFAULT_LIVENESS_MODE, server_default=LIVENESS_MODE_PASSIVE
    )
    liveness_mode_out: Mapped[str] = mapped_column(
        String(10), nullable=False, default=lambda: settings.DEFAULT_LIVENESS_MODE, server_default=LIVENESS_MODE_PASSIVE
    )
    # Có theo dõi check-out không (docs/09 mục 3.7, BR-79). Tắt (mặc định): phiên CHỈ check-in — không cửa RA, không
    # check-out thủ công, báo cáo không gắn nhãn "Về sớm" / "Không ghi giờ ra". Chỉ Trưởng ban đổi; đã có lượt ra thì
    # không tắt được nữa.
    checkout_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=lambda: settings.DEFAULT_CHECKOUT_ENABLED, server_default=false()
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
    changes = relationship(
        "AttendanceChange",
        back_populates="record",
        cascade="all, delete-orphan",
        order_by="AttendanceChange.changed_at.asc(), AttendanceChange.id.asc()",
    )
    movements = relationship(
        "AttendanceMovement",
        back_populates="record",
        cascade="all, delete-orphan",
        order_by="AttendanceMovement.at.asc(), AttendanceMovement.id.asc()",
    )


class AttendanceMovement(Base):
    """Một lượt đi qua trạm SAU lượt vào đầu tiên (docs/09 BR-60..BR-65): RA, VÀO LẠI, RA...

    Lượt vào đầu tiên không nằm ở đây mà là `attendance_records.recorded_at`, để mọi chỗ đang ghi có mặt (khuôn mặt,
    thủ công, xác minh giấy tờ, sửa sau xác nhận) giữ nguyên.
    """

    __tablename__ = "attendance_movements"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    record_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("attendance_records.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    direction: Mapped[str] = mapped_column(String(3), nullable=False)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    source: Mapped[str] = mapped_column(String(20), nullable=False)
    similarity_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    manual_reason: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    reason_note: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    actor_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    actor_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    # Trạm camera đã ghi lượt này (docs/09 mục 3). NULL = màn check-in của người quản lý hoặc thủ công.
    station_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("checkin_stations.id", ondelete="SET NULL"), nullable=True
    )

    record = relationship("AttendanceRecord", back_populates="movements")


class AttendanceChange(Base):
    """Bảng lưu lịch sử sửa đổi kết quả điểm danh (Chức năng 9 - BR-18, BR-19)."""

    __tablename__ = "attendance_changes"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    record_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("attendance_records.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    field: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )
    old_value: Mapped[Optional[str]] = mapped_column(
        String(255),
        nullable=True,
    )
    new_value: Mapped[Optional[str]] = mapped_column(
        String(255),
        nullable=True,
    )
    reason: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )
    face_correction_kind: Mapped[Optional[str]] = mapped_column(
        String(50),
        nullable=True,
    )
    changed_by_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id"),
        nullable=False,
    )
    changed_by_name: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )

    record = relationship("AttendanceRecord", back_populates="changes")
    changed_by = relationship("User", foreign_keys=[changed_by_id])

