"""Bộ máy thử thách chống giả mạo (LivenessEngine) dùng MediaPipe Face Landmarker (Chức năng 11 & 12)."""

import logging
import math
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import cv2
import mediapipe as mp
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision
import numpy as np

from app.core.config import settings
from app.core.errors import InternalServerException

logger = logging.getLogger(__name__)

# Kết quả chấm thử thách
KQ_DAT = "DAT"
KQ_CHO = "CHO"

# Loại thử thách
CHALLENGE_BLINK = "BLINK"
CHALLENGE_TURN_LEFT = "TURN_LEFT"
CHALLENGE_TURN_RIGHT = "TURN_RIGHT"
VALID_CHALLENGE_TYPES = {CHALLENGE_BLINK, CHALLENGE_TURN_LEFT, CHALLENGE_TURN_RIGHT}
CAC_LOAI_THU_THACH = (CHALLENGE_BLINK, CHALLENGE_TURN_LEFT, CHALLENGE_TURN_RIGHT)

# Kết quả một khung của thử thách lúc gửi khuôn mặt — khớp ENROLL_LIVENESS_OUTCOME ở frontend
ENROLL_NO_FACE = "NO_FACE"
ENROLL_MULTIPLE_FACES = "MULTIPLE_FACES"
ENROLL_CHALLENGE_PENDING = "CHALLENGE_PENDING"
ENROLL_LIVENESS_FAILED = "LIVENESS_FAILED"
ENROLL_PASSED = "PASSED"


@dataclass
class KetQuaDo:
    """Kết quả đo đạc từ một khung hình."""

    so_mat: int
    do_nham_mat: float = 0.0
    goc_quay: float = 0.0
    tam_mat: Optional[tuple[float, float]] = None


def trong_vung_giua(tam_mat: Optional[tuple[float, float]]) -> bool:
    """Kiểm tra tâm khuôn mặt có nằm trong vùng giữa khung hình không (Chức năng 12).

    Vùng giữa rộng CENTER_ZONE_WIDTH_RATIO (0.5) × cao CENTER_ZONE_HEIGHT_RATIO (0.7).
    Khớp đúng với CENTER_ZONE ở frontend/src/shared/constants/camera.ts.
    """
    if tam_mat is None:
        return False
    cx, cy = tam_mat
    w = settings.CENTER_ZONE_WIDTH_RATIO
    h = settings.CENTER_ZONE_HEIGHT_RATIO
    x_min = (1.0 - w) / 2.0
    x_max = (1.0 + w) / 2.0
    y_min = (1.0 - h) / 2.0
    y_max = (1.0 + h) / 2.0
    return x_min <= cx <= x_max and y_min <= cy <= y_max


def dat_tu_the_ban_dau(ket_qua_do: KetQuaDo) -> bool:
    """Pha 1: chỉ mở thử thách khi người đứng trước camera MỞ MẮT và NHÌN THẲNG (dùng chung chức năng 11, 12).

    Không kiểm bước này thì một tấm ảnh in chụp lúc đang nhắm mắt qua ngay thử thách BLINK ở khung đầu
    tiên của pha 2, ảnh đang quay đầu qua ngay TURN_LEFT / TURN_RIGHT — kiểm danh tính ở mọi khung không
    chặn được vì đó vẫn đúng là mặt người ấy.
    """
    return (
        ket_qua_do.do_nham_mat < settings.LIVENESS_OPEN_EYE_MAX
        and abs(ket_qua_do.goc_quay) < settings.LIVENESS_FRONTAL_MAX_DEG
    )


def cham_thu_thach(loai: str, ket_qua_do: KetQuaDo) -> str:
    """Chấm thử thách chống giả mạo (dùng chung cho Chức năng 11 và 12).

    Quy ước dấu của góc quay (yaw):
    - Đứng trước webcam không lật gương:
      + Quay đầu sang TRÁI của chính mình (mũi hướng sang bên phải khung hình): góc quay DƯƠNG (>= +LIVENESS_YAW_DEG).
      + Quay đầu sang PHẢI của chính mình (mũi hướng sang bên trái khung hình): góc quay ÂM (<= -LIVENESS_YAW_DEG).
    - Chớp mắt (BLINK): độ nhắm mắt (eyeBlinkLeft hoặc eyeBlinkRight) >= LIVENESS_BLINK_SCORE (mặc định 0.5).
    """
    if loai == CHALLENGE_BLINK:
        if ket_qua_do.do_nham_mat >= settings.LIVENESS_BLINK_SCORE:
            return KQ_DAT
        return KQ_CHO
    elif loai == CHALLENGE_TURN_LEFT:
        if ket_qua_do.goc_quay >= settings.LIVENESS_YAW_DEG:
            return KQ_DAT
        return KQ_CHO
    elif loai == CHALLENGE_TURN_RIGHT:
        if ket_qua_do.goc_quay <= -settings.LIVENESS_YAW_DEG:
            return KQ_DAT
        return KQ_CHO
    return KQ_CHO


