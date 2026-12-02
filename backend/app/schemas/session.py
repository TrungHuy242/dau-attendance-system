"""Schemas dữ liệu cho Phiên check-in và Điểm danh thủ công (Chức năng 7)."""

from typing import Any, Literal, Optional
from pydantic import Field, field_validator, model_validator

from app.core.errors import ValidationException
from app.schemas.base import ApiSchema, UtcDateTime

MANUAL_REASONS = (
    "RECOGNITION_FAILED",
    "LIVENESS_FAILED",
    "CAMERA_ERROR",
    "NO_FACE_PROFILE",
    "PROFILE_DISABLED",
    "MANUAL_CHOICE",
)

ManualReasonType = Literal[
    "RECOGNITION_FAILED",
    "LIVENESS_FAILED",
    "CAMERA_ERROR",
    "NO_FACE_PROFILE",
    "PROFILE_DISABLED",
    "MANUAL_CHOICE",
]


class SessionStats(ApiSchema):
    """Thống kê điểm danh của phiên."""

    total: int = 0
    present: int = 0
    absent: int = 0
    by_face: int = 0
    by_manual: int = 0
    # Ra / vào: trong số người Có mặt, bao nhiêu người lượt cuối là VÀO (inside) / là RA (checked_out)
    inside: int = 0
    checked_out: int = 0


class CheckinSessionBrief(ApiSchema):
    """Thông tin rút gọn của phiên check-in gắn trong EventResponse."""

    id: str
    status: str


class SessionBaseResponse(ApiSchema):
    """Thông tin chi tiết phiên check-in — đủ 11 trường chuẩn camelCase."""

    id: str
    event_id: str
    event_code: str
    event_name: str
    organizer_id: str
    organizer_name: str
    status: str
    opened_at: UtcDateTime
    closed_at: Optional[UtcDateTime] = None
    confirmed_at: Optional[UtcDateTime] = None
    stats: SessionStats


class SessionResponse(SessionBaseResponse):
    """Phiên cho BAN TỔ CHỨC: thêm cài đặt camera. Người tham gia (`/me/sessions/{id}`) chỉ nhận `SessionBaseResponse`
    — không lộ cửa nào đang tắt chống giả mạo (BR-74)."""

    # Chống giả mạo theo từng cửa (docs/09 mục 3.4–3.5, BR-74, BR-77): PASSIVE | ACTION | OFF.
    liveness_mode_in: str = "PASSIVE"
    liveness_mode_out: str = "PASSIVE"
    # Có theo dõi check-out không (docs/09 mục 3.7, BR-79). False = phiên chỉ check-in.
    checkout_enabled: bool = False


class SessionCheckoutRequest(ApiSchema):
    """PUT /sessions/{id}/checkout — Trưởng ban bật / tắt theo dõi check-out (BR-79)."""

    enabled: bool


class SessionLivenessRequest(ApiSchema):
    """PUT /sessions/{id}/liveness — Trưởng ban đổi chế độ chống giả mạo của MỘT cửa (BR-74, BR-77)."""

    direction: Literal["IN", "OUT"]
    mode: Literal["PASSIVE", "ACTION", "OFF"]


class AttendanceRecordResponse(ApiSchema):
    """Bản ghi điểm danh của người tham gia — đủ 15 trường chuẩn camelCase."""

    id: str
    session_id: str
    participant_id: str
    full_name: str
    organization: str
    student_code: Optional[str] = None
    status: str
    source: Optional[str] = None
    manual_reason: Optional[str] = None
    reason_note: Optional[str] = None
    similarity_score: Optional[float] = None
    liveness_passed: Optional[bool] = None
    recorded_at: Optional[UtcDateTime] = None
    has_corrections: bool = False
    identity_verified: bool = False
    # Ra / vào (docs/09 mục 2) — tính từ recorded_at + attendance_movements, xem services/ra_vao.py
    inside: bool = False
    last_out_at: Optional[UtcDateTime] = None
    movement_count: int = 0
    presence_seconds: int = 0
    presence_estimated: bool = False
    early_leave: bool = False
    no_checkout: bool = False
    enough_presence: Optional[bool] = None


MOVEMENT_MANUAL_REASONS = MANUAL_REASONS + ("FORGOT_CHECKOUT",)
LY_DO_TOI_DA = 300


def _kiem_ly_do_tuy_chon(data: dict, details: dict) -> None:
    """N12 (28/11/2026): lý do chữ của check-in / check-out / vào lại thủ công là TÙY CHỌN — nguyên nhân đã chọn là đủ.

    Có ghi thì tối đa 300 ký tự; để trống thì lưu rỗng (dịch vụ đổi thành NULL). Sửa kết quả / sửa lượt SAU KHI XÁC NHẬN
    vẫn bắt buộc lý do (schema riêng, không qua hàm này).
    """
    r_note = data.get("reasonNote") if "reasonNote" in data else data.get("reason_note")
    if r_note is not None and not isinstance(r_note, str):
        details["reasonNote"] = "Lý do phải là chữ"
    elif r_note and len(r_note.strip()) > LY_DO_TOI_DA:
        details["reasonNote"] = "Lý do tối đa 300 ký tự"


