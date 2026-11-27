"""Service tự động dọn dẹp danh sách khách mời (BR-57) và câu trả lời biểu mẫu đăng ký (BR-86) hết hạn lưu trữ."""

from dataclasses import dataclass
from datetime import datetime
from typing import List

from sqlalchemy import func, null
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.time import lui_thang
from app.models.event import Event
from app.models.event_invitation import EventInvitation
from app.models.registration import Registration


@dataclass
class KetQuaDonKhachMoi:
    so_dong: int
    event_ids: List[str]
    moc_cat: datetime
    dry_run: bool


def don_khach_moi_het_han(
    db: Session,
    now: datetime,
    dry_run: bool = False,
) -> KetQuaDonKhachMoi:
    """Tự động dọn dẹp khách mời của sự kiện kết thúc trước 12 tháng (BR-57).

    Xóa khách mời của sự kiện có ends_at trước lui_thang(now, INVITATION_RETENTION_MONTHS).
    Trả số dòng và danh sách id sự kiện.
    """
    moc_cat = lui_thang(now, settings.INVITATION_RETENTION_MONTHS)

    query = (
        db.query(EventInvitation)
        .join(Event, Event.id == EventInvitation.event_id)
        .filter(Event.ends_at < moc_cat)
    )
    invitations = query.all()
    so_dong = len(invitations)
    event_ids = sorted(list({inv.event_id for inv in invitations}))

    if not dry_run and so_dong > 0:
        for inv in invitations:
            db.delete(inv)
        db.commit()

    return KetQuaDonKhachMoi(
        so_dong=so_dong,
        event_ids=event_ids,
        moc_cat=moc_cat,
        dry_run=dry_run,
    )



@dataclass
class KetQuaDonCauTraLoi:
    so_luot: int
    event_ids: List[str]
    moc_cat: datetime
    dry_run: bool


def don_cau_tra_loi_het_han(
    db: Session,
    now: datetime,
    dry_run: bool = False,
) -> KetQuaDonCauTraLoi:
    """BR-86 (docs/09 mục 4.3): câu trả lời biểu mẫu đăng ký xóa cùng thời hạn lưu khách mời.

    Đặt `registrations.form_answers = NULL` cho lượt đăng ký của sự kiện kết thúc trước
    lui_thang(now, INVITATION_RETENTION_MONTHS). Giữ lượt đăng ký (cần cho kết quả điểm danh); cấu hình biểu mẫu của
    sự kiện (`events.registration_form`) không phải dữ liệu cá nhân nên giữ.
    """
    moc_cat = lui_thang(now, settings.INVITATION_RETENTION_MONTHS)
    luot = (
        db.query(Registration)
        .join(Event, Event.id == Registration.event_id)
        # JSONB: gán None trong Python có thể đã lưu thành JSON `null` (không phải SQL NULL) -> loại cả hai.
        .filter(
            Event.ends_at < moc_cat,
            Registration.form_answers.isnot(None),
            func.jsonb_typeof(Registration.form_answers) != "null",
        )
        .all()
    )
    event_ids = sorted({r.event_id for r in luot})
    if not dry_run and luot:
        for r in luot:
            r.form_answers = null()  # SQL NULL thật, không phải JSON null
        db.commit()
    return KetQuaDonCauTraLoi(so_luot=len(luot), event_ids=event_ids, moc_cat=moc_cat, dry_run=dry_run)
