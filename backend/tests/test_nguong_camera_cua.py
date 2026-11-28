"""N12 (28/11/2026): camera CỬA (người đi qua, chế độ Thụ động / Tắt) nhận mặt nhỏ hơn và hơi nhòe hơn lúc gửi khuôn mặt.

Không dùng ảnh người thật (CLAUDE.md mục 9): bộ dò mặt GIẢ trả khung mặt kích thước tùy chọn; ảnh là nhiễu Gauss nên độ
nét (phương sai Laplacian) điều khiển được. Kiểm đúng phần logic ngưỡng trong `FaceEngine._phan_tich_khong_khoa`.
"""

import threading

import cv2
import numpy as np

from app.ai.face_engine import ISSUE_BLURRY, ISSUE_TOO_SMALL, FaceEngine
from app.core.config import settings


class _DoMatGia:
    def __init__(self, canh: float) -> None:
        self.canh = canh

    def setInputSize(self, _kich_thuoc) -> None:  # noqa: N802 — tên theo API OpenCV
        pass

    def detect(self, _anh):
        # [x, y, w, h, 10 số điểm mốc, điểm tin cậy]
        return 1, np.array([[100.0, 100.0, self.canh, self.canh] + [0.0] * 10 + [0.99]], dtype=np.float32)


class _TrichGia:
    def alignCrop(self, anh, _mat):  # noqa: N802
        return anh[:112, :112]

    def feature(self, _anh):
        return np.ones((1, 128), dtype=np.float32)


def _may(canh: float) -> FaceEngine:
    may = FaceEngine.__new__(FaceEngine)  # bỏ qua __init__ (không nạp mô hình thật)
    may._khoa = threading.Lock()
    may.detector = _DoMatGia(canh)
    may.recognizer = _TrichGia()
    return may


def _anh_nhieu(do_lech: float) -> np.ndarray:
    rng = np.random.default_rng(1)
    xam = np.clip(rng.normal(128, do_lech, (360, 640)), 0, 255).astype(np.uint8)
    return cv2.cvtColor(xam, cv2.COLOR_GRAY2BGR)


def _do_net(anh: np.ndarray, canh: int) -> float:
    xam = cv2.cvtColor(anh, cv2.COLOR_BGR2GRAY)[100 : 100 + canh, 100 : 100 + canh]
    return float(cv2.Laplacian(xam, cv2.CV_64F).var())


def test_mat_nho_cua_nhan_gui_khuon_mat_tu_choi():
    anh = _anh_nhieu(30)  # rất nét
    may = _may(60)  # 48 <= 60 < 80
    assert settings.FACE_MIN_SIZE_PX_CUA <= 60 < settings.FACE_MIN_SIZE_PX
    assert may.phan_tich(anh).van_de == ISSUE_TOO_SMALL
    kq = may.phan_tich_mat_lon_nhat(anh)
    assert kq.van_de is None and kq.dac_trung is not None

    # Nhỏ hơn cả ngưỡng cửa -> vẫn từ chối
    assert _may(40).phan_tich_mat_lon_nhat(anh).van_de == ISSUE_TOO_SMALL


def test_hoi_nhoe_cua_nhan_gui_khuon_mat_tu_choi():
    # Tìm độ lệch nhiễu cho độ nét nằm giữa hai ngưỡng (35 <= nét < 60)
    anh = next(
        a
        for a in (_anh_nhieu(s / 10) for s in range(5, 40))
        if settings.FACE_BLUR_MIN_VARIANCE_CUA <= _do_net(a, 120) < settings.FACE_BLUR_MIN_VARIANCE
    )
    may = _may(120)
    assert may.phan_tich(anh).van_de == ISSUE_BLURRY
    assert may.phan_tich_mat_lon_nhat(anh).van_de is None
