"""Models cho Hồ sơ khuôn mặt, Lịch sử đồng ý và Hàng chờ xác minh (Chức năng 10)."""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, LargeBinary, String
from sqlalchemy.orm import Mapped, deferred, mapped_column, relationship

from app.core.time import utcnow
from app.db.base import Base

# Trạng thái hồ sơ khuôn mặt
FACE_PROFILE_NOT_ENROLLED = "NOT_ENROLLED"
FACE_PROFILE_ACTIVE = "ACTIVE"
FACE_PROFILE_PENDING_VERIFICATION = "PENDING_VERIFICATION"
FACE_PROFILE_DISABLED = "DISABLED"
FACE_PROFILE_REPLACED = "REPLACED"

VALID_FACE_PROFILE_STATUSES = {
    FACE_PROFILE_NOT_ENROLLED,
    FACE_PROFILE_ACTIVE,
    FACE_PROFILE_PENDING_VERIFICATION,
    FACE_PROFILE_DISABLED,
    FACE_PROFILE_REPLACED,
}

# Phương thức thu thập
FACE_METHOD_UPLOAD = "UPLOAD"
FACE_METHOD_LIVE = "LIVE"

# Lý do chờ xác minh
VERIFICATION_REASON_UPLOAD = "UPLOAD"
VERIFICATION_REASON_DUPLICATE = "DUPLICATE"
# Khách tự đăng ký qua biểu mẫu (docs/05 v0.2): chưa ai xác minh danh tính -> đối chiếu giấy tờ tại sự kiện.
VERIFICATION_REASON_GUEST = "GUEST"
# Hồ sơ đang ACTIVE mà gửi lại một khuôn mặt KHÁC HẲN mặt cũ (31/10/2026, B1): không thay ngay — chặn kiểu "cho mượn
# tài khoản rồi đổi sang mặt người khác". Chỉ ca bất thường mới phải đối chiếu tại sự kiện (BR-36).
VERIFICATION_REASON_FACE_CHANGED = "FACE_CHANGED"


class FaceProfile(Base):
    """Hồ sơ khuôn mặt của người tham gia (mỗi người tối đa một dòng)."""

    __tablename__ = "face_profiles"

    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    status: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default=FACE_PROFILE_NOT_ENROLLED,
        index=True,
    )
    method: Mapped[Optional[str]] = mapped_column(
        String(20),
        nullable=True,
    )
    # 128 số float32 = 512 byte. Dùng deferred() để các câu truy vấn thông thường không kéo cột nặng này lên
    embedding: Mapped[Optional[bytes]] = deferred(
        mapped_column(LargeBinary, nullable=True)
    )
    # Mô hình đã tạo ra `embedding` (M7: "SFACE" | "MOBILEFACENET"). Vector hai mô hình khác không gian — so khớp,
    # kiểm trùng, khóa đổi mặt chỉ dùng hồ sơ cùng mô hình đang chạy. Hồ sơ có trước M7 đều là SFACE.
    embedding_model: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="SFACE",
        server_default="SFACE",
    )
    version: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )
    has_consent: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )
    updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    user: Mapped["User"] = relationship("User", back_populates="face_profile")  # noqa: F821
    verification: Mapped[Optional["FaceVerification"]] = relationship(
        "FaceVerification",
        primaryjoin="FaceProfile.user_id == FaceVerification.user_id",
        foreign_keys="FaceVerification.user_id",
        back_populates="face_profile",
        uselist=False,
        cascade="all, delete-orphan",
        overlaps="user,face_profile",
    )


class FaceConsent(Base):
    """Bằng chứng người dùng đã đồng ý chính sách khuôn mặt (chỉ thêm, không sửa - BR-23)."""

    __tablename__ = "face_consents"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )
    method: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )
    accepted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )

    user: Mapped["User"] = relationship("User")  # noqa: F821


class FaceVerification(Base):
    """Danh sách chờ xác minh của quản trị viên (mỗi người tối đa một dòng)."""

    __tablename__ = "face_verifications"

    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    reason: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
    )
    method: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )
    matched_user_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    similarity: Mapped[Optional[float]] = mapped_column(
        Float,
        nullable=True,
    )

    user: Mapped["User"] = relationship("User", foreign_keys=[user_id], overlaps="verification,face_profile")  # noqa: F821
    matched_user: Mapped[Optional["User"]] = relationship("User", foreign_keys=[matched_user_id])  # noqa: F821
    face_profile: Mapped[Optional["FaceProfile"]] = relationship(
        "FaceProfile",
        primaryjoin="FaceVerification.user_id == FaceProfile.user_id",
        foreign_keys="FaceVerification.user_id",
        back_populates="verification",
        overlaps="user,verification",
    )


# Mục đích thử thách
CHALLENGE_PURPOSE_ENROLL = "ENROLL"
CHALLENGE_PURPOSE_CHECKIN = "CHECKIN"
VALID_CHALLENGE_PURPOSES = {CHALLENGE_PURPOSE_ENROLL, CHALLENGE_PURPOSE_CHECKIN}

# Loại thử thách
CHALLENGE_TYPE_BLINK = "BLINK"
CHALLENGE_TYPE_TURN_LEFT = "TURN_LEFT"
CHALLENGE_TYPE_TURN_RIGHT = "TURN_RIGHT"
VALID_CHALLENGE_TYPES = {
    CHALLENGE_TYPE_BLINK,
    CHALLENGE_TYPE_TURN_LEFT,
    CHALLENGE_TYPE_TURN_RIGHT,
}


class FaceChallenge(Base):
    """Thử thách chống giả mạo (dùng chung cho Đăng ký khuôn mặt và Check-in)."""

    __tablename__ = "face_challenges"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    purpose: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    session_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("checkin_sessions.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    type: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )
    # Hướng của trạm đã mở thử thách check-in (IN / OUT, docs/09). NULL với thử thách ENROLL và thử thách cũ (= IN).
    # Pha 2 đọc hướng ở ĐÂY chứ không ở request: không đổi được hướng giữa chừng thử thách.
    direction: Mapped[Optional[str]] = mapped_column(String(3), nullable=True)
    # Đặc trưng của khung hình đầu tiên, dùng để kiểm "vẫn đúng người" ở mọi khung sau
    sample_embedding: Mapped[Optional[bytes]] = deferred(
        mapped_column(LargeBinary, nullable=True)
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    used_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )

    user: Mapped["User"] = relationship("User")  # noqa: F821
    session: Mapped[Optional["CheckinSession"]] = relationship("CheckinSession")  # noqa: F821


class LivenessToken(Base):
    """Vé đã qua thử thách chống giả mạo, dùng một lần để gửi ảnh."""

    __tablename__ = "liveness_tokens"

    token_hash: Mapped[str] = mapped_column(
        String(64),
        primary_key=True,
    )
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # Đặc trưng để kiểm ảnh chụp gửi lên đúng là người vừa qua thử thách
    sample_embedding: Mapped[Optional[bytes]] = deferred(
        mapped_column(LargeBinary, nullable=True)
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    used_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )

    user: Mapped["User"] = relationship("User")  # noqa: F821

