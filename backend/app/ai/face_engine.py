"""Module FaceEngine tích hợp YuNet (phát hiện) và SFace / MobileFaceNet (nhận diện) bằng OpenCV (Chức năng 10).

M7 (04/12/2026): mô hình trích đặc trưng chọn bằng `FACE_RECOGNIZER`. MobileFaceNet tự train được xuất ONNX đúng dạng
SFace nhận (`training/scripts/xuat_onnx_backend.py`: ảnh RGB 0..255, chuẩn hóa và cộng ảnh lật nằm SẴN trong ONNX), nên
cả hai đi chung `cv2.FaceRecognizerSF` — căn chỉnh `alignCrop`, `feature`, chuẩn hóa L2 y hệt nhau.
"""

import logging
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional, Tuple

import cv2
import numpy as np

from app.core.config import settings
from app.core.errors import InternalServerException

logger = logging.getLogger(__name__)

# Tên file mô hình chuẩn
YUNET_FILENAME = "face_detection_yunet_2023mar.onnx"
SFACE_FILENAME = "face_recognition_sface_2021dec.onnx"

# Tên mô hình ghi vào face_profiles.embedding_model — khớp giá trị của FACE_RECOGNIZER.
MO_HINH_SFACE = "SFACE"
MO_HINH_MOBILEFACENET = "MOBILEFACENET"


def ten_tep_nhan_dien(mo_hinh: str) -> str:
    """Tệp ONNX trích đặc trưng của mô hình `mo_hinh` (trong FACE_MODEL_DIR)."""
    return settings.MOBILEFACENET_FILENAME if mo_hinh == MO_HINH_MOBILEFACENET else SFACE_FILENAME

# Các mã lỗi chất lượng khuôn mặt (khớp UPLOAD_QUALITY_ISSUE_LABEL)
ISSUE_NO_FACE = "NO_FACE"
ISSUE_MULTIPLE_FACES = "MULTIPLE_FACES"
ISSUE_TOO_SMALL = "TOO_SMALL"
ISSUE_BLURRY = "BLURRY"

# Bản dịch nhãn lỗi chất lượng tiếng Việt (khớp UPLOAD_QUALITY_ISSUE_LABEL của frontend)
# NGUYÊN VĂN `UPLOAD_QUALITY_ISSUE_LABEL` ở frontend/src/shared/constants/face.ts — giao diện hiện thẳng
# câu này, nên câu phải kèm lời hướng dẫn chụp lại, không chỉ báo lỗi.
UPLOAD_QUALITY_ISSUE_LABELS = {
    ISSUE_NO_FACE: "Không thấy khuôn mặt nào trong ảnh. Chọn ảnh chụp rõ mặt, nhìn thẳng.",
    ISSUE_MULTIPLE_FACES: "Ảnh có nhiều hơn một khuôn mặt. Chọn ảnh chỉ có mình bạn.",
    ISSUE_BLURRY: "Ảnh bị mờ. Chọn ảnh rõ nét, đủ sáng.",
    ISSUE_TOO_SMALL: "Khuôn mặt trong ảnh quá nhỏ. Chọn ảnh chụp gần hơn, mặt chiếm phần lớn khung hình.",
}


@dataclass
class KetQuaPhanTich:
    """Kết quả phân tích khuôn mặt từ ảnh."""

    van_de: Optional[str] = None
    dac_trung: Optional[np.ndarray] = None
    # Khung mặt đã dùng (x, y, w, h) — chống giả mạo thụ động cắt vùng quanh khung này (BR-77). Engine giả: None.
    khung: Optional[Tuple[float, float, float, float]] = None


# Mặt to nhất phải lớn hơn mặt thứ hai ít nhất từng này lần (diện tích khung) mới được chọn: người đứng ngay cửa so
# với người đi phía sau. Hai mặt gần bằng nhau thì không đoán — vẫn báo nhiều khuôn mặt.
TY_LE_MAT_LON_NHAT = 2.0


def chon_mat(mat: List[np.ndarray], lay_mat_lon_nhat: bool) -> Optional[np.ndarray]:
    """Chọn khuôn mặt để nhận diện trong các mặt YuNet trả về (mỗi mặt [x, y, w, h, ...]).

    Một mặt -> mặt đó. Nhiều mặt: `lay_mat_lon_nhat` và mặt to nhất >= TY_LE_MAT_LON_NHAT lần mặt thứ hai -> mặt to
    nhất; còn lại -> None (nơi gọi báo MULTIPLE_FACES).
    """
    if len(mat) == 1:
        return mat[0]
    if not lay_mat_lon_nhat or len(mat) == 0:
        return None
    theo_dien_tich = sorted(mat, key=lambda f: float(f[2]) * float(f[3]), reverse=True)
    to, nhi = theo_dien_tich[0], theo_dien_tich[1]
    if float(to[2]) * float(to[3]) >= TY_LE_MAT_LON_NHAT * float(nhi[2]) * float(nhi[3]):
        return to
    return None


