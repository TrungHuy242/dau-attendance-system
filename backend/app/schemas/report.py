"""Schema dữ liệu cho Báo cáo sự kiện và xuất danh sách (Chức năng 14 - UC-18, BR-20, BR-21).

Khớp hoàn toàn với frontend/src/shared/schemas/reports.ts:
- eventReportRowSchema (8 trường)
- eventReportSummarySchema (15 trường)
- eventReportResponseSchema (summary, rows)
"""

from typing import Dict, List, Optional

from app.schemas.base import ApiSchema, UtcDateTime


class EventReportRow(ApiSchema):
    """Một dòng người tham gia trong danh sách báo cáo (8 trường)."""

    participant_id: str
    full_name: str
    organization: str
    student_code: Optional[str] = None
    status: str
    source: Optional[str] = None
    manual_reason: Optional[str] = None
    recorded_at: Optional[UtcDateTime] = None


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


class EventReportResponse(ApiSchema):
    """Phản hồi đầy đủ của GET /api/reports/events/{id}."""

    summary: EventReportSummary
    rows: List[EventReportRow]
