"""Service tự động dọn dẹp danh sách khách mời hết hạn lưu trữ (BR-57)."""

from dataclasses import dataclass
from datetime import datetime
from typing import List

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.time import lui_thang
from app.models.event import Event
from app.models.event_invitation import EventInvitation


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

