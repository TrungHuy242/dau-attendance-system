"""API Endpoints cho Khách mời sự kiện (docs/08 mục 7, BR-54)."""

from typing import List

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.user import ROLE_ORGANIZER, User
from app.schemas.invitation import (
    InvitationCreateRequest,
    InvitationImportRequest,
    InvitationImportResult,
    InvitationResponse,
    InvitationUpdateRequest,
)
from app.services.invitation_service import (
    create_invitation,
    delete_invitation,
    get_event_invitations,
    import_invitations,
    update_invitation,
)

router = APIRouter(prefix="/events", tags=["Invitations"])


@router.get("/{id}/invitations", response_model=List[InvitationResponse])
def get_invitations_endpoint(
    id: str,
    organizer: User = Depends(require_roles([ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
) -> List[InvitationResponse]:
    """Xem danh sách khách mời (Trưởng ban, OPERATIONS, GUESTS). OPERATIONS không thấy email."""
    return get_event_invitations(db, id, organizer)


@router.post(
    "/{id}/invitations",
    response_model=InvitationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_invitation_endpoint(
    id: str,
    data: InvitationCreateRequest,
    organizer: User = Depends(require_roles([ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
) -> InvitationResponse:
    """Thêm một khách mời (Trưởng ban, GUESTS). Trùng email -> 409."""
    return create_invitation(db, id, organizer, data)


@router.post(
    "/{id}/invitations/import",
    response_model=InvitationImportResult,
    status_code=status.HTTP_200_OK,
)
def import_invitations_endpoint(
    id: str,
    data: InvitationImportRequest,
    organizer: User = Depends(require_roles([ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
) -> InvitationImportResult:
    """Nhập danh sách khách mời tối đa 200 dòng (Trưởng ban, GUESTS)."""
    return import_invitations(db, id, organizer, data)


@router.patch("/{id}/invitations/{invitation_id}", response_model=InvitationResponse)
def update_invitation_endpoint(
    id: str,
    invitation_id: str,
    data: InvitationUpdateRequest,
    organizer: User = Depends(require_roles([ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
) -> InvitationResponse:
    """Cập nhật thông tin khách mời (Trưởng ban, GUESTS). Trùng email -> 409, không tìm thấy -> 404."""
    return update_invitation(db, id, invitation_id, organizer, data)


@router.delete(
    "/{id}/invitations/{invitation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_invitation_endpoint(
    id: str,
    invitation_id: str,
    organizer: User = Depends(require_roles([ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
) -> None:
    """Xóa khách mời khỏi sự kiện (Trưởng ban, GUESTS). Không tìm thấy -> 404."""
    delete_invitation(db, id, invitation_id, organizer)

