"""API Router cho Người tham gia - Lịch sử tham gia của tôi (Chức năng 8)."""

from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.user import ROLE_PARTICIPANT, User
from app.schemas.session import MyAttendanceItem, MySessionDetailResponse
from app.services import session_service

router = APIRouter(prefix="/me", tags=["Lịch sử tham gia của tôi"])


# 1. GET /me/attendance - Người tham gia xem danh sách kết quả điểm danh của mình
@router.get("/attendance", response_model=List[MyAttendanceItem])
def get_my_attendance_history_endpoint(
    current_user: User = Depends(require_roles([ROLE_PARTICIPANT])),
    db: Session = Depends(get_db),
):
    """Lịch sử tham gia và điểm danh của người dùng hiện tại ở các phiên đã đóng."""
    return session_service.get_my_attendance_history(db=db, participant=current_user)


# 2. GET /me/sessions/{id} - Người tham gia xem chi tiết kết quả một phiên
@router.get("/sessions/{id}", response_model=MySessionDetailResponse)
def get_my_session_detail_endpoint(
    id: str,
    current_user: User = Depends(require_roles([ROLE_PARTICIPANT])),
    db: Session = Depends(get_db),
):
    """Chi tiết kết quả tham gia của người dùng hiện tại ở phiên check-in."""
    return session_service.get_my_session_detail(db=db, participant=current_user, session_id=id)
