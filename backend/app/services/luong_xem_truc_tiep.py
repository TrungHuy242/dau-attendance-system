"""Luồng hình xem trực tiếp từ trạm điện thoại tới màn quản lý (docs/09 mục 3.6, N11, BR-78).

Điện thoại gửi ẢNH NHỎ (~320 px, ~10 hình / giây) qua WebSocket; máy chủ CHUYỂN THẲNG tới các màn quản lý đang mở
phiên đó. Tách hẳn khỏi vòng nhận diện (vẫn POST, một request tại một thời điểm — CLAUDE.md mục 7): luồng này chỉ để
NHÌN, không qua mô hình, không ghi gì.

Riêng tư: không lưu đĩa / CSDL / log; mỗi màn quản lý có hàng đợi tối đa `HANG_DOI` khung — màn nào chậm thì khung cũ
bị bỏ, không dồn, không làm chậm điện thoại. Chỉ trong bộ nhớ một tiến trình (R-18).

Khung gửi tới màn quản lý: 36 byte mã trạm (ASCII, uuid) + byte ảnh JPEG.
"""

import asyncio
from typing import Dict, Set

DO_DAI_MA_TRAM = 36
HANG_DOI = 2


class _KetNoi:
    def __init__(self) -> None:
        self.hang_doi: "asyncio.Queue[bytes]" = asyncio.Queue(maxsize=HANG_DOI)

    def day(self, goi: bytes) -> None:
        """Đưa khung mới vào; đầy thì bỏ khung CŨ NHẤT (luôn ưu tiên khung mới)."""
        if self.hang_doi.full():
            try:
                self.hang_doi.get_nowait()
            except asyncio.QueueEmpty:
                pass
        self.hang_doi.put_nowait(goi)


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
        """Gửi một khung của trạm tới mọi màn quản lý của phiên. Trả số màn nhận."""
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