class BaseFaceEngine:
    """Interface cơ sở cho FaceEngine để cho phép mock trong test."""

    # Mô hình tạo ra đặc trưng — hồ sơ chỉ được so với hồ sơ CÙNG mô hình (vector hai mô hình khác không gian).
    ten_mo_hinh: str = MO_HINH_SFACE

    def phan_tich(self, anh: np.ndarray) -> KetQuaPhanTich:
        raise NotImplementedError

    def phan_tich_mat_lon_nhat(self, anh: np.ndarray) -> KetQuaPhanTich:
        """Như `phan_tich`, nhưng nhiều mặt thì lấy mặt TO HẲN (docs/09 mục 3.4, BR-75) — dùng ở cửa đã tắt chống giả
        mạo, người đi qua cửa thường có người khác phía sau. Mặc định (engine giả trong test) = `phan_tich`."""
        return self.phan_tich(anh)

    def do_giong(self, a: np.ndarray, b: np.ndarray) -> float:
        raise NotImplementedError


class FaceEngine(BaseFaceEngine):
    """FaceEngine dùng OpenCV DNN: YuNet phát hiện + SFace hoặc MobileFaceNet trích xuất đặc trưng."""

    def __init__(self, model_dir: Optional[str] = None, mo_hinh: Optional[str] = None) -> None:
        # YuNet / SFace của OpenCV KHÔNG an toàn khi nhiều luồng dùng chung: luồng này gọi setInputSize
        # chen vào giữa lúc luồng khác detect -> tiến trình chết hẳn (đã tái hiện: 8 luồng x 300 lần gọi).
        # FastAPI chạy endpoint đồng bộ trên nhiều luồng, nên mọi lần dùng mô hình phải đi qua khóa này.
        self._khoa = threading.Lock()
        m_dir = Path(model_dir or settings.FACE_MODEL_DIR)
        yunet_path = m_dir / YUNET_FILENAME
        self.ten_mo_hinh = mo_hinh or settings.FACE_RECOGNIZER
        sface_path = m_dir / ten_tep_nhan_dien(self.ten_mo_hinh)

        if not yunet_path.exists() or not sface_path.exists():
            msg = "Chưa cài mô hình nhận diện. Chạy python -m app.commands.tai_mo_hinh."
            if self.ten_mo_hinh == MO_HINH_MOBILEFACENET:
                msg = (
                    f"Chưa có tệp {settings.MOBILEFACENET_FILENAME} trong thư mục mô hình — xuất bằng "
                    "training/scripts/xuat_onnx_backend.py, hoặc đặt FACE_RECOGNIZER=SFACE."
                )
            logger.error("Thiếu file mô hình: %s hoặc %s", yunet_path, sface_path)
            raise InternalServerException(message=msg)

        try:
            self.detector = cv2.FaceDetectorYN.create(
                model=str(yunet_path),
                config="",
                input_size=(320, 320),
                score_threshold=settings.FACE_DETECT_SCORE,
                nms_threshold=0.3,
                top_k=5000,
            )
            self.recognizer = cv2.FaceRecognizerSF.create(
                model=str(sface_path),
                config="",
            )
            logger.info("Nạp thành công YuNet và %s (%s) từ %s", self.ten_mo_hinh, sface_path.name, m_dir)
        except Exception as exc:
            logger.error("Không thể khởi tạo mô hình OpenCV Face: %s", exc)
            raise InternalServerException(
                message="Chưa cài mô hình nhận diện. Chạy python -m app.commands.tai_mo_hinh."
            ) from exc

    def phan_tich(self, anh: np.ndarray) -> KetQuaPhanTich:
        """Phân tích ảnh khuôn mặt kiểm tra chất lượng và trích xuất đặc trưng 128 số."""
        with self._khoa:
            return self._phan_tich_khong_khoa(anh)

    def phan_tich_mat_lon_nhat(self, anh: np.ndarray) -> KetQuaPhanTich:
        # Camera cửa (người đang đi): ngưỡng mặt nhỏ / độ nét riêng, nới hơn lúc gửi khuôn mặt (N12).
        with self._khoa:
            return self._phan_tich_khong_khoa(
                anh,
                lay_mat_lon_nhat=True,
                mat_toi_thieu=settings.FACE_MIN_SIZE_PX_CUA,
                net_toi_thieu=settings.FACE_BLUR_MIN_VARIANCE_CUA,
            )

    def _phan_tich_khong_khoa(
        self,
        anh: np.ndarray,
        lay_mat_lon_nhat: bool = False,
        mat_toi_thieu: Optional[int] = None,
        net_toi_thieu: Optional[float] = None,
    ) -> KetQuaPhanTich:
        """Thân của phan_tich — CHỈ gọi khi đang giữ self._khoa. Ngưỡng None = ngưỡng gửi khuôn mặt (chặt)."""
        mat_toi_thieu = settings.FACE_MIN_SIZE_PX if mat_toi_thieu is None else mat_toi_thieu
        net_toi_thieu = settings.FACE_BLUR_MIN_VARIANCE if net_toi_thieu is None else net_toi_thieu
        h, w = anh.shape[:2]
        self.detector.setInputSize((w, h))

        _, faces = self.detector.detect(anh)

        # 1. Kiểm tra phát hiện mặt đạt ngưỡng điểm FACE_DETECT_SCORE
        if faces is None or len(faces) == 0:
            return KetQuaPhanTich(van_de=ISSUE_NO_FACE)

        # Lọc các mặt đạt điểm
        mat_hop_le = []
        for face in faces:
            score = float(face[14])
            if score >= settings.FACE_DETECT_SCORE:
                mat_hop_le.append(face)

        if len(mat_hop_le) == 0:
            return KetQuaPhanTich(van_de=ISSUE_NO_FACE)

        # 2. Nhiều hơn 1 khuôn mặt: mặc định từ chối; cửa tắt chống giả mạo thì lấy mặt to hẳn (BR-75)
        face = chon_mat(mat_hop_le, lay_mat_lon_nhat)
        if face is None:
            return KetQuaPhanTich(van_de=ISSUE_MULTIPLE_FACES)
        w_box = float(face[2])
        h_box = float(face[3])

        # 3. Cạnh ngắn của khung mặt nhỏ hơn ngưỡng (gửi khuôn mặt 80 px, camera cửa 48 px)
        if min(w_box, h_box) < mat_toi_thieu:
            return KetQuaPhanTich(van_de=ISSUE_TOO_SMALL)

        # 4. Kiểm tra độ mờ bằng phương sai Laplacian trên vùng khuôn mặt
        gray = cv2.cvtColor(anh, cv2.COLOR_BGR2GRAY)
        x = max(0, int(round(face[0])))
        y = max(0, int(round(face[1])))
        x2 = min(w, int(round(face[0] + w_box)))
        y2 = min(h, int(round(face[1] + h_box)))

        face_roi = gray[y:y2, x:x2]
        if face_roi.size == 0:
            return KetQuaPhanTich(van_de=ISSUE_BLURRY)

        laplacian_var = float(cv2.Laplacian(face_roi, cv2.CV_64F).var())
        if laplacian_var < net_toi_thieu:
            return KetQuaPhanTich(van_de=ISSUE_BLURRY)

        # 5. Đạt cả 4 bước -> Căn chỉnh (alignCrop) và trích xuất đặc trưng (feature)
        aligned = self.recognizer.alignCrop(anh, face)
        feature = self.recognizer.feature(aligned)

        # Chuẩn hóa L2 vector 128 số
        vec = feature.flatten().astype(np.float32)
        norm = np.linalg.norm(vec)
        if norm > 0:
            vec = vec / norm

        return KetQuaPhanTich(
            van_de=None, dac_trung=vec, khung=(float(face[0]), float(face[1]), float(face[2]), float(face[3]))
        )

    def do_giong(self, a: np.ndarray, b: np.ndarray) -> float:
        """Tính độ tương đồng cosine giữa 2 vector đặc trưng 128 chiều."""
        norm_a = np.linalg.norm(a)
        norm_b = np.linalg.norm(b)
        if norm_a == 0 or norm_b == 0:
            return 0.0
        return float(np.dot(a, b) / (norm_a * norm_b))


# Singleton instance cho FaceEngine
_engine_instance: Optional[FaceEngine] = None
_khoa_khoi_tao = threading.Lock()


def get_face_engine() -> BaseFaceEngine:
    """Dependency cung cấp FaceEngine cho FastAPI routers (có cache).

    Khóa khi khởi tạo: hai yêu cầu đầu tiên đến cùng lúc không nạp mô hình hai lần.
    """
    global _engine_instance
    if _engine_instance is None:
        with _khoa_khoi_tao:
            if _engine_instance is None:
                _engine_instance = FaceEngine()
    return _engine_instance
