"""API Router Xem Nhật ký thao tác (chỉ ADMIN)."""

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.errors import ValidationException
from app.core.pagination import PaginationParams
from app.db.session import get_db
from app.models.user import ROLE_ADMIN
from app.schemas.admin import AuditLogResponse
from app.schemas.pagination import PaginatedResponse
from app.services import audit_service

router = APIRouter(
    prefix="/audit-logs",
    tags=["Nhật ký thao tác"],
    dependencies=[Depends(require_roles([ROLE_ADMIN]))],
)


def _thoi_diem_co_mui_gio(raw: Optional[str], ten: str, loi: dict) -> Optional[datetime]:
    """ISO 8601 BẮT BUỘC có múi giờ. Thiếu múi giờ thì không biết là giờ Việt Nam hay UTC — lọc lệch 7 tiếng."""
    if not raw:
        return None
    try:
        gia_tri = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        loi[ten] = "Sai định dạng ngày giờ"
        return None
    if gia_tri.tzinfo is None:
        loi[ten] = "Sai định dạng ngày giờ"
        return None
    return gia_tri


@router.get("", response_model=PaginatedResponse[AuditLogResponse])
def get_audit_logs_list(
    params: PaginationParams = Depends(),
    actor_role: Optional[str] = Query(None, alias="actorRole", description="Lọc theo vai trò người làm"),
    action: Optional[str] = Query(None, description="Lọc theo hành động"),
    target_type: Optional[str] = Query(None, alias="targetType", description="Lọc theo loại đối tượng"),
    from_str: Optional[str] = Query(None, alias="from", description="Từ thời điểm (ISO 8601)"),
    to_str: Optional[str] = Query(None, alias="to", description="Đến thời điểm (ISO 8601)"),
    db: Session = Depends(get_db),
):
    """Xem danh sách nhật ký thao tác: lọc actorRole, action, targetType, from, to; tìm kiếm; mới nhất trước."""
    from_time: Optional[datetime] = None
    to_time: Optional[datetime] = None
    time_details = {}

    from_time = _thoi_diem_co_mui_gio(from_str, "from", time_details)
    to_time = _thoi_diem_co_mui_gio(to_str, "to", time_details)

    if time_details:
        raise ValidationException(
            message="Tham số thời gian không hợp lệ. Vui lòng sử dụng định dạng ISO 8601.",
            details=time_details,
        )

    items, total = audit_service.list_audit_logs(
        db=db,
        page=params.page,
        page_size=params.page_size,
        actor_role=actor_role,
        action=action,
        target_type=target_type,
        from_time=from_time,
        to_time=to_time,
        search=params.search,
        sort=params.sort,
    )

    return PaginatedResponse(
        items=[AuditLogResponse.model_validate(log) for log in items],
        total=total,
        page=params.page,
        page_size=params.page_size,
    )