class ManualMovementRequest(ApiSchema):
    """Body của check-out / vào lại thủ công (POST /sessions/{id}/attendance/manual-movement, BR-63)."""

    participant_id: str = ""
    direction: str = ""
    manual_reason: str = ""
    reason_note: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def check_all(cls, data: Any) -> Any:
        if isinstance(data, dict):
            details = {}
            p_id = data.get("participantId") if "participantId" in data else data.get("participant_id")
            if not p_id or not str(p_id).strip():
                details["participantId"] = "Chưa chọn người tham gia"
            if data.get("direction") not in ("IN", "OUT"):
                details["direction"] = "Chọn Vào hoặc Ra"
            m_reason = data.get("manualReason") if "manualReason" in data else data.get("manual_reason")
            if not m_reason or m_reason not in MOVEMENT_MANUAL_REASONS:
                details["manualReason"] = "Chọn một nguyên nhân"
            _kiem_ly_do_tuy_chon(data, details)
            if details:
                raise ValidationException(details=details)
        return data


class AttendanceMovementResponse(ApiSchema):
    """Một lượt trong dòng thời gian ra / vào của một người (GET /attendance/{recordId}/movements).

    Phần tử đầu là lượt VÀO đầu tiên (= bản ghi điểm danh, `id` = id bản ghi, `isFirst` = true).
    """

    id: str
    direction: str
    at: UtcDateTime
    source: str
    manual_reason: Optional[str] = None
    reason_note: Optional[str] = None
    actor_name: Optional[str] = None
    is_first: bool = False


class ManualAttendanceRequest(ApiSchema):
    """Body gửi lên khi điểm danh thủ công (POST /sessions/{id}/attendance/manual)."""

    participant_id: str = ""
    manual_reason: str = ""
    reason_note: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def check_all(cls, data: Any) -> Any:
        if isinstance(data, dict):
            details = {}
            p_id = data.get("participantId") if "participantId" in data else data.get("participant_id")
            if not p_id or not str(p_id).strip():
                details["participantId"] = "Chưa chọn người tham gia"

            m_reason = data.get("manualReason") if "manualReason" in data else data.get("manual_reason")
            if not m_reason or m_reason not in MANUAL_REASONS:
                details["manualReason"] = "Chọn một nguyên nhân"

            _kiem_ly_do_tuy_chon(data, details)

            if details:
                raise ValidationException(details=details)
        return data


class MyAttendanceSessionBrief(ApiSchema):
    """Thông tin rút gọn của phiên check-in trong lịch sử tham gia của tôi (6 trường)."""

    id: str
    event_id: str
    event_code: str
    event_name: str
    opened_at: UtcDateTime
    status: str


class MyAttendanceItem(ApiSchema):
    """Một phần tử trong danh sách lịch sử tham gia của tôi."""

    record: AttendanceRecordResponse
    session: MyAttendanceSessionBrief


class MySessionDetailResponse(ApiSchema):
    """Chi tiết kết quả tham gia của tôi ở một phiên check-in."""

    # Kiểu GỐC (11 trường): Pydantic xuất theo kiểu khai báo, nên cài đặt chống giả mạo không lọt ra người tham gia.
    session: SessionBaseResponse
    record: AttendanceRecordResponse


class PatchAttendanceRequest(ApiSchema):
    """Body gửi lên khi sửa kết quả điểm danh (PATCH /attendance/{recordId} - Chức năng 9)."""

    status: Optional[str] = None
    manual_reason: Optional[str] = None
    face_correction_kind: Optional[str] = None
    reason: Optional[str] = None


class AttendanceChangeResponse(ApiSchema):
    """Một dòng lịch sử sửa kết quả điểm danh (9 trường khớp attendanceChangeSchema - Chức năng 9)."""

    id: str
    record_id: str
    field: str
    old_value: Optional[str] = None
    new_value: Optional[str] = None
    reason: str
    face_correction_kind: Optional[str] = None
    changed_by_name: str
    changed_at: UtcDateTime




class MovementAddRequest(ApiSchema):
    """POST /attendance/{record_id}/movements — Trưởng ban thêm một lượt SAU khi phiên đã xác nhận (docs/09 BR-67)."""

    direction: Literal["IN", "OUT"]
    at: UtcDateTime
    reason: str = Field(..., max_length=300)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 5:
            raise ValueError("Lý do tối thiểu 5 ký tự")
        return v


class MovementDeleteRequest(ApiSchema):
    """DELETE /attendance/{record_id}/movements/{movement_id} — bắt buộc lý do (BR-67)."""

    reason: str = Field(..., max_length=300)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 5:
            raise ValueError("Lý do tối thiểu 5 ký tự")
        return v
