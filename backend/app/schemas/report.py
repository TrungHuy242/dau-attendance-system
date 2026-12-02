"""Schema dữ liệu cho Báo cáo sự kiện và xuất danh sách (Chức năng 14 - UC-18, BR-20, BR-21).

Khớp hoàn toàn với frontend/src/shared/schemas/reports.ts:
- eventReportRowSchema (8 trường)
- eventReportSummarySchema (15 trường)
- eventReportResponseSchema (summary, rows)
"""

from typing import Dict, List, Optional

from app.schemas.base import ApiSchema, UtcDateTime


class EventReportRow(ApiSchema):
    """Một dòng người tham gia trong danh sách báo cáo (8 trường gốc + ra / vào, docs/09 mục 5)."""

    # id bản ghi điểm danh: màn báo cáo dùng để mở dòng thời gian (GET /attendance/{recordId}/movements)
    record_id: str
    participant_id: str
    full_name: str
    organization: str
    student_code: Optional[str] = None
    status: str
    source: Optional[str] = None
    manual_reason: Optional[str] = None
    recorded_at: Optional[UtcDateTime] = None
    # Ra / vào — xem services/ra_vao.py
    last_out_at: Optional[UtcDateTime] = None
    movement_count: int = 0
    presence_seconds: int = 0
    presence_estimated: bool = False
    early_leave: bool = False
    no_checkout: bool = False
    enough_presence: Optional[bool] = None


class EventReportSummary(ApiSchema):
    """Số liệu thống kê tổng hợp sự kiện (15 trường)."""

    event_id: str
    event_code: str
    event_name: str
    session_status: Optional[str] = None
    generated_at: UtcDateTime

    registered_count: int
    present_count: int
    absent_count: int
    by_face: int
    by_manual: int

    total_participations: int
    manual_participations: int
    manual_rate_percent: float
    manual_by_reason: Dict[str, int]

    # Số lần người quản lý phát hiện AI nhận nhầm người và sửa lại (Chức năng 9, BR-20)
    # Ghi chú: chỉ là số đã được phát hiện; những lần nhận nhầm không ai thấy thì không nằm trong số này.
    face_false_accept_count: int

    # Ra / vào (docs/09 mục 5) — chỉ tính trên người Có mặt
    inside_count: int = 0
    checked_out_count: int = 0
    early_leave_count: int = 0
    no_checkout_count: int = 0
    # BR-79: phiên chỉ check-in -> màn báo cáo ẩn các thẻ / cột ra / vào
    checkout_enabled: bool = True
    avg_presence_seconds: int = 0
    # BR-66: null khi sự kiện không đặt ngưỡng hoặc phiên còn mở (chưa kết luận)
    min_presence_percent: Optional[int] = None
    enough_presence_count: Optional[int] = None


class EventFlowBucket(ApiSchema):
    """Một khoảng thời gian trên biểu đồ lượt vào / ra."""

    start: UtcDateTime
    in_count: int
    out_count: int
    # Số người đang ở trong hội trường ở CUỐI khoảng này
    inside: int


class EventFlowResponse(ApiSchema):
    """GET /reports/events/{id}/flow — lượt vào / ra theo từng khoảng (docs/09 mục 5)."""

    bucket_minutes: int
    buckets: List[EventFlowBucket]


class EventReportResponse(ApiSchema):
    """Phản hồi đầy đủ của GET /api/reports/events/{id}."""

    summary: EventReportSummary
    rows: List[EventReportRow]


class MovementLogRow(ApiSchema):
    """Một lượt vào / ra trong "Nhật ký ra/vào" của sự kiện (docs/09 mục 5b, N11).

    Lượt VÀO đầu tiên lấy từ bản ghi điểm danh (`first_in = true`), các lượt sau từ `attendance_movements`.
    Không email / SĐT / MSSV — trang này để rà dòng người, không để liên hệ.
    """

    record_id: str
    participant_id: str
    full_name: str
    organization: str
    direction: str
    at: UtcDateTime
    source: str
    first_in: bool
    station_label: Optional[str] = None
    manual_reason: Optional[str] = None
    reason_note: Optional[str] = None
    actor_name: Optional[str] = None
