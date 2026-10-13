"""Quy ước thời gian của toàn backend: LƯU theo UTC, TRẢ RA dạng ISO 8601 có múi giờ.

Frontend kiểm thời gian bằng `z.iso.datetime({ offset: true })` — chuỗi không có múi giờ bị từ chối.
"""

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
