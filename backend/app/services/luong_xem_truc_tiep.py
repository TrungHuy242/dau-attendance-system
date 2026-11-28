"""Luồng hình xem trực tiếp từ trạm điện thoại tới màn quản lý (docs/09 mục 3.6, N11, BR-78; sửa trễ ở N12).

Điện thoại gửi ẢNH NHỎ (~320 px) qua WebSocket; máy chủ CHUYỂN THẲNG tới các màn quản lý đang mở phiên đó. Tách hẳn
khỏi vòng nhận diện (vẫn POST, một request tại một thời điểm — CLAUDE.md mục 7): luồng này chỉ để NHÌN, không qua mô
hình, không ghi gì.

N12 (28/11/2026) — VÌ SAO CÓ XÁC NHẬN TỪNG KHUNG: bản N11 đẩy khung liên tục, `send` chỉ chờ ghi vào bộ đệm. Khung cũ
xếp trong bộ đệm của máy chủ, Caddy, proxy và TCP nên hình trễ dần tới 5-6 giây (test tay 28/11). Nay mỗi màn quản lý
chỉ có MỘT khung đang trên đường cho mỗi trạm: màn vẽ xong gửi "k:<mã trạm>" thì máy chủ mới gửi khung MỚI NHẤT của trạm
đó (khung đến trong lúc chờ thì ghi đè, không xếp hàng). Độ trễ vì vậy chỉ còn khoảng một vòng mạng. Cùng nguyên tắc với
vòng nhận diện: không dồn khung.

Riêng tư: không lưu đĩa / CSDL / log; chỉ giữ khung mới nhất trong bộ nhớ một tiến trình (R-18).

Khung gửi tới màn quản lý: 36 byte mã trạm (ASCII, uuid) + byte ảnh JPEG.
"""

import asyncio
import time
from typing import Dict, List, Optional, Set

DO_DAI_MA_TRAM = 36
# Màn quản lý không xác nhận một khung sau ngần này giây (tab treo, mất gói) thì coi như đã nhận để luồng không kẹt.
HET_HAN_XAC_NHAN_GIAY = 3.0


class _KetNoi:
    """Một màn quản lý: khung mới nhất chờ gửi của từng trạm + trạm nào đang có khung chưa được xác nhận."""

    def __init__(self) -> None:
        self.moi_nhat: Dict[str, bytes] = {}
        self.dang_bay: Dict[str, float] = {}
        self.co_moi = asyncio.Event()

    def day(self, goi: bytes) -> None:
        """Khung mới GHI ĐÈ khung chưa gửi của cùng trạm (luôn ưu tiên khung mới, không xếp hàng)."""
        self.moi_nhat[goi[:DO_DAI_MA_TRAM].decode("ascii")] = goi
        self.co_moi.set()

    def xac_nhan(self, ma_tram: str) -> None:
        """Màn quản lý đã vẽ khung của trạm này -> được gửi khung tiếp theo."""
        self.dang_bay.pop(ma_tram, None)
        self.co_moi.set()

    def lay_de_gui(self, bay_gio: Optional[float] = None) -> List[bytes]:
        """Các khung gửi được NGAY: mỗi trạm không còn khung đang trên đường (hoặc đã quá hạn xác nhận)."""
        bay_gio = time.monotonic() if bay_gio is None else bay_gio
        for ma, luc in list(self.dang_bay.items()):
            if bay_gio - luc > HET_HAN_XAC_NHAN_GIAY:
                self.dang_bay.pop(ma, None)
        ra: List[bytes] = []
        for ma in [m for m in self.moi_nhat if m not in self.dang_bay]:
            ra.append(self.moi_nhat.pop(ma))
            self.dang_bay[ma] = bay_gio
        return ra


class TramChuyenHinh:
    def __init__(self) -> None:
        self._theo_phien: Dict[str, Set[_KetNoi]] = {}

    def dang_ky(self, session_id: str) -> _KetNoi:
        kn = _KetNoi()
        self._theo_phien.setdefault(session_id, set()).add(kn)
        return kn

    def huy(self, session_id: str, kn: _KetNoi) -> None:
        ds = self._theo_phien.get(session_id)
        if ds is not None:
            ds.discard(kn)
            if not ds:
                self._theo_phien.pop(session_id, None)

    def phat(self, session_id: str, station_id: str, anh: bytes) -> int:
        """Đưa một khung của trạm tới mọi màn quản lý của phiên. Trả số màn nhận."""
        ma = station_id.encode("ascii")
        if len(ma) != DO_DAI_MA_TRAM:
            return 0
        goi = ma + anh
        ds = list(self._theo_phien.get(session_id, ()))
        for kn in ds:
            kn.day(goi)
        return len(ds)

    def so_man(self, session_id: str) -> int:
        return len(self._theo_phien.get(session_id, ()))


tram_chuyen_hinh = TramChuyenHinh()
