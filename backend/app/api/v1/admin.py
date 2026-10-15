"""API Router dành riêng cho quản trị viên ngoài nhóm /users (chỉ ADMIN)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.user import ROLE_ADMIN
from app.schemas.overview import AdminOverviewResponse
from app.services import overview_service

router = APIRouter(prefix="/admin", tags=["Quản trị"], dependencies=[Depends(require_roles([ROLE_ADMIN]))])


@router.get("/overview", response_model=AdminOverviewResponse, summary="Số liệu tổng quan (MH-10)")
def get_admin_overview(db: Session = Depends(get_db)) -> AdminOverviewResponse:
    return overview_service.get_overview(db)
