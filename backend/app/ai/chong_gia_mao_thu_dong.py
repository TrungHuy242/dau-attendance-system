"""Chống giả mạo THỤ ĐỘNG cho cửa sự kiện (docs/09 mục 3.5, N11, BR-77).

Một khung hình -> xác suất "mặt thật" (không phải ảnh in, không phải ảnh / video trên màn hình), không cần người đứng
lại làm động tác. Mô hình: MiniFASNetV2 của minivision-ai/Silent-Face-Anti-Spoofing (Apache-2.0), bản ONNX từ kho
mirror yakhyo/uniface-weights, chạy bằng OpenCV DNN như YuNet / SFace. DÙNG TẠM — chừa chỗ thay mô hình tự train
(chỉ cần một lớp mới kế thừa `BasePassiveLivenessEngine`).

Tiền xử lý theo đúng mã gốc (src/generate_patches.py CropImage, src/data_io/functional.py to_tensor):
- Khung mặt (x, y, w, h) phóng to quanh tâm theo `TY_LE_CAT` (2.7 cho V2), chạm mép ảnh thì DỊCH vào trong (giữ cỡ).
- Thu về kích thước đầu vào của mô hình (80x80), ảnh BGR, KHÔNG chia 255, không trừ trung bình; float32 NCHW.
- Đầu ra 3 lớp, softmax; lớp số 1 = mặt thật.

GIỚI HẠN (docs/GIOI_HAN_DA_BIET.md R-19): mô hình bắt dấu hiệu của ảnh in / màn hình, không chứng minh "có người".
Không chặn được 100 %, nhất là video trên màn hình nét — tỉ lệ chặn phải đo ở buổi tập (N7).
"""

import threading
from pathlib import Path
from typing import Optional, Sequence, Tuple

import cv2
import numpy as np

from app.core.config import settings
from app.core.errors import InternalServerException

TY_LE_CAT = 2.7
CO_VAO_MAC_DINH = (80, 80)
LOP_MAT_THAT = 1

Khung = Tuple[float, float, float, float]


def khung_cat(rong_anh: int, cao_anh: int, khung: Sequence[float], ty_le: float = TY_LE_CAT) -> Tuple[int, int, int, int]:
    """(x1, y1, x2, y2) vùng cắt — đúng `CropImage._get_new_box` của mã gốc: phóng quanh tâm, chạm mép thì dịch."""
    x, y, w, h = (float(v) for v in khung[:4])
    ty_le = min((cao_anh - 1) / h, min((rong_anh - 1) / w, ty_le))
    w_moi, h_moi = w * ty_le, h * ty_le
    tam_x, tam_y = w / 2 + x, h / 2 + y
    x1, y1 = tam_x - w_moi / 2, tam_y - h_moi / 2
    x2, y2 = tam_x + w_moi / 2, tam_y + h_moi / 2
    if x1 < 0:
        x2 -= x1
        x1 = 0
    if y1 < 0:
        y2 -= y1
        y1 = 0
    if x2 > rong_anh - 1:
        x1 -= x2 - rong_anh + 1
        x2 = rong_anh - 1
    if y2 > cao_anh - 1:
        y1 -= y2 - cao_anh + 1
        y2 = cao_anh - 1
    return int(x1), int(y1), int(x2), int(y2)


def chuan_bi_dau_vao(anh: np.ndarray, khung: Sequence[float], co: Tuple[int, int] = CO_VAO_MAC_DINH) -> np.ndarray:
    """Ảnh BGR + khung mặt -> tensor float32 (1, 3, H, W), giá trị 0-255 (mô hình KHÔNG chuẩn hóa)."""
    cao, rong = anh.shape[:2]
    x1, y1, x2, y2 = khung_cat(rong, cao, khung)
    vung = cv2.resize(anh[y1 : y2 + 1, x1 : x2 + 1], co)
    return np.transpose(vung.astype(np.float32), (2, 0, 1))[None]


def softmax(x: np.ndarray) -> np.ndarray:
    e = np.exp(x - np.max(x, axis=-1, keepdims=True))
    return e / np.sum(e, axis=-1, keepdims=True)


class BasePassiveLivenessEngine:
    """Interface — test thay bằng engine giả, sau này thay bằng mô hình tự train."""

    def diem_that(self, anh: np.ndarray, khung: Optional[Sequence[float]]) -> float:
        """Xác suất mặt thật trong [0, 1]."""
        raise NotImplementedError


class PassiveLivenessEngine(BasePassiveLivenessEngine):
    def __init__(self, model_path: Optional[str] = None) -> None:
        p = Path(model_path or (Path(settings.FACE_MODEL_DIR) / settings.PASSIVE_LIVENESS_MODEL_FILENAME))
        if not p.exists():
            raise InternalServerException(message="Chưa cài mô hình chống giả mạo. Chạy python -m app.commands.tai_mo_hinh.")
        # OpenCV DNN không an toàn khi nhiều luồng dùng chung một Net (cùng lý do với FaceEngine).
        self._khoa = threading.Lock()
        self._net = cv2.dnn.readNetFromONNX(str(p))

    def diem_that(self, anh: np.ndarray, khung: Optional[Sequence[float]]) -> float:
        if khung is None:
            return 0.0  # không biết mặt ở đâu thì không kết luận là thật
        dau_vao = chuan_bi_dau_vao(anh, khung)
        with self._khoa:
            self._net.setInput(dau_vao)
            ra = self._net.forward()
        return float(softmax(ra)[0, LOP_MAT_THAT])


_engine: Optional[PassiveLivenessEngine] = None
_khoa_khoi_tao = threading.Lock()


def get_passive_liveness_engine() -> BasePassiveLivenessEngine:
    """Dependency FastAPI — nạp mô hình một lần."""
    global _engine
    if _engine is None:
        with _khoa_khoi_tao:
            if _engine is None:
                _engine = PassiveLivenessEngine()
    return _engine
