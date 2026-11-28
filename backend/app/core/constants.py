"""Hằng nghiệp vụ dùng chung giữa các tầng (schema, service).

Đặt ở `app/core` để tầng dưới (schema) không phải import từ tầng trên (service).
"""

# Độ dài tối thiểu khi ĐẶT mật khẩu mới (tạo tài khoản, đổi mật khẩu). Không áp lúc đăng nhập:
# tài khoản mẫu đang dùng "123456". Khớp MIN_PASSWORD_LENGTH của frontend.
MIN_PASSWORD_LENGTH = 8

# Trần số người tối đa của một sự kiện (MH-21). Không có trần thì số rất lớn vượt kiểu INTEGER của
# PostgreSQL -> lỗi 500 thay vì báo dưới ô. Khớp EVENT_CAPACITY_MAX của frontend.
EVENT_CAPACITY_MAX = 100_000

# ---------------------------------------------------------------------------
# Nhãn tiếng Việt cho file xuất danh sách (Chức năng 14) — khớp *_LABEL ở
# frontend/src/shared/constants/attendance.ts. Mã trạng thái / nguồn / nguyên nhân KHÔNG khai lại ở
# đây: lấy từ app/models/session.py (một nơi duy nhất, khai hai nơi thì sớm muộn lệch nhau).
# ---------------------------------------------------------------------------
from app.models.session import (  # noqa: E402
    ALL_MANUAL_REASONS,
    ATTENDANCE_SOURCE_FACE,
    ATTENDANCE_SOURCE_MANUAL,
    ATTENDANCE_STATUS_ABSENT,
    ATTENDANCE_STATUS_PRESENT,
    MANUAL_REASON_CAMERA_ERROR,
    MANUAL_REASON_LIVENESS_FAILED,
    MANUAL_REASON_MANUAL_CHOICE,
    MANUAL_REASON_NO_FACE_PROFILE,
    MANUAL_REASON_PROFILE_DISABLED,
    MANUAL_REASON_RECOGNITION_FAILED,
)

ATTENDANCE_STATUS_LABEL = {
    ATTENDANCE_STATUS_PRESENT: "Có mặt",
    ATTENDANCE_STATUS_ABSENT: "Vắng",
}

ATTENDANCE_SOURCE_LABEL = {
    ATTENDANCE_SOURCE_FACE: "Khuôn mặt",
    ATTENDANCE_SOURCE_MANUAL: "Thủ công",
}

MANUAL_REASON_LABEL = {
    MANUAL_REASON_RECOGNITION_FAILED: "Nhận diện thất bại",
    MANUAL_REASON_LIVENESS_FAILED: "Không qua kiểm tra người thật",
    MANUAL_REASON_CAMERA_ERROR: "Lỗi camera",
    MANUAL_REASON_NO_FACE_PROFILE: "Chưa có hồ sơ khuôn mặt",
    MANUAL_REASON_PROFILE_DISABLED: "Hồ sơ khuôn mặt bị vô hiệu hóa",
    MANUAL_REASON_MANUAL_CHOICE: "Người quản lý chủ động chọn",
}

def ly_do_nhat_ky_thu_cong(manual_reason: str, reason_note: "str | None") -> str:
    """Câu ghi vào nhật ký cho thao tác thủ công (N12: lý do chữ tùy chọn) — có ghi chú thì dùng ghi chú, không thì tên
    nguyên nhân, để dòng nhật ký không bao giờ trống."""
    if reason_note:
        return reason_note
    if manual_reason == "FORGOT_CHECKOUT":
        return "Quên check-out"
    return MANUAL_REASON_LABEL.get(manual_reason, manual_reason)


__all__ = [
    "ly_do_nhat_ky_thu_cong",
    "MIN_PASSWORD_LENGTH",
    "ALL_MANUAL_REASONS",
    "ATTENDANCE_STATUS_LABEL",
    "ATTENDANCE_SOURCE_LABEL",
    "MANUAL_REASON_LABEL",
]
