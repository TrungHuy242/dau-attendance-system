"""Tiền xử lý ảnh khuôn mặt — nơi duy nhất quyết định thứ tự kênh màu và chuẩn hóa.

Quy ước tại tệp này được dùng thống nhất từ bước đọc dữ liệu huấn luyện (M1), đánh giá LFW (M5)
đến khi tích hợp mô hình ONNX vào backend (M7).
"""

from __future__ import annotations

import numpy as np
import torch

# Vì sao giữ BGR thay vì đổi sang RGB:
# Backend đọc ảnh bằng OpenCV (cv2.imdecode / cv2.imread), vốn trả mảng theo thứ tự kênh BGR.
# Giữ nguyên BGR từ lúc huấn luyện đến lúc suy luận thật giúp không có bước trung gian nào phải
# nhớ đảo kênh, tránh lỗi đảo màu RGB/BGR âm thầm làm giảm mạnh độ chính xác nhận diện.
THU_TU_MAU: str = "BGR"

KICH_THUOC: int = 112
_TRUNG_BINH: float = 127.5
_DO_LECH: float = 128.0


def anh_sang_tensor(anh: np.ndarray) -> torch.Tensor:
    """Chuyển ảnh BGR uint8 kích thước 112x112x3 sang tensor float32 kích thước 3x112x112.

    Giá trị mỗi kênh được chuẩn hóa tuyến tính theo công thức (x - 127.5) / 128, đưa miền
    [0, 255] về xấp xỉ [-1, 1] đối xứng quanh 0.
    """
    if not isinstance(anh, np.ndarray):
        raise ValueError(f"Ảnh đầu vào phải là numpy.ndarray, nhận được kiểu {type(anh).__name__}.")
    if anh.dtype != np.uint8:
        raise ValueError(
            f"Ảnh đầu vào phải có kiểu uint8 và kích thước ({KICH_THUOC}, {KICH_THUOC}, 3), "
            f"nhưng nhận được dtype={anh.dtype}, shape={anh.shape}."
        )
    if anh.shape != (KICH_THUOC, KICH_THUOC, 3):
        raise ValueError(
            f"Ảnh đầu vào phải có kích thước ({KICH_THUOC}, {KICH_THUOC}, 3), "
            f"nhưng nhận được {anh.shape}."
        )

    # Đảm bảo bộ nhớ liên tục (ví dụ sau thao tác lật ngang bằng slicing) trước khi đưa sang torch.
    mang_chw = np.ascontiguousarray(np.transpose(anh, (2, 0, 1)))
    tensor = torch.from_numpy(mang_chw).to(dtype=torch.float32)
    return (tensor - _TRUNG_BINH) / _DO_LECH


def tensor_sang_anh(t: torch.Tensor) -> np.ndarray:
    """Đảo ngược `anh_sang_tensor`: chuyển tensor 3x112x112 về ảnh uint8 BGR 112x112x3.

    Dùng để khôi phục ảnh khi vẽ lưới kiểm tra trực quan (đổi sang RGB chỉ thực hiện lúc vẽ).
    """
    if not isinstance(t, torch.Tensor):
        raise ValueError(f"Đầu vào phải là torch.Tensor, nhận được kiểu {type(t).__name__}.")
    if tuple(t.shape) != (3, KICH_THUOC, KICH_THUOC):
        raise ValueError(
            f"Tensor đầu vào phải có kích thước (3, {KICH_THUOC}, {KICH_THUOC}), "
            f"nhưng nhận được {tuple(t.shape)}."
        )

    # Làm tròn trước khi kẹp miền [0, 255] để tránh sai số dấu phẩy động làm lệch 1 mức xám.
    khoi_phuc = torch.round(t.detach().cpu().to(dtype=torch.float32) * _DO_LECH + _TRUNG_BINH)
    khoi_phuc = torch.clamp(khoi_phuc, 0.0, 255.0).to(dtype=torch.uint8)
    return np.ascontiguousarray(khoi_phuc.permute(1, 2, 0).numpy())
