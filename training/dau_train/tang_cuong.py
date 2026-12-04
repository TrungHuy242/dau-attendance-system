"""Tăng cường ảnh mô phỏng điều kiện camera tại cửa ra vào và hàm suy giảm cố định khi đánh giá.

Thứ tự biến đổi bám sát đường đi vật lý của khung hình thực tế tại sự kiện:
1. Ánh sáng / tương phản tại sảnh hoặc cửa ra vào (`anh * a + b`).
2. Nhòe chuyển động khi người tham gia đang bước đi trước ống kính (`cv2.filter2D`).
3. Khuôn mặt ở khoảng cách ~1 m chỉ chiếm ~24–64 px trên khung 640 px rồi được phóng về 112x112.
4. Nén JPEG trước khi gửi qua HTTP lên máy chủ nhận diện.

Mọi số ngẫu nhiên đều lấy từ `torch.rand` / `torch.randint` (không dùng `np.random`) để mỗi
worker của `DataLoader` có chuỗi ngẫu nhiên độc lập và tái lập được qua `torch.manual_seed`.
"""

from __future__ import annotations

import math

import cv2
import numpy as np
import torch

from dau_train.tien_xu_ly import KICH_THUOC


def _kiem_tra_anh_bgr_112(anh: np.ndarray) -> None:
    if not isinstance(anh, np.ndarray):
        raise ValueError(f"Ảnh phải là numpy.ndarray, nhận được {type(anh).__name__}.")
    if anh.dtype != np.uint8 or anh.shape != (KICH_THUOC, KICH_THUOC, 3):
        raise ValueError(
            f"Ảnh phải có kiểu uint8 và kích thước ({KICH_THUOC}, {KICH_THUOC}, 3), "
            f"nhận được dtype={anh.dtype}, shape={anh.shape}."
        )


def _ngau_nhien_thuc(thap: float, cao: float) -> float:
    return thap + (cao - thap) * float(torch.rand(1).item())


def _ngau_nhien_nguyen(thap: int, cao_bao_gom: int) -> int:
    return int(torch.randint(thap, cao_bao_gom + 1, (1,)).item())


def _trung_xac_suat(xac_suat: float) -> bool:
    if xac_suat <= 0.0:
        return False
    if xac_suat >= 1.0:
        return True
    return float(torch.rand(1).item()) < xac_suat


def _tao_nhan_nhoe_chuyen_dong(do_dai: int, goc_rad: float) -> np.ndarray:
    """Tạo nhân tích chập đường thẳng độ dài `do_dai` (3..9 px) theo góc `goc_rad`."""
    nhan = np.zeros((do_dai, do_dai), dtype=np.float32)
    tam = (do_dai - 1) / 2.0
    dx = tam * math.cos(goc_rad)
    dy = tam * math.sin(goc_rad)
    p1 = (int(round(tam - dx)), int(round(tam - dy)))
    p2 = (int(round(tam + dx)), int(round(tam + dy)))
    cv2.line(nhan, p1, p2, 1.0, thickness=1)
    tong = float(nhan.sum())
    if tong > 0.0:
        nhan /= tong
    else:
        nhan[int(tam), int(tam)] = 1.0
    return nhan


def _thu_nho_roi_phong_lai(anh: np.ndarray, canh: int) -> np.ndarray:
    nho = cv2.resize(anh, (canh, canh), interpolation=cv2.INTER_AREA)
    return cv2.resize(nho, (KICH_THUOC, KICH_THUOC), interpolation=cv2.INTER_LINEAR)


def _nen_va_giai_ma_jpeg(anh: np.ndarray, chat_luong: int) -> np.ndarray:
    thanh_cong, buf = cv2.imencode(
        ".jpg", anh, [int(cv2.IMWRITE_JPEG_QUALITY), int(chat_luong)]
    )
    if not thanh_cong:
        raise RuntimeError("cv2.imencode thất bại khi nén JPEG.")
    ket_qua = cv2.imdecode(buf, cv2.IMREAD_COLOR)
    if ket_qua is None:
        raise RuntimeError("cv2.imdecode thất bại sau khi nén JPEG.")
    return ket_qua