class BaseLivenessEngine:
    """Interface cơ sở cho LivenessEngine để cho phép mock trong test."""

    def do(self, anh: np.ndarray) -> KetQuaDo:
        raise NotImplementedError


class LivenessEngine(BaseLivenessEngine):
    """LivenessEngine dùng MediaPipe Face Landmarker để phát hiện chớp mắt và hướng quay đầu."""

    def __init__(self, model_path: Optional[str] = None) -> None:
        # Bắt buộc bọc bằng threading.Lock vì mô hình dùng chung giữa các luồng không an toàn
        self._khoa = threading.Lock()
        p = Path(model_path or (Path(settings.FACE_MODEL_DIR) / settings.LIVENESS_MODEL_FILENAME))

        if not p.exists():
            msg = "Chưa cài mô hình nhận diện. Chạy python -m app.commands.tai_mo_hinh."
            logger.error("Thiếu file mô hình liveness: %s", p)
            raise InternalServerException(message=msg)

        base_options = mp_python.BaseOptions(model_asset_path=str(p))
        options = vision.FaceLandmarkerOptions(
            base_options=base_options,
            running_mode=vision.RunningMode.IMAGE,
            num_faces=2,
            output_face_blendshapes=True,
            output_facial_transformation_matrixes=True,
        )
        self._landmarker = vision.FaceLandmarker.create_from_options(options)

    def do(self, anh: np.ndarray) -> KetQuaDo:
        """Đo số mặt, độ nhắm mắt và góc quay đầu từ một khung hình BGR."""
        with self._khoa:
            # OpenCV BGR -> RGB
            rgb_frame = cv2.cvtColor(anh, cv2.COLOR_BGR2RGB)
            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)
            res = self._landmarker.detect(mp_image)

            so_mat = len(res.face_landmarks) if res.face_landmarks else 0
            if so_mat == 0:
                return KetQuaDo(so_mat=0, do_nham_mat=0.0, goc_quay=0.0)
            if so_mat > 1:
                return KetQuaDo(so_mat=so_mat, do_nham_mat=0.0, goc_quay=0.0)

            # Lấy độ nhắm mắt từ blendshapes
            blink_left = 0.0
            blink_right = 0.0
            if res.face_blendshapes and len(res.face_blendshapes) > 0:
                for cat in res.face_blendshapes[0]:
                    if cat.category_name == "eyeBlinkLeft":
                        blink_left = cat.score
                    elif cat.category_name == "eyeBlinkRight":
                        blink_right = cat.score
            do_nham_mat = max(blink_left, blink_right)

            # Lấy góc quay (yaw) từ ma trận biến đổi 4x4
            goc_quay = 0.0
            if res.facial_transformation_matrixes and len(res.facial_transformation_matrixes) > 0:
                matrix = np.array(res.facial_transformation_matrixes[0])
                if matrix.size == 16:
                    matrix = matrix.reshape((4, 4))
                R = matrix[:3, :3]
                angles, _, _, _, _, _ = cv2.RQDecomp3x3(R)
                yaw = float(angles[1])
                if not math.isnan(yaw):
                    goc_quay = yaw

            # Tính tâm khung mặt từ min/max tọa độ các điểm mặt (0..1)
            tam_mat: Optional[tuple[float, float]] = None
            if res.face_landmarks and len(res.face_landmarks) > 0:
                lms = res.face_landmarks[0]
                min_x = min(lm.x for lm in lms)
                max_x = max(lm.x for lm in lms)
                min_y = min(lm.y for lm in lms)
                max_y = max(lm.y for lm in lms)
                tam_mat = (float((min_x + max_x) / 2.0), float((min_y + max_y) / 2.0))

            return KetQuaDo(
                so_mat=1,
                do_nham_mat=float(do_nham_mat),
                goc_quay=goc_quay,
                tam_mat=tam_mat,
            )


# Singleton instance có cache tương tự get_face_engine
_liveness_engine_instance: Optional[BaseLivenessEngine] = None
_liveness_engine_lock = threading.Lock()


def get_liveness_engine() -> BaseLivenessEngine:
    """Dependency cung cấp LivenessEngine cho FastAPI."""
    global _liveness_engine_instance
    if _liveness_engine_instance is None:
        with _liveness_engine_lock:
            if _liveness_engine_instance is None:
                _liveness_engine_instance = LivenessEngine()
    return _liveness_engine_instance
