"""API Router cho Đăng ký sự kiện (Chức năng 6)."""

from typing import List, Optional

from fastapi import APIRouter, Body, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.errors import ForbiddenException
from app.models.audit_log import ACTION_CONTACT_EXPORT, TARGET_TYPE_EVENT
from app.models.event_member import EVENT_TEAM_GUESTS
from app.db.session import get_db
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User
from app.schemas.registration import ContactConsentWithdrawRequest, MyRegistration, RegisterEventRequest, RegistrationRow
from app.services import event_registration_service
from app.services.audit_service import log_action
from app.services.event_service import lay_su_kien_trong_pham_vi

router = APIRouter(tags=["Đăng ký sự kiện"])


# 1. POST /events/{id}/registrations - Người tham gia đăng ký sự kiện
@router.post(
    "/events/{id}/registrations",
    response_model=MyRegistration,
    status_code=status.HTTP_201_CREATED,
)
def register_event(
    id: str,
    data: Optional[RegisterEventRequest] = Body(None),
    participant: User = Depends(require_roles([ROLE_PARTICIPANT])),
    db: Session = Depends(get_db),
):
    """Người tham gia đăng ký sự kiện. Danh tính lấy từ token; body chỉ mang câu trả lời biểu mẫu (docs/09 mục 4)."""
    return event_registration_service.register_event(
        db=db, participant=participant, event_id=id, form_answers=data.form_answers if data else None
    )


# 2. DELETE /events/{id}/registrations/me - Người tham gia hủy đăng ký sự kiện của mình
@router.delete(
    "/events/{id}/registrations/me",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def cancel_registration(
    id: str,
    participant: User = Depends(require_roles([ROLE_PARTICIPANT])),
    db: Session = Depends(get_db),
):
    """Hủy đăng ký trước hạn (chỗ trống được trả lại ngay)."""
    event_registration_service.cancel_registration(db=db, participant=participant, event_id=id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# 3. GET /me/registrations - Danh sách sự kiện người dùng đã đăng ký
@router.get("/me/registrations", response_model=List[MyRegistration])
def get_my_registrations(
    participant: User = Depends(require_roles([ROLE_PARTICIPANT])),
    db: Session = Depends(get_db),
):
    """Lấy danh sách các sự kiện mà người dùng hiện tại đã đăng ký, sắp theo startsAt tăng dần."""
    return event_registration_service.get_my_registrations(db=db, participant=participant)


# 4. GET /events/{id}/registrations - Người quản lý hoặc Admin xem danh sách đăng ký sự kiện
@router.get("/events/{id}/registrations", response_model=List[RegistrationRow])
def get_event_registrations(
    id: str,
    user: User = Depends(require_roles([ROLE_ORGANIZER, ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Xem danh sách đăng ký của một sự kiện (chỉ Organizer chủ hoặc Admin)."""
    return event_registration_service.get_event_registrations(db=db, event_id=id, user=user)


# 5. DELETE /events/{id}/registrations/{registration_id}/contact-consent - Gỡ đồng ý nhận email
@router.delete(
    "/events/{id}/registrations/{registration_id}/contact-consent",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def withdraw_contact_consent(
    id: str,
    registration_id: str,
    data: ContactConsentWithdrawRequest,
    user: User = Depends(require_roles([ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
):
    """Trưởng ban hoặc Nhóm Mời khách gỡ đồng ý nhận email của người tham gia."""
    event_registration_service.withdraw_contact_consent(
        db=db,
        event_id=id,
        registration_id=registration_id,
        user=user,
        reason=data.reason,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# 6. GET /events/{id}/registrations/export - CSV danh sách đăng ký kèm câu trả lời biểu mẫu (docs/09 BR-85)
@router.get("/events/{id}/registrations/export", status_code=status.HTTP_200_OK)
def export_event_registrations(
    id: str,
    user: User = Depends(require_roles([ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
):
    """Chỉ Trưởng ban và Nhóm Mời khách (những người vốn thấy email, BR-84). Ghi CONTACT_EXPORT vì file có email."""
    if ROLE_ADMIN in user.roles:
        raise ForbiddenException(message="Quản trị viên không có quyền xuất danh sách đăng ký có email.")
    event = lay_su_kien_trong_pham_vi(db, id, user, for_update=False, nhom_duoc_phep=(EVENT_TEAM_GUESTS,))
    csv_content = event_registration_service.tao_file_csv_dang_ky(db, event)
    log_action(
        db=db,
        actor=user,
        action=ACTION_CONTACT_EXPORT,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
        reason="Danh sách đăng ký kèm câu trả lời",
    )
    db.commit()
    return Response(
        content=csv_content.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="dang-ky-{event.code}.csv"'},
    )
