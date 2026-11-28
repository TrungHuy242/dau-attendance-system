"""API Router cho Báo cáo sự kiện và Xuất danh sách CSV (Chức năng 14 - UC-18, BR-20, BR-21)."""

from typing import List

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import require_ban_to_chuc
from app.core.errors import ForbiddenException
from app.db.session import get_db
from app.models.audit_log import ACTION_CONTACT_EXPORT, ACTION_REPORT_EXPORT, TARGET_TYPE_EVENT
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS
from app.models.user import ROLE_ADMIN, User
from app.schemas.report import EventFlowResponse, EventReportResponse, MovementLogRow
from app.services.audit_service import log_action
from app.services.event_service import lay_su_kien_trong_pham_vi
from app.services.report_service import (
    lay_luot_ra_vao,
    tao_file_csv_bao_cao,
    tao_file_csv_lien_he,
    tao_file_csv_luot_ra_vao,
    tinh_bao_cao,
    tinh_luong_ra_vao,
)


router = APIRouter(prefix="/reports", tags=["Báo cáo sự kiện"])


@router.get(
    "/events/{id}",
    response_model=EventReportResponse,
    status_code=status.HTTP_200_OK,
)
def get_event_report(
    id: str,
    user: User = Depends(require_ban_to_chuc(admin=True)),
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
    include_email: bool = Query(False, alias="includeEmail"),
    user: User = Depends(require_ban_to_chuc(admin=True)),
    db: Session = Depends(get_db),
):
    """Xuất danh sách người tham gia sự kiện ra file CSV mở được bằng Excel.
    
    Quy tắc:
    - includeEmail=False (mặc định): Trưởng ban, 2 nhóm, Admin đều được. Ghi REPORT_EXPORT.
    - includeEmail=True: Chỉ Trưởng ban và GUESTS. Admin và OPERATIONS -> 403. Ghi CONTACT_EXPORT.
    """
    if include_email:
        if ROLE_ADMIN in user.roles:
            raise ForbiddenException(message="Quản trị viên không có quyền xuất danh sách có email.")
        event = lay_su_kien_trong_pham_vi(
            db=db,
            event_id=id,
            user=user,
            for_update=False,
            nhom_duoc_phep=(EVENT_TEAM_GUESTS,),
        )
        report = tinh_bao_cao(db=db, event=event)
        p_ids = [row.participant_id for row in report.rows]
        emails = {}
        if p_ids:
            u_rows = db.query(User.id, User.email).filter(User.id.in_(p_ids)).all()
            emails = {uid: (em or "") for uid, em in u_rows}
        csv_content = tao_file_csv_bao_cao(report, emails=emails)
        action = ACTION_CONTACT_EXPORT
    else:
        event = lay_su_kien_trong_pham_vi(
            db=db,
            event_id=id,
            user=user,
            for_update=False,
            nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS),
        )
        report = tinh_bao_cao(db=db, event=event)
        csv_content = tao_file_csv_bao_cao(report)
        action = ACTION_REPORT_EXPORT

    # Ghi nhật ký xuất danh sách tham gia sự kiện ra khỏi hệ thống
    log_action(
        db=db,
        actor=user,
        action=action,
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


@router.get(
    "/events/{id}/contacts",
    status_code=status.HTTP_200_OK,
)
def export_event_contacts_csv(
    id: str,
    user: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Xuất Danh sách liên hệ (những người có contact_consent = True) ra file CSV.
    
    Quyền: Trưởng ban hoặc GUESTS. Admin và OPERATIONS -> 403.
    """
    if ROLE_ADMIN in user.roles:
        raise ForbiddenException(message="Quản trị viên không có quyền xuất danh sách liên hệ.")

    event = lay_su_kien_trong_pham_vi(
        db=db,
        event_id=id,
        user=user,
        for_update=False,
        nhom_duoc_phep=(EVENT_TEAM_GUESTS,),
    )
    csv_content = tao_file_csv_lien_he(db=db, event=event)

    log_action(
        db=db,
        actor=user,
        action=ACTION_CONTACT_EXPORT,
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
            "Content-Disposition": f'attachment; filename="lien-he-{event.code}.csv"',
        },
    )


@router.get("/events/{id}/flow", response_model=EventFlowResponse, status_code=status.HTTP_200_OK)
def get_event_flow(
    id: str,
    user: User = Depends(require_ban_to_chuc(admin=True)),
    db: Session = Depends(get_db),
):
    """Lượt vào / ra theo từng khoảng 10 phút cho biểu đồ (docs/09 mục 5). Quyền như GET báo cáo."""
    event = lay_su_kien_trong_pham_vi(
        db=db, event_id=id, user=user, for_update=False, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS)
    )
    return tinh_luong_ra_vao(db=db, event=event)


@router.get("/events/{id}/movements", response_model=List[MovementLogRow])
def list_event_movements(
    id: str,
    user: User = Depends(require_ban_to_chuc(admin=True)),
    db: Session = Depends(get_db),
):
    """Nhật ký ra/vào của sự kiện (docs/09 mục 5b): mọi lượt vào / ra theo thời gian. Quyền như xem báo cáo."""
    event = lay_su_kien_trong_pham_vi(
        db=db, event_id=id, user=user, for_update=False, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS)
    )
    return lay_luot_ra_vao(db=db, event=event)


@router.get("/events/{id}/movements/export", status_code=status.HTTP_200_OK)
def export_event_movements_csv(
    id: str,
    user: User = Depends(require_ban_to_chuc(admin=True)),
    db: Session = Depends(get_db),
):
    """Xuất CSV "Lượt ra vào" (mỗi lượt một dòng). Quyền như xuất danh sách thường, ghi REPORT_EXPORT."""
    event = lay_su_kien_trong_pham_vi(
        db=db, event_id=id, user=user, for_update=False, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS)
    )
    csv_content = tao_file_csv_luot_ra_vao(db=db, event=event)
    log_action(
        db=db,
        actor=user,
        action=ACTION_REPORT_EXPORT,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
        reason="Lượt ra vào",
    )
    db.commit()
    return Response(
        content=csv_content.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="luot-ra-vao-{event.code}.csv"'},
    )
