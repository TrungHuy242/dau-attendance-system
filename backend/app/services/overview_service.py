"""Số liệu tổng quan cho quản trị viên (MH-10, GET /admin/overview).

Hiện chỉ có số người tham gia là đếm thật. Các số về sự kiện, phiên check-in, hồ sơ khuôn mặt và
tỷ lệ thủ công TRẢ 0 vì bảng tương ứng CHƯA CÓ — cập nhật ở chức năng 5 (sự kiện), 7 (phiên),
8 (hồ sơ khuôn mặt), 11-12 (kết quả, thống kê). Không bịa số.
"""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.time import utcnow
from app.models.event import Event
from app.models.user import ROLE_PARTICIPANT, User
from app.schemas.overview import AdminOverviewResponse


def get_overview(db: Session) -> AdminOverviewResponse:
    now = utcnow()
    so_nguoi_tham_gia = db.scalar(
        select(func.count()).select_from(User).where(User.roles.contains([ROLE_PARTICIPANT]))
    ) or 0
    event_count = db.scalar(
        select(func.count()).select_from(Event).where(Event.published_at.is_not(None))
    ) or 0
    upcoming_event_count = db.scalar(
        select(func.count()).select_from(Event).where(
            Event.published_at.is_not(None),
            Event.starts_at > now,
        )
    ) or 0
    return AdminOverviewResponse(
        event_count=event_count,
        upcoming_event_count=upcoming_event_count,
        participant_count=so_nguoi_tham_gia,
        face_profile_active_count=0,
        face_profile_active_percent=0,
        face_profile_pending_verification_count=0,
        open_session_count=0,
        manual_rate_percent=0,
        total_participations=0,
        manual_participations=0,
        generated_at=now,
    )
