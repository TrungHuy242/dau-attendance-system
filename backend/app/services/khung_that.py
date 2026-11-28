"""Đếm khung "mặt thật" liên tiếp của một người ở một cửa (docs/09 mục 3.5, BR-77).

Chống giả mạo thụ động chấm từng khung. Tấm ảnh in có thể lọt MỘT khung may mắn; yêu cầu đủ
PASSIVE_LIVENESS_FRAMES khung đạt trong PASSIVE_LIVENESS_WINDOW_SECONDS mới ghi nhận. Người thật đi qua cửa ở nhịp
gửi ~3 khung / giây vẫn đủ trong chưa tới một giây.

Chỉ trong bộ nhớ tiến trình (như khung_hinh_tram): không ảnh, chỉ (phiên, người, hướng) -> các mốc thời gian.
"""

import threading
from datetime import datetime, timedelta
from typing import Dict, List, Tuple

from app.core.config import settings

_khoa = threading.Lock()
_moc: Dict[Tuple[str, str, str], List[datetime]] = {}


def ghi_va_du(session_id: str, user_id: str, huong: str, now: datetime) -> bool:
    """Ghi một khung đạt của người này; trả True khi đã đủ số khung trong cửa sổ thời gian (rồi xóa đếm)."""
    khoa = (session_id, user_id, huong)
    cua_so = timedelta(seconds=settings.PASSIVE_LIVENESS_WINDOW_SECONDS)
    with _khoa:
        ds = [t for t in _moc.get(khoa, []) if now - t <= cua_so]
        ds.append(now)
        if len(ds) >= settings.PASSIVE_LIVENESS_FRAMES:
            _moc.pop(khoa, None)
            return True
        _moc[khoa] = ds
        return False


def xoa_het() -> None:
    """Chỉ dùng trong test."""
    with _khoa:
        _moc.clear()
