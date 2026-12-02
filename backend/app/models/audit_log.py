"""Model Nhật ký thao tác (bảng audit_logs) và các hằng số hành động."""

import uuid
from datetime import datetime
from typing import List, Optional

from sqlalchemy import DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.time import utcnow
from app.db.base import Base
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT

# Các hành động quản trị tài khoản (Chức năng 4)
ACTION_USER_CREATE = "USER_CREATE"
ACTION_USER_UPDATE = "USER_UPDATE"
ACTION_USER_LOCK = "USER_LOCK"
ACTION_USER_UNLOCK = "USER_UNLOCK"
ACTION_USER_RESET_PASSWORD = "USER_RESET_PASSWORD"
ACTION_USER_GRANT_ORGANIZER = "USER_GRANT_ORGANIZER"
ACTION_USER_REVOKE_ORGANIZER = "USER_REVOKE_ORGANIZER"

# Các hành động quản trị sự kiện (Chức năng 5)
ACTION_EVENT_CREATE = "EVENT_CREATE"
ACTION_EVENT_UPDATE = "EVENT_UPDATE"
ACTION_EVENT_PUBLISH = "EVENT_PUBLISH"
ACTION_EVENT_ORGANIZER_CHANGE = "EVENT_ORGANIZER_CHANGE"
# Xóa sự kiện — CHỈ bản nháp (docs/04 mục 5.1); hủy sự kiện đã công bố là [WON'T].
ACTION_EVENT_DELETE = "EVENT_DELETE"

# Các hành động quản lý ban tổ chức sự kiện (bổ sung 12/11/2026, docs/08 mục 7)
ACTION_EVENT_MEMBER_ADD = "EVENT_MEMBER_ADD"
ACTION_EVENT_MEMBER_UPDATE = "EVENT_MEMBER_UPDATE"
ACTION_EVENT_MEMBER_REMOVE = "EVENT_MEMBER_REMOVE"

# Các hành động quản lý quà tặng sự kiện (bổ sung docs/08 mục 7)
ACTION_GIFT_GIVE = "GIFT_GIVE"
ACTION_GIFT_REVOKE = "GIFT_REVOKE"

# Các hành động liên hệ và đồng ý email (bổ sung docs/08 mục 7)
ACTION_CONTACT_EXPORT = "CONTACT_EXPORT"
ACTION_CONTACT_CONSENT_WITHDRAW = "CONTACT_CONSENT_WITHDRAW"

# Các hành động phiên check-in và điểm danh (Chức năng 7 & 9)
ACTION_SESSION_OPEN = "SESSION_OPEN"
ACTION_SESSION_CLOSE = "SESSION_CLOSE"
ACTION_SESSION_CONFIRM = "SESSION_CONFIRM"
# Bật / tắt chống giả mạo của một cửa (docs/09 BR-74)
ACTION_SESSION_LIVENESS = "SESSION_LIVENESS_CHANGE"
# Bật / tắt theo dõi check-out của phiên (docs/09 BR-79)
ACTION_SESSION_CHECKOUT = "SESSION_CHECKOUT_CHANGE"
ACTION_ATTENDANCE_MANUAL = "ATTENDANCE_MANUAL"
ACTION_ATTENDANCE_UPDATE = "ATTENDANCE_UPDATE"
# Check-out / vào lại thủ công (docs/09 BR-63)
ACTION_ATTENDANCE_MOVEMENT_MANUAL = "ATTENDANCE_MOVEMENT_MANUAL"
# Thêm / xóa lượt ra / vào SAU khi phiên đã xác nhận (docs/09 BR-67)
ACTION_ATTENDANCE_MOVEMENT_EDIT = "ATTENDANCE_MOVEMENT_EDIT"
# Trạm camera ghép bằng mã QR (docs/09 BR-70..BR-73)
ACTION_STATION_CREATE = "STATION_CREATE"
ACTION_STATION_REVOKE = "STATION_REVOKE"

# Các hành động quản lý hồ sơ khuôn mặt (Chức năng 10)
ACTION_FACE_PROFILE_SELF_DELETE = "FACE_PROFILE_SELF_DELETE"
ACTION_FACE_PROFILE_DISABLE = "FACE_PROFILE_DISABLE"
ACTION_FACE_PROFILE_DELETE = "FACE_PROFILE_DELETE"

# Các hành động xác minh giấy tờ tại sự kiện (Chức năng 13 - BR-36)
ACTION_FACE_VERIFY_MATCH = "FACE_VERIFY_MATCH"
ACTION_FACE_VERIFY_MISMATCH = "FACE_VERIFY_MISMATCH"
# Xác nhận đúng người một ca TRÙNG hồ sơ -> hồ sơ của tài khoản bị trùng về "Chờ xác minh" (cùng một khuôn mặt
# không được ACTIVE ở hai tài khoản).
ACTION_FACE_DUPLICATE_FLAG = "FACE_DUPLICATE_FLAG"

# Hành động báo cáo và xuất danh sách (Chức năng 14)
ACTION_REPORT_EXPORT = "REPORT_EXPORT"


TARGET_TYPE_USER = "User"
TARGET_TYPE_EVENT = "Event"
TARGET_TYPE_SESSION = "Session"
TARGET_TYPE_ATTENDANCE = "AttendanceRecord"
TARGET_TYPE_FACE_PROFILE = "FaceProfile"
TARGET_TYPE_STATION = "CheckinStation"


def get_highest_role(roles: List[str]) -> str:
    """Xác định vai trò cao nhất theo thứ tự: ADMIN > ORGANIZER > PARTICIPANT."""
    if ROLE_ADMIN in roles:
        return ROLE_ADMIN
    if ROLE_ORGANIZER in roles:
        return ROLE_ORGANIZER
    return ROLE_PARTICIPANT


class AuditLog(Base):
    """Bảng nhật ký ghi lại mọi thao tác quản trị.
    
    Quy tắc đặc thù (BR-31, BR-32):
    - Không đặt khóa ngoại sang bảng users (để nhật ký còn nguyên kể cả khi tài khoản bị xóa).
    - Tên và vai trò của người làm (actor) là ảnh chụp tại thời điểm đó.
    - Bảng này là append-only, có trigger PostgreSQL chặn UPDATE và DELETE.
    """

    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    actor_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    actor_name: Mapped[str] = mapped_column(String(255), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(50), nullable=False, index=True)

    action: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    target_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    target_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    target_label: Mapped[str] = mapped_column(String(255), nullable=False)

    reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        nullable=False,
        index=True,
    )
