"""Khung hình mới nhất + kết quả nhận diện mới nhất của từng trạm camera (docs/09 mục 3.4, N10, BR-76).

Màn quản lý (MH-23) xem được camera của điện thoại: điện thoại VỐN gửi khung lên để nhận diện, máy chủ giữ lại
khung mới nhất của mỗi trạm để laptop lấy về hiển thị khoảng 1 hình / giây.

Ràng buộc riêng tư (CLAUDE.md mục 7 — không lưu ảnh):
- CHỈ trong bộ nhớ tiến trình, không ghi đĩa, không ghi CSDL, không ghi log.
- Mỗi trạm MỘT khung, khung mới đè khung cũ; quá `HET_HAN_GIAY` thì coi như không có.
- Gỡ trạm thì xóa ngay. Khởi động lại máy chủ là mất hết.
- Chỉ Trưởng ban + Nhóm Check-in của đúng sự kiện lấy được (kiểm ở endpoint).

Giới hạn đã biết: chạy NHIỀU tiến trình uvicorn thì mỗi tiến trình một bộ nhớ riêng — bản hiện tại chạy một tiến
trình (docs/GIOI_HAN_DA_BIET.md R-18).
"""

import base64
import binascii
import threading
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Dict, Optional

HET_HAN_GIAY = 15
# Ảnh nhận diện đã thu về cạnh dài 640px (~30-80 KB); chặn trên để một trạm lỗi không chiếm bộ nhớ.
TOI_DA_BYTE = 1_000_000

_khoa = threading.Lock()


@dataclass
class _Khung:
    anh: bytes
    luc: datetime


@dataclass
class KetQuaTram:
    outcome: str
    full_name: Optional[str]
    organization: Optional[str]
    luc: datetime


_khung: Dict[str, _Khung] = {}
_ket_qua: Dict[str, KetQuaTram] = {}


def la_anh_hop_le(anh: bytes) -> bool:
    """Chỉ giữ JPEG / PNG (đầu tệp), không quá TOI_DA_BYTE."""
    return 0 < len(anh) <= TOI_DA_BYTE and (anh[:3] == b"\xff\xd8\xff" or anh[:8] == b"\x89PNG\r\n\x1a\n")


def giai_ma(anh_base64: str) -> Optional[bytes]:
    """Chuỗi base64 trạm gửi (có thể kèm tiền tố data URL) -> bytes ảnh; sai định dạng -> None."""
    chuoi = (anh_base64 or "").strip()
    if chuoi.startswith("data:") and "," in chuoi:
        chuoi = chuoi.split(",", 1)[1]
    try:
        return base64.b64decode(chuoi, validate=True)
    except (binascii.Error, ValueError):
        return None


def ghi_khung(station_id: str, anh: bytes, now: datetime) -> None:
    if not la_anh_hop_le(anh):
        return
    with _khoa:
        _khung[station_id] = _Khung(anh=anh, luc=now)


def lay_khung(station_id: str, now: datetime) -> Optional[bytes]:
    with _khoa:
        k = _khung.get(station_id)
    if k is None or now - k.luc > timedelta(seconds=HET_HAN_GIAY):
        return None
    return k.anh


def co_khung(station_id: str, now: datetime) -> bool:
    return lay_khung(station_id, now) is not None


def ghi_ket_qua(
    station_id: str, outcome: str, full_name: Optional[str], organization: Optional[str], now: datetime
) -> None:
    with _khoa:
        _ket_qua[station_id] = KetQuaTram(outcome=outcome, full_name=full_name, organization=organization, luc=now)


def lay_ket_qua(station_id: str) -> Optional[KetQuaTram]:
    with _khoa:
        return _ket_qua.get(station_id)


def xoa(station_id: str) -> None:
    """Gỡ trạm / phiên đóng: bỏ ngay khung và kết quả của trạm."""
    with _khoa:
        _khung.pop(station_id, None)
        _ket_qua.pop(station_id, None)


def xoa_het() -> None:
    """Chỉ dùng trong test."""
    with _khoa:
        _khung.clear()
        _ket_qua.clear()
