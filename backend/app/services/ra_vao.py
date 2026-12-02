"""Tính ra / vào của một bản ghi điểm danh (docs/09 mục 2, BR-60..BR-66).

Hàm THUẦN: không đụng CSDL, không đọc đồng hồ (nhận `now`), để test được từng trường hợp biên.

Dòng thời gian của một người = lượt VÀO đầu tiên (`record.recorded_at`) + các lượt trong `attendance_movements`
(RA, VÀO LẠI, RA...). Thời gian có mặt chỉ tính phần nằm trong [starts_at, ends_at] của sự kiện: đến sớm 30 phút để
check-in không làm "có mặt 120%".
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Iterable, List, Optional, Sequence, Tuple

from app.core.config import settings
from app.models.event import Event
from app.models.session import (
    ATTENDANCE_STATUS_PRESENT,
    MOVEMENT_DIRECTION_IN,
    SESSION_STATUS_CLOSED,
    SESSION_STATUS_OPEN,
    AttendanceMovement,
    AttendanceRecord,
)


@dataclass(frozen=True)
class TomTatRaVao:
    """Tóm tắt ra / vào của một người — các trường thêm vào AttendanceRecordResponse."""

    inside: bool = False
    """Lượt cuối là VÀO (đang ở trong hội trường)."""
    last_out_at: Optional[datetime] = None
    """Giờ RA cuối cùng; None nếu đang ở trong hoặc chưa ra lần nào."""
    movement_count: int = 0
    """Số lượt sau lượt vào đầu (RA, VÀO LẠI...)."""
    presence_seconds: int = 0
    presence_estimated: bool = False
    """BR-65: còn ở trong khi phiên đã đóng -> tính tới ends_at, là số ƯỚC TÍNH."""
    early_leave: bool = False
    """BR-64: lượt RA cuối sớm hơn ends_at - EARLY_LEAVE_MINUTES."""
    no_checkout: bool = False
    """BR-65: phiên đã đóng (hoặc sự kiện đã hết giờ) mà lượt cuối vẫn là VÀO."""
    enough_presence: Optional[bool] = None
    """BR-66: None khi sự kiện không đặt ngưỡng, hoặc phiên còn mở (chưa kết luận giữa chừng)."""


KHONG_CO_MAT = TomTatRaVao()


def dong_thoi_gian(record: AttendanceRecord, movements: Iterable[AttendanceMovement]) -> List[Tuple[str, datetime]]:
    """[(hướng, thời điểm)] theo thứ tự thời gian, bắt đầu bằng lượt VÀO đầu tiên. Rỗng nếu chưa check-in."""
    if record.recorded_at is None or record.source is None:
        return []
    cac_luot = sorted(movements, key=lambda m: (m.at, m.id or ""))
    return [(MOVEMENT_DIRECTION_IN, record.recorded_at)] + [(m.direction, m.at) for m in cac_luot]


def dang_o_trong(record: AttendanceRecord, movements: Sequence[AttendanceMovement]) -> bool:
    """Đã check-in và lượt cuối là VÀO."""
    tl = dong_thoi_gian(record, movements)
    return bool(tl) and tl[-1][0] == MOVEMENT_DIRECTION_IN


def _giao(a: datetime, b: datetime, dau: datetime, cuoi: datetime) -> float:
    """Số giây của đoạn [a, b] nằm trong [dau, cuoi]."""
    return max(0.0, (min(b, cuoi) - max(a, dau)).total_seconds())


def tom_tat_ra_vao(
    record: AttendanceRecord,
    movements: Sequence[AttendanceMovement],
    event: Event,
    session_status: str,
    now: datetime,
    co_check_out: bool = True,
) -> TomTatRaVao:
    """Tóm tắt ra / vào. Người không Có mặt (Vắng, kể cả bị sửa thành Vắng sau xác nhận) -> toàn giá trị rỗng.

    `co_check_out = False` (phiên chỉ check-in, BR-79): không ai có giờ ra nên KHÔNG gắn "Về sớm" / "Không ghi giờ
    ra" và không xét "Đủ thời lượng" — thời gian có mặt chỉ là ước tính từ lúc check-in tới giờ kết thúc.
    """
    if record.status != ATTENDANCE_STATUS_PRESENT:
        return KHONG_CO_MAT
    tl = dong_thoi_gian(record, movements)
    if not tl:
        return KHONG_CO_MAT

    dau, cuoi = event.starts_at, event.ends_at
    con_dien_ra = session_status == SESSION_STATUS_OPEN and now < cuoi
    inside = tl[-1][0] == MOVEMENT_DIRECTION_IN

    giay = 0.0
    mo_luc: Optional[datetime] = None
    for huong, luc in tl:
        if huong == MOVEMENT_DIRECTION_IN:
            if mo_luc is None:
                mo_luc = luc
        elif mo_luc is not None:  # RA khi đang ở trong
            giay += _giao(mo_luc, luc, dau, cuoi)
            mo_luc = None
    uoc_tinh = False
    if mo_luc is not None:
        # Còn ở trong: sự kiện đang diễn ra thì tính tới bây giờ; đã hết / phiên đã đóng thì tính tới ends_at (ước tính).
        ket = now if con_dien_ra else cuoi
        uoc_tinh = not con_dien_ra
        giay += _giao(mo_luc, ket, dau, cuoi)

    last_out_at = tl[-1][1] if not inside else None
    early_leave = (
        last_out_at is not None and last_out_at < cuoi - timedelta(minutes=settings.EARLY_LEAVE_MINUTES)
    )
    no_checkout = co_check_out and inside and not con_dien_ra
    early_leave = co_check_out and early_leave

    enough: Optional[bool] = None
    if co_check_out and event.min_presence_percent is not None and not con_dien_ra:
        thoi_luong = max(0.0, (cuoi - dau).total_seconds())
        enough = thoi_luong > 0 and giay * 100 >= event.min_presence_percent * thoi_luong

    return TomTatRaVao(
        inside=inside,
        last_out_at=last_out_at,
        movement_count=len(tl) - 1,
        presence_seconds=int(giay),
        presence_estimated=uoc_tinh,
        early_leave=early_leave,
        no_checkout=no_checkout,
        enough_presence=enough,
    )


def luot_cuoi(record: AttendanceRecord, movements: Sequence[AttendanceMovement]) -> Optional[Tuple[str, datetime]]:
    """(hướng, thời điểm) của lượt cuối; None nếu chưa check-in."""
    tl = dong_thoi_gian(record, movements)
    return tl[-1] if tl else None


MSG_CHI_CHECK_IN = "Phiên này chỉ check-in. Trưởng ban bật \"Có check-out\" ở màn check-in trước khi ghi lượt ra."


def tram_ra_con_mo(session_status: str, event: Event, now: datetime) -> bool:
    """Trạm RA nhận check-out khi phiên OPEN, hoặc phiên đã đóng (chưa xác nhận) trong CHECKOUT_GRACE_MINUTES sau ends_at."""
    if session_status == SESSION_STATUS_OPEN:
        return True
    return session_status == SESSION_STATUS_CLOSED and now <= event.ends_at + timedelta(
        minutes=settings.CHECKOUT_GRACE_MINUTES
    )
