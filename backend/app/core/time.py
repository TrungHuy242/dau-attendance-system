"""Quy ước thời gian của toàn backend: LƯU theo UTC, TRẢ RA dạng ISO 8601 có múi giờ.

Frontend kiểm thời gian bằng `z.iso.datetime({ offset: true })` — chuỗi không có múi giờ bị từ chối.
"""

import calendar
from datetime import datetime, timezone


def utcnow() -> datetime:
    """Thời điểm hiện tại theo UTC, luôn có múi giờ. Dùng thay cho datetime.now() / datetime.utcnow()."""
    return datetime.now(timezone.utc)


def to_utc(value: datetime) -> datetime:
    """Đưa một thời điểm về UTC. Thời điểm không có múi giờ được coi là đã ở UTC."""
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def iso_utc(value: datetime) -> str:
    """Chuỗi ISO 8601 theo UTC, đuôi `+00:00` (vd. 2026-10-13T08:00:00+00:00). Bỏ phần lẻ giây."""
    return to_utc(value).replace(microsecond=0).isoformat()


def lui_thang(moc: datetime, so_thang: int) -> datetime:
    """Lùi mốc thời gian theo số tháng lịch (không quy đổi 30 hay 365 ngày).

    Nếu ngày vượt quá số ngày của tháng đích thì kẹp về ngày cuối tháng đó.
    Giữ nguyên múi giờ và phần giờ, phút, giây, microsecond của mốc ban đầu.
    """
    if so_thang < 0:
        raise ValueError("so_thang phải lớn hơn hoặc bằng 0.")
    thang_tinh = moc.year * 12 + (moc.month - 1) - so_thang
    nam_moi = thang_tinh // 12
    thang_moi = (thang_tinh % 12) + 1
    _, max_ngay = calendar.monthrange(nam_moi, thang_moi)
    ngay_moi = min(moc.day, max_ngay)
    return moc.replace(year=nam_moi, month=thang_moi, day=ngay_moi)

