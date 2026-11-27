"""Module dùng chung ghi nhận bản ghi điểm danh khuôn mặt (Chức năng 12 & 13).

Chỗ DUY NHẤT trong toàn bộ code ghi nhận bản ghi điểm danh FACE.
"""

from datetime import datetime
from typing import Optional

from app.models.session import (
    ATTENDANCE_SOURCE_FACE,
    ATTENDANCE_STATUS_PRESENT,
    AttendanceRecord,
)


def ep_diem(x: Optional[float]) -> Optional[float]:
    """Độ giống cosine nằm trong [-1, 1], frontend chỉ nhận [0, 1]: ép vào [0, 1] trước khi trả ra.

    Không ép thì một người KHÁC HẲN đứng vào giữa thử thách cho điểm âm, phản hồi LIVENESS_FAILED bị frontend
    coi là sai định dạng — màn hình báo lỗi đúng lúc phải báo "đổi người".
    """
    if x is None:
        return None
    return round(max(0.0, min(1.0, float(x))), 4)


def ghi_nhan_khuon_mat(
    record: AttendanceRecord,
    similarity: float,
    recorded_at: datetime,
    identity_verified: bool = False,
    liveness_passed: bool = True,
) -> None:
    """Chỗ DUY NHẤT trong toàn bộ code ghi nhận bản ghi điểm danh FACE.

    `liveness_passed=False`: cửa đang TẮT chống giả mạo (BR-74) — ghi nhận không qua thử thách, báo cáo phân biệt được.
    """
    record.status = ATTENDANCE_STATUS_PRESENT
    record.source = ATTENDANCE_SOURCE_FACE
    record.similarity_score = ep_diem(similarity)
    record.liveness_passed = liveness_passed
    record.recorded_at = recorded_at
    record.identity_verified = identity_verified
