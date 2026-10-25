"""Model yêu cầu đăng ký qua link / QR đang chờ xác nhận email (bảng registration_requests, docs/05).

Một dòng = một lần gửi biểu mẫu. CHƯA tạo tài khoản, CHƯA ghi đăng ký cho tới khi người gửi nhập đúng mã
gửi về email (BR-38) — nhờ vậy không ai đăng ký hộ hay giả danh người khác bằng email của họ được.
Mã chỉ lưu dạng băm, giống bảng email_verification_codes.
"""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.time import utcnow
from app.db.base import Base


class RegistrationRequest(Base):
    """Yêu cầu đăng ký sự kiện từ biểu mẫu công khai, chờ nhập mã xác nhận."""

    __tablename__ = "registration_requests"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    event_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("events.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    email: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    organization: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)

    code_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    failed_attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    # Địa chỉ IP người gửi — chỉ để giới hạn số yêu cầu (chống spam thư), không hiện ở đâu.
    client_ip: Mapped[str] = mapped_column(String(45), index=True, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