def tang_cuong_camera(
    anh: np.ndarray,
    *,
    xs_sang_tuong_phan: float = 0.3,
    xs_nhoe_chuyen_dong: float = 0.2,
    xs_thu_nho: float = 0.4,
    xs_nen_jpeg: float = 0.3,
    he_so: float = 1.0,
) -> np.ndarray:
    """Tăng cường ảnh BGR uint8 112x112 theo đúng 4 bước điều kiện camera cửa.

    `he_so` nhân cả 4 xác suất (0 = tắt hẳn, 1 = như mặc định). Lần train đầu với hệ số 1 có ~76 % ảnh bị làm xấu ít nhất
    một kiểu — góp phần làm ArcFace kẹt; lần 2 dùng 0,5.
    """
    _kiem_tra_anh_bgr_112(anh)
    if he_so < 0.0:
        raise ValueError(f"he_so phải ≥ 0, nhận {he_so}.")
    xs_sang_tuong_phan, xs_nhoe_chuyen_dong = xs_sang_tuong_phan * he_so, xs_nhoe_chuyen_dong * he_so
    xs_thu_nho, xs_nen_jpeg = xs_thu_nho * he_so, xs_nen_jpeg * he_so
    ket_qua = anh.copy()

    # Bước 1: Sáng / tương phản (xác suất mặc định 0,3) — a ∈ [0,7; 1,3], b ∈ [-25; 25].
    if _trung_xac_suat(xs_sang_tuong_phan):
        a = _ngau_nhien_thuc(0.7, 1.3)
        b = _ngau_nhien_thuc(-25.0, 25.0)
        ket_qua = np.clip(
            np.round(ket_qua.astype(np.float32) * a + b), 0.0, 255.0
        ).astype(np.uint8)

    # Bước 2: Nhòe chuyển động (xác suất mặc định 0,2) — nhân đường thẳng 3..9 px, góc ngẫu nhiên.
    if _trung_xac_suat(xs_nhoe_chuyen_dong):
        do_dai = _ngau_nhien_nguyen(3, 9)
        goc_rad = _ngau_nhien_thuc(0.0, math.pi)
        nhan = _tao_nhan_nhoe_chuyen_dong(do_dai, goc_rad)
        ket_qua = cv2.filter2D(
            ket_qua, ddepth=-1, kernel=nhan, borderType=cv2.BORDER_REFLECT_101
        )

    # Bước 3: Thu nhỏ rồi phóng lại (xác suất mặc định 0,4) — cạnh s ∈ [24; 64].
    if _trung_xac_suat(xs_thu_nho):
        canh_nho = _ngau_nhien_nguyen(24, 64)
        ket_qua = _thu_nho_roi_phong_lai(ket_qua, canh_nho)

    # Bước 4: Nén JPEG (xác suất mặc định 0,3) — chất lượng 30..80.
    if _trung_xac_suat(xs_nen_jpeg):
        chat_luong = _ngau_nhien_nguyen(30, 80)
        ket_qua = _nen_va_giai_ma_jpeg(ket_qua, chat_luong)

    return ket_qua


def suy_giam_co_dinh(
    anh: np.ndarray, canh: int, chat_luong: int = 70
) -> np.ndarray:
    """Làm suy giảm cố định (không ngẫu nhiên): 112 -> `canh` -> 112 rồi nén JPEG `chat_luong`.

    Dùng ở bước đánh giá M5 để tạo bộ "LFW kiểu camera" (`canh` = 48 và 64) so sánh công bằng
    mô hình tự huấn luyện với SFace trên cùng điều kiện mặt nhỏ và nén JPEG như camera cửa.
    """
    _kiem_tra_anh_bgr_112(anh)
    if not (1 <= canh <= KICH_THUOC):
        raise ValueError(f"canh phải nằm trong [1, {KICH_THUOC}], nhận được {canh}.")
    if not (1 <= chat_luong <= 100):
        raise ValueError(f"chat_luong phải nằm trong [1, 100], nhận được {chat_luong}.")

    sau_thu_phong = _thu_nho_roi_phong_lai(anh, int(canh))
    return _nen_va_giai_ma_jpeg(sau_thu_phong, int(chat_luong))
