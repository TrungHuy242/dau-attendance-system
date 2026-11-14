"""API Endpoints cho Quà tặng sự kiện (docs/08 mục 7, BR-55)."""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.user import ROLE_ORGANIZER, User
from app.schemas.gift import (
    GiftGiveRequest,
    GiftListResponse,
    GiftRevokeRequest,
)
from app.services.gift_service import (
    get_event_gifts,
    give_gift,
    revoke_gift,
)

router = APIRouter(prefix="/events", tags=["Gifts"])


@router.get("/{id}/gifts", response_model=GiftListResponse)
def get_gifts_endpoint(
    id: str,
    organizer: User = Depends(require_roles([ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
) -> GiftListResponse:
    """Xem danh sách quà tặng sự kiện (Trưởng ban, GUESTS)."""
    return get_event_gifts(db, id, organizer)


@router.post(
    "/{id}/gifts",
    status_code=status.HTTP_201_CREATED,
)
def give_gift_endpoint(
    id: str,
    data: GiftGiveRequest,
    organizer: User = Depends(require_roles([ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
) -> Response:
    """Đánh dấu phát quà cho một người tham gia (Trưởng ban, GUESTS)."""
    give_gift(db, id, data.participant_id, organizer)
    return Response(status_code=status.HTTP_201_CREATED)


@router.delete(
    "/{id}/gifts/{participant_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def revoke_gift_endpoint(
    id: str,
    participant_id: str,
    data: GiftRevokeRequest,
    organizer: User = Depends(require_roles([ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
) -> Response:
    """Thu hồi/bỏ đánh dấu nhận quà (Trưởng ban, GUESTS). Cần lý do tối thiểu 5 ký tự."""
    revoke_gift(db, id, participant_id, organizer, data.reason)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

