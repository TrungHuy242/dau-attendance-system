"""Model mã xác nhận email (bảng email_verification_codes)."""

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utcnow
from app.db.base import Base


class EmailVerificationCode(Base):
    """Bảng lưu mã xác nhận email đã băm và theo dõi số lần nhập sai."""

    __tablename__ = "email_verification_codes"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        # Mỗi người tối đa MỘT mã còn hiệu lực — database tự chặn, kể cả khi hai yêu cầu gửi lại chạy cùng lúc.
        unique=True,
        index=True,
        nullable=False,
    )
    # Mã 6 số đã được băm (tuyệt đối không lưu mã thô trong database)
    code_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    failed_attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
    )

    # Quan hệ ORM với bảng users
    user = relationship("User", backref="verification_codes")
