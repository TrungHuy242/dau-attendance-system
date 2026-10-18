"""Số liệu tổng quan cho quản trị viên (MH-10, GET /admin/overview).

Hiện chỉ có số người tham gia là đếm thật. Các số về sự kiện, phiên check-in, hồ sơ khuôn mặt và
tỷ lệ thủ công TRẢ 0 vì bảng tương ứng CHƯA CÓ — cập nhật ở chức năng 5 (sự kiện), 7 (phiên),
8 (hồ sơ khuôn mặt), 11-12 (kết quả, thống kê). Không bịa số.
"""

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.time import utcnow
from app.models.event import Event
from app.models.face_profile import (
    FACE_PROFILE_ACTIVE,
    FACE_PROFILE_PENDING_VERIFICATION,
    FaceProfile,
)
from app.models.session import (
    ATTENDANCE_SOURCE_MANUAL,
    ATTENDANCE_STATUS_PRESENT,
    AttendanceRecord,
    CheckinSession,
    SESSION_STATUS_CONFIRMED,
    SESSION_STATUS_OPEN,
)
from app.models.user import ROLE_PARTICIPANT, User
from app.schemas.overview import AdminOverviewResponse
from app.services.session_service import tu_dong_dong_phien


def get_overview(db: Session) -> AdminOverviewResponse:
    now = utcnow()

    # Tự động đóng các phiên OPEN đã quá giờ kết thúc trước khi đếm (Mục 7)
    open_sessions = (
        db.query(CheckinSession)
        .options(joinedload(CheckinSession.event))
        .filter(CheckinSession.status == SESSION_STATUS_OPEN)
        .all()
    )
    for s in open_sessions:
        tu_dong_dong_phien(db, s)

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

    open_session_count = db.scalar(
        select(func.count()).select_from(CheckinSession).where(CheckinSession.status == SESSION_STATUS_OPEN)
    ) or 0

    total_participations = db.scalar(
        select(func.count())
        .select_from(AttendanceRecord)
        .join(CheckinSession, AttendanceRecord.session_id == CheckinSession.id)
        .where(CheckinSession.status == SESSION_STATUS_CONFIRMED, AttendanceRecord.status == ATTENDANCE_STATUS_PRESENT)
    ) or 0

    manual_participations = db.scalar(
        select(func.count())
        .select_from(AttendanceRecord)
        .join(CheckinSession, AttendanceRecord.session_id == CheckinSession.id)
        .where(
            CheckinSession.status == SESSION_STATUS_CONFIRMED,
            AttendanceRecord.status == ATTENDANCE_STATUS_PRESENT,
            AttendanceRecord.source == ATTENDANCE_SOURCE_MANUAL,
        )
    ) or 0

    if total_participations > 0:
        manual_rate_percent = round((manual_participations / total_participations) * 100, 1)
    else:
        manual_rate_percent = 0.0

    # Đếm số lượng hồ sơ khuôn mặt thật (Chức năng 10)
    face_profile_active_count = db.scalar(
        select(func.count()).select_from(FaceProfile).where(FaceProfile.status == FACE_PROFILE_ACTIVE)
    ) or 0

    face_profile_pending_verification_count = db.scalar(
        select(func.count()).select_from(FaceProfile).where(FaceProfile.status == FACE_PROFILE_PENDING_VERIFICATION)
    ) or 0

    if so_nguoi_tham_gia > 0:
        face_profile_active_percent = round((face_profile_active_count / so_nguoi_tham_gia) * 100, 1)
    else:
        face_profile_active_percent = 0.0

    return AdminOverviewResponse(
        event_count=event_count,
        upcoming_event_count=upcoming_event_count,
        participant_count=so_nguoi_tham_gia,
        face_profile_active_count=face_profile_active_count,
        face_profile_active_percent=face_profile_active_percent,
        face_profile_pending_verification_count=face_profile_pending_verification_count,
        open_session_count=open_session_count,
        manual_rate_percent=manual_rate_percent,
        total_participations=total_participations,
        manual_participations=manual_participations,
        generated_at=now,
    )
