"""API Router cho Báo cáo sự kiện và Xuất danh sách CSV (Chức năng 14 - UC-18, BR-20, BR-21)."""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.audit_log import ACTION_REPORT_EXPORT, TARGET_TYPE_EVENT
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, User
from app.schemas.report import EventReportResponse
from app.services.audit_service import log_action
from app.services.event_service import lay_su_kien_trong_pham_vi
from app.services.report_service import tao_file_csv_bao_cao, tinh_bao_cao


router = APIRouter(prefix="/reports", tags=["Báo cáo sự kiện"])


@router.get(
    "/events/{id}",
    response_model=EventReportResponse,
    status_code=status.HTTP_200_OK,
)
def get_event_report(
    id: str,
    user: User = Depends(require_roles([ROLE_ADMIN, ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
):
    """Lấy báo cáo và số liệu thống kê điểm danh của một sự kiện (UC-18, BR-20, BR-21).
    
    Quyền:
    - ADMIN xem được mọi sự kiện.
    - ORGANIZER xem được sự kiện do mình quản lý; sự kiện người khác -> 403 (nếu đã công bố) / 404 (nếu bản nháp).
    - Chỉ có vai trò PARTICIPANT -> 403.
    """
    event = lay_su_kien_trong_pham_vi(
        db=db,
        event_id=id,
        user=user,
        for_update=False,
        nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS),
    )
    return tinh_bao_cao(db=db, event=event)


@router.get(
    "/events/{id}/export",
    status_code=status.HTTP_200_OK,
)
def export_event_report_csv(
    id: str,
    user: User = Depends(require_roles([ROLE_ADMIN, ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
):
    """Xuất danh sách người tham gia sự kiện ra file CSV mở được bằng Excel.
    
    Quyền và phạm vi giống như xem báo cáo.
    Ghi nhật ký REPORT_EXPORT (target_type = "Event", target_label = "<mã> · <tên>").
    """
    event = lay_su_kien_trong_pham_vi(
        db=db,
        event_id=id,
        user=user,
        for_update=False,
        nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS),
    )
    report = tinh_bao_cao(db=db, event=event)
    csv_content = tao_file_csv_bao_cao(report)

    # Ghi nhật ký xuất danh sách tham gia sự kiện ra khỏi hệ thống
    log_action(
        db=db,
        actor=user,
        action=ACTION_REPORT_EXPORT,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
        reason=None,
    )
    db.commit()

    return Response(
        content=csv_content.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="danh-sach-{event.code}.csv"',
        },
    )
