"""Service ghi và truy vấn nhật ký thao tác (Audit Logs)."""

from datetime import datetime
from typing import List, Optional, Tuple

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.pagination import LIKE_ESCAPE, like_pattern, paginate, parse_sort
from app.models.audit_log import AuditLog, get_highest_role
from app.models.user import User


# Cot target_label la String(255) (models/audit_log.py).
_DO_DAI_NHAN = 255


def nhan_tai_su_kien(ma_su_kien: str, *phan: str) -> str:
    """Nhan doi tuong cho thao tac XAY RA TAI MOT SU KIEN (check-in thu cong, sua ket qua, xac minh):
    ma su kien dung dau, vd "SK-2026-027 · Tran Sinh Vien · Khoa Kien truc". Khong co ma su kien thi admin
    khong biet dong nhat ky thuoc su kien nao khi nhieu su kien chay cung luc (test tay chuc nang 9, 12/11/2026).
    Cat ve 255 ky tu cho vua cot."""
    return " · ".join([ma_su_kien, *(p for p in phan if p)])[:_DO_DAI_NHAN]


def log_action(
    db: Session,
    actor: User,
    action: str,
    target_type: str,
    target_id: str,
    target_label: str,
    reason: Optional[str] = None,
) -> AuditLog:
    """Tạo dòng nhật ký thao tác và thêm vào session hiện tại (CHỈ add, KHÔNG commit).
    
    Quy tắc (BR-31, BR-32):
    - Chụp lại tên và vai trò cao nhất của người làm tại thời điểm thao tác.
    - Không commit riêng lẻ mà commit chung transaction với thao tác nghiệp vụ.
    - Không bao giờ ghi mật khẩu, mật khẩu tạm vào nhật ký.
    """
    highest_role = get_highest_role(actor.roles)
    audit = AuditLog(
        actor_id=actor.id,
        actor_name=actor.full_name,
        actor_role=highest_role,
        action=action,
        target_type=target_type,
        target_id=target_id,
        target_label=target_label,
        reason=reason.strip() if reason and reason.strip() else None,
    )
    db.add(audit)
    return audit


def list_audit_logs(
    db: Session,
    page: int,
    page_size: int,
    actor_role: Optional[str] = None,
    action: Optional[str] = None,
    target_type: Optional[str] = None,
    from_time: Optional[datetime] = None,
    to_time: Optional[datetime] = None,
    search: Optional[str] = None,
    sort: Optional[str] = None,
) -> Tuple[List[AuditLog], int]:
    """Truy vấn danh sách nhật ký thao tác có bộ lọc, tìm kiếm và phân trang."""
    query = select(AuditLog)

    if actor_role:
        query = query.where(AuditLog.actor_role == actor_role.strip())
    if action:
        query = query.where(AuditLog.action == action.strip())
    if target_type:
        query = query.where(AuditLog.target_type == target_type.strip())
    if from_time:
        query = query.where(AuditLog.created_at >= from_time)
    if to_time:
        query = query.where(AuditLog.created_at <= to_time)

    if search:
        pattern = like_pattern(search)
        query = query.where(
            or_(
                AuditLog.actor_name.ilike(pattern, escape=LIKE_ESCAPE),
                AuditLog.action.ilike(pattern, escape=LIKE_ESCAPE),
                AuditLog.target_label.ilike(pattern, escape=LIKE_ESCAPE),
                AuditLog.reason.ilike(pattern, escape=LIKE_ESCAPE),
            )
        )

    allowed_sort_fields = {
        "createdAt": AuditLog.created_at,
        "action": AuditLog.action,
        "actorName": AuditLog.actor_name,
        "actorRole": AuditLog.actor_role,
        "targetType": AuditLog.target_type,
    }
    default_order = [AuditLog.created_at.desc()]
    order_by_clauses = parse_sort(sort, allowed_sort_fields, default_order, tie_breaker=AuditLog.id)
    query = query.order_by(*order_by_clauses)

    return paginate(db, query, page, page_size)
