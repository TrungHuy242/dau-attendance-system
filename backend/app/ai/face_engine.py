"""Module FaceEngine tích hợp YuNet (phát hiện) và SFace (nhận diện) bằng OpenCV (Chức năng 10)."""

import logging
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import cv2
import numpy as np

from app.core.config import settings
from app.core.errors import InternalServerException

logger = logging.getLogger(__name__)

# Tên file mô hình chuẩn
YUNET_FILENAME = "face_detection_yunet_2023mar.onnx"
SFACE_FILENAME = "face_recognition_sface_2021dec.onnx"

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


class BaseFaceEngine:
    """Interface cơ sở cho FaceEngine để cho phép mock trong test."""

    def phan_tich(self, anh: np.ndarray) -> KetQuaPhanTich:
        raise NotImplementedError

    def do_giong(self, a: np.ndarray, b: np.ndarray) -> float:
        raise NotImplementedError


class FaceEngine(BaseFaceEngine):
    """FaceEngine dùng OpenCV DNN: YuNet phát hiện + SFace trích xuất đặc trưng."""

    def __init__(self, model_dir: Optional[str] = None) -> None:
        # YuNet / SFace của OpenCV KHÔNG an toàn khi nhiều luồng dùng chung: luồng này gọi setInputSize
        # chen vào giữa lúc luồng khác detect -> tiến trình chết hẳn (đã tái hiện: 8 luồng x 300 lần gọi).
        # FastAPI chạy endpoint đồng bộ trên nhiều luồng, nên mọi lần dùng mô hình phải đi qua khóa này.
        self._khoa = threading.Lock()
        m_dir = Path(model_dir or settings.FACE_MODEL_DIR)
        yunet_path = m_dir / YUNET_FILENAME
        sface_path = m_dir / SFACE_FILENAME

        if not yunet_path.exists() or not sface_path.exists():
            msg = "Chưa cài mô hình nhận diện. Chạy python -m app.commands.tai_mo_hinh."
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
            logger.info("Nạp thành công mô hình YuNet và SFace từ %s", m_dir)
        except Exception as exc:
            logger.error("Không thể khởi tạo mô hình OpenCV Face: %s", exc)
            raise InternalServerException(
                message="Chưa cài mô hình nhận diện. Chạy python -m app.commands.tai_mo_hinh."
            ) from exc

    def phan_tich(self, anh: np.ndarray) -> KetQuaPhanTich:
        """Phân tích ảnh khuôn mặt kiểm tra chất lượng và trích xuất đặc trưng 128 số."""
        with self._khoa:
            return self._phan_tich_khong_khoa(anh)

    def _phan_tich_khong_khoa(self, anh: np.ndarray) -> KetQuaPhanTich:
        """Thân của phan_tich — CHỈ gọi khi đang giữ self._khoa."""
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

        # 2. Kiểm tra nhiều hơn 1 khuôn mặt
        if len(mat_hop_le) > 1:
            return KetQuaPhanTich(van_de=ISSUE_MULTIPLE_FACES)

        face = mat_hop_le[0]
        w_box = float(face[2])
        h_box = float(face[3])

        # 3. Cạnh ngắn của khung mặt nhỏ hơn FACE_MIN_SIZE_PX (80 px)
        if min(w_box, h_box) < settings.FACE_MIN_SIZE_PX:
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
        if laplacian_var < settings.FACE_BLUR_MIN_VARIANCE:
            return KetQuaPhanTich(van_de=ISSUE_BLURRY)

        # 5. Đạt cả 4 bước -> Căn chỉnh (alignCrop) và trích xuất đặc trưng (feature)
        aligned = self.recognizer.alignCrop(anh, face)
        feature = self.recognizer.feature(aligned)

        # Chuẩn hóa L2 vector 128 số
        vec = feature.flatten().astype(np.float32)
        norm = np.linalg.norm(vec)
        if norm > 0:
            vec = vec / norm

        return KetQuaPhanTich(van_de=None, dac_trung=vec)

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
