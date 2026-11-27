"""Trạm camera của phiên check-in (docs/09 mục 3, BR-70..BR-73).

Một trạm = một thiết bị (thường là điện thoại) chạy màn nhận diện cho MỘT phiên, MỘT hướng (VÀO / RA).
Ghép bằng mã QR dùng một lần, không đăng nhập: CSDL chỉ giữ BẢN BĂM của mã ghép và mã trạm.
"""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utcnow
from app.db.base import Base

# Trạng thái hiển thị — TÍNH RA từ các cột thời gian, không lưu.
STATION_STATUS_WAITING = "WAITING"  # chưa quét mã, mã còn hạn
STATION_STATUS_EXPIRED = "EXPIRED"  # chưa quét mà mã hết hạn
STATION_STATUS_ACTIVE = "ACTIVE"  # đã ghép, chưa gỡ
STATION_STATUS_REVOKED = "REVOKED"  # người quản lý đã gỡ


class CheckinStation(Base):
    """Bảng trạm camera của phiên check-in."""

    __tablename__ = "checkin_stations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("checkin_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    direction: Mapped[str] = mapped_column(String(3), nullable=False)
    label: Mapped[str] = mapped_column(String(60), nullable=False)
    # Bản băm SHA-256 của mã ghép (dùng một lần) và mã trạm. NULL sau khi đã dùng / trước khi cấp.
    pair_code_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, unique=True)
    pair_expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    token_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, unique=True)
    created_by_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), nullable=False)
    created_by_name: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    paired_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_seen_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    session = relationship("CheckinSession")


def trang_thai_tram(st: CheckinStation, now: datetime) -> str:
    """Trạng thái hiển thị của trạm, tính từ các mốc thời gian."""
    if st.revoked_at is not None:
        return STATION_STATUS_REVOKED
    if st.paired_at is not None:
        return STATION_STATUS_ACTIVE
    return STATION_STATUS_WAITING if now <= st.pair_expires_at else STATION_STATUS_EXPIRED
