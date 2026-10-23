"""Service tự động dọn dẹp dữ liệu khuôn mặt hết hạn lưu trữ (BR-29, UC-24).

Lưu ý về Nhật ký thao tác (Audit Log):
Lệnh chạy định kỳ của hệ thống không ghi vào bảng `audit_logs`, vì bảng này
và giao diện frontend ràng buộc `actor_role` chỉ nhận ADMIN / ORGANIZER / PARTICIPANT
(đại diện cho người dùng thật thực hiện thao tác). Kết quả dọn dẹp được ghi lại
qua log của tiến trình thực thi lệnh (stdout/stderr).
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import List

from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.time import lui_thang
from app.models.event import Event
from app.models.face_profile import FaceChallenge, FaceConsent, FaceProfile, LivenessToken
from app.models.registration import Registration
from app.models.session import ATTENDANCE_STATUS_PRESENT, AttendanceRecord
from app.services.face_profile_service import xoa_dac_trung


@dataclass
class KetQuaDon:
    so_ho_so: int
    user_ids: List[str]
    so_thu_thach: int
    so_ve: int
    moc_cat: datetime
    dry_run: bool


def don_ho_so_het_han(
    db: Session,
    now: datetime,
    dry_run: bool = False,
) -> KetQuaDon:
    """Tự động dọn dẹp dữ liệu khuôn mặt sau thời gian không tham gia (mặc định 12 tháng).

    Tham số `now` được truyền vào từ bên ngoài (không gọi `utcnow()` trực tiếp) để
    phục vụ kiểm thử và mô phỏng thời gian.
    """
    moc_cat = lui_thang(now, settings.FACE_RETENTION_MONTHS)
    moc_sinh_trac_tam = now - timedelta(days=1)

    # Subquery 1: recorded_at lớn nhất của các dòng attendance_records có status = PRESENT
    subq_max_recorded = (
        select(func.max(AttendanceRecord.recorded_at))
        .where(
            AttendanceRecord.participant_id == FaceProfile.user_id,
            AttendanceRecord.status == ATTENDANCE_STATUS_PRESENT,
        )
        .scalar_subquery()
    )

    # Subquery 2: accepted_at lớn nhất trong face_consents
    subq_max_accepted = (
        select(func.max(FaceConsent.accepted_at))
        .where(FaceConsent.user_id == FaceProfile.user_id)
        .scalar_subquery()
    )

    # Điều kiện mốc hoạt động cuối < moc_cat:
    # 1. Nếu có ít nhất một trong max_recorded hoặc max_accepted:
    #    Tất cả các mốc có giá trị đều phải < moc_cat (tức mốc lớn nhất < moc_cat).
    # 2. Nếu cả hai đều NULL (dữ liệu cũ):
    #    Dùng face_profiles.updated_at (NULL hoặc < moc_cat coi như quá hạn).
    case_co_hoat_dong = and_(
        or_(subq_max_recorded.isnot(None), subq_max_accepted.isnot(None)),
        or_(subq_max_recorded.is_(None), subq_max_recorded < moc_cat),
        or_(subq_max_accepted.is_(None), subq_max_accepted < moc_cat),
    )
    case_khong_co_gi = and_(
        subq_max_recorded.is_(None),
        subq_max_accepted.is_(None),
        or_(FaceProfile.updated_at.is_(None), FaceProfile.updated_at < moc_cat),
    )
    dieu_kien_het_han = or_(case_co_hoat_dong, case_khong_co_gi)

    # Điều kiện không có sự kiện sắp tới hoặc đang diễn ra (trạng thái khác ENDED):
    # Một sự kiện là ENDED khi đã công bố (published_at IS NOT NULL) và đã kết thúc (ends_at <= now).
    # Sự kiện có trạng thái khác ENDED khi: published_at IS NULL (bản nháp) hoặc ends_at > now (sắp tới / đang diễn ra).
    su_kien_khac_ended = or_(
        Event.published_at.is_(None),
        Event.ends_at > now,
    )
    su_kien_sap_toi_subq = (
        select(1)
        .select_from(Registration)
        .join(Event, Registration.event_id == Event.id)
        .where(
            Registration.participant_id == FaceProfile.user_id,
            su_kien_khac_ended,
        )
    )
    dieu_kien_khong_co_su_kien_sap_toi = ~exists(su_kien_sap_toi_subq)

    # Lấy danh sách hồ sơ thỏa mãn cả 3 điều kiện. Không cần nạp cột embedding lên:
    # lọc IS NOT NULL chạy ở CSDL, còn gán None thì không cần biết giá trị cũ.
    query = (
        select(FaceProfile)
        .where(
            FaceProfile.embedding.isnot(None),
            dieu_kien_het_han,
            dieu_kien_khong_co_su_kien_sap_toi,
        )
    )

    try:
        profiles_to_delete = db.execute(query).scalars().all()
        user_ids = [p.user_id for p in profiles_to_delete]
        so_ho_so = len(user_ids)

        if dry_run:
            so_thu_thach = (
                db.query(func.count(FaceChallenge.id))
                .filter(FaceChallenge.expires_at < moc_sinh_trac_tam)
                .scalar()
                or 0
            )
            so_ve = (
                db.query(func.count(LivenessToken.token_hash))
                .filter(LivenessToken.expires_at < moc_sinh_trac_tam)
                .scalar()
                or 0
            )
        else:
            for p in profiles_to_delete:
                xoa_dac_trung(db, p, now, giu_disabled=True)

            so_thu_thach = (
                db.query(FaceChallenge)
                .filter(FaceChallenge.expires_at < moc_sinh_trac_tam)
                .delete(synchronize_session=False)
            )
            so_ve = (
                db.query(LivenessToken)
                .filter(LivenessToken.expires_at < moc_sinh_trac_tam)
                .delete(synchronize_session=False)
            )
            db.commit()

        return KetQuaDon(
            so_ho_so=so_ho_so,
            user_ids=user_ids,
            so_thu_thach=so_thu_thach,
            so_ve=so_ve,
            moc_cat=moc_cat,
            dry_run=dry_run,
        )
    except Exception:
        db.rollback()
        raise
