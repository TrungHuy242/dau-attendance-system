"""Service xử lý logic nghiệp vụ Quản lý Ban tổ chức sự kiện (docs/08 mục 4, 5, 6, 7)."""

from typing import List, Optional

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.errors import (
    BusinessRuleException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
)
from app.core.pagination import LIKE_ESCAPE, like_pattern
from app.core.time import utcnow
from app.models.audit_log import (
    ACTION_EVENT_MEMBER_ADD,
    ACTION_EVENT_MEMBER_REMOVE,
    ACTION_EVENT_MEMBER_UPDATE,
    TARGET_TYPE_EVENT,
)
from app.models.event import EVENT_STATUS_ENDED, Event
from app.models.event_member import (
    EVENT_TEAM_GUESTS,
    EVENT_TEAM_OPERATIONS,
    EVENT_TEAMS,
    EventMember,
)
from app.models.user import ROLE_ADMIN, User
from app.schemas.event_member import (
    EventMemberCandidateResponse,
    EventMemberCreateRequest,
    EventMemberResponse,
    EventMemberUpdateRequest,
)
from app.services.audit_service import log_action
from app.services.event_service import get_event_status, lay_su_kien_trong_pham_vi


def _team_label(team: str) -> str:
    return "Nhóm Check-in" if team == EVENT_TEAM_OPERATIONS else "Nhóm Mời khách"


def _hop_le_lam_thanh_vien(candidate: Optional[User], event: Event) -> bool:
    """BR-51 sửa: tài khoản trường cấp đang hoạt động, không phải khách, không phải Admin, không phải Trưởng ban.

    Không còn đòi vai trò ORGANIZER: sinh viên (Bí thư, Lớp trưởng chi đoàn) vào được ban tổ chức của MỘT sự kiện,
    quyền theo bảng docs/08 mục 4, không thêm vai trò toàn hệ thống.
    """
    return (
        candidate is not None
        and candidate.is_active
        and not candidate.is_guest
        and ROLE_ADMIN not in candidate.roles
        and candidate.id != event.organizer_id
    )


def get_event_members(
    db: Session,
    event_id: str,
    user: User,
) -> List[EventMemberResponse]:
    """Xem danh sách thành viên ban tổ chức (GET /events/{id}/members).
    
    Quyền: Ban tổ chức (Trưởng ban, OPERATIONS, GUESTS), Admin.
    """
    lay_su_kien_trong_pham_vi(
        db=db,
        event_id=event_id,
        user=user,
        for_update=False,
        nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS),
    )

    members = (
        db.query(EventMember)
        .options(joinedload(EventMember.user))
        .filter(EventMember.event_id == event_id)
        .order_by(EventMember.added_at.asc(), EventMember.id.asc())
        .all()
    )

    return [
        EventMemberResponse(
            id=m.id,
            user_id=m.user_id,
            full_name=m.user.full_name if m.user else "",
            organization=m.user.organization if m.user else "",
            team=m.team,
            added_at=m.added_at,
        )
        for m in members
    ]


def get_member_candidates(
    db: Session,
    event_id: str,
    user: User,
    search: Optional[str] = None,
) -> List[EventMemberCandidateResponse]:
    """Lấy danh sách ứng viên có thể thêm vào ban tổ chức (GET /events/{id}/member-candidates).
    
    Quyền: Chỉ Trưởng ban (BR-50).
    BR-51 (sửa 27/11, docs/09 mục 6): tài khoản TRƯỜNG CẤP đang hoạt động (người quản lý, giảng viên hoặc sinh
    viên), không phải khách, không phải Admin, không phải Trưởng ban, chưa thuộc ban tổ chức sự kiện này. Tối đa 20.
    """
    event = lay_su_kien_trong_pham_vi(db=db, event_id=event_id, user=user, for_update=False)
    if event.organizer_id != user.id:
        raise ForbiddenException(message="Chỉ Trưởng ban mới có quyền tìm ứng viên ban tổ chức.")

    existing_user_ids = [
        row[0]
        for row in db.query(EventMember.user_id).filter(EventMember.event_id == event_id).all()
    ]
    existing_user_ids.append(event.organizer_id)

    query = select(User).where(
        User.is_active.is_(True),
        User.id.not_in(existing_user_ids),
        User.is_guest.is_(False),
        ~User.roles.contains([ROLE_ADMIN]),
    )

    if search and search.strip():
        pattern = like_pattern(search.strip())
        query = query.where(
            or_(
                User.full_name.ilike(pattern, escape=LIKE_ESCAPE),
                User.email.ilike(pattern, escape=LIKE_ESCAPE),
                User.organization.ilike(pattern, escape=LIKE_ESCAPE),
                User.student_code.ilike(pattern, escape=LIKE_ESCAPE),
            )
        )

    query = query.order_by(User.full_name.asc(), User.id.asc()).limit(20)
    candidates = db.scalars(query).all()

    return [
        EventMemberCandidateResponse(
            id=u.id,
            full_name=u.full_name,
            email=u.email,
            organization=u.organization,
            student_code=u.student_code,
        )
        for u in candidates
    ]


def add_event_member(
    db: Session,
    event_id: str,
    user: User,
    data: EventMemberCreateRequest,
) -> EventMemberResponse:
    """Thêm thành viên vào ban tổ chức sự kiện (POST /events/{id}/members).
    
    Quyền: Chỉ Trưởng ban (BR-50).
    Mã lỗi:
    - Sự kiện đã kết thúc -> 422
    - Tài khoản không hợp lệ -> 422
    - Đã có trong ban tổ chức -> 409
    - Nhóm không hợp lệ -> 422
    """
    event = lay_su_kien_trong_pham_vi(db=db, event_id=event_id, user=user, for_update=True)
    if event.organizer_id != user.id:
        raise ForbiddenException(message="Chỉ Trưởng ban mới có quyền thêm thành viên ban tổ chức.")

    if get_event_status(event) == EVENT_STATUS_ENDED:
        raise BusinessRuleException(message="Sự kiện đã kết thúc, không thể thay đổi thành viên ban tổ chức.")

    if data.team not in EVENT_TEAMS:
        raise BusinessRuleException(message="Nhóm ban tổ chức không hợp lệ.")

    candidate = db.query(User).filter(User.id == data.user_id).first()
    if not _hop_le_lam_thanh_vien(candidate, event):
        raise BusinessRuleException(message="Tài khoản không hợp lệ để thêm vào ban tổ chức.")

    existing = (
        db.query(EventMember)
        .filter(EventMember.event_id == event.id, EventMember.user_id == candidate.id)
        .first()
    )
    if existing:
        raise ConflictException(message="Tài khoản này đã là thành viên ban tổ chức sự kiện.")

    member = EventMember(
        event_id=event.id,
        user_id=candidate.id,
        team=data.team,
        added_by_id=user.id,
        added_at=utcnow(),
    )
    db.add(member)

    log_action(
        db=db,
        actor=user,
        action=ACTION_EVENT_MEMBER_ADD,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
        reason=f"Thêm {candidate.full_name} vào {_team_label(data.team)}",
    )

    db.commit()
    db.refresh(member)

    return EventMemberResponse(
        id=member.id,
        user_id=member.user_id,
        full_name=candidate.full_name,
        organization=candidate.organization,
        team=member.team,
        added_at=member.added_at,
    )


def update_event_member(
    db: Session,
    event_id: str,
    member_id: str,
    user: User,
    data: EventMemberUpdateRequest,
) -> EventMemberResponse:
    """Đổi nhóm thành viên ban tổ chức (PATCH /events/{id}/members/{memberId}).
    
    Quyền: Chỉ Trưởng ban (BR-50).
    """
    event = lay_su_kien_trong_pham_vi(db=db, event_id=event_id, user=user, for_update=True)
    if event.organizer_id != user.id:
        raise ForbiddenException(message="Chỉ Trưởng ban mới có quyền đổi nhóm thành viên.")

    if get_event_status(event) == EVENT_STATUS_ENDED:
        raise BusinessRuleException(message="Sự kiện đã kết thúc, không thể thay đổi thành viên ban tổ chức.")

    if data.team not in EVENT_TEAMS:
        raise BusinessRuleException(message="Nhóm ban tổ chức không hợp lệ.")

    member = (
        db.query(EventMember)
        .options(joinedload(EventMember.user))
        .filter(EventMember.id == member_id, EventMember.event_id == event.id)
        .first()
    )
    if not member:
        raise NotFoundException(message="Không tìm thấy thành viên ban tổ chức.")

    member.team = data.team

    log_action(
        db=db,
        actor=user,
        action=ACTION_EVENT_MEMBER_UPDATE,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
        reason=f"Đổi {member.user.full_name} sang {_team_label(data.team)}",
    )

    db.commit()
    db.refresh(member)

    return EventMemberResponse(
        id=member.id,
        user_id=member.user_id,
        full_name=member.user.full_name if member.user else "",
        organization=member.user.organization if member.user else "",
        team=member.team,
        added_at=member.added_at,
    )


def remove_event_member(
    db: Session,
    event_id: str,
    member_id: str,
    user: User,
) -> None:
    """Xóa thành viên khỏi ban tổ chức (DELETE /events/{id}/members/{memberId}).
    
    Quyền: Chỉ Trưởng ban (BR-50). Người đó mất quyền ngay ở request kế tiếp.
    """
    event = lay_su_kien_trong_pham_vi(db=db, event_id=event_id, user=user, for_update=True)
    if event.organizer_id != user.id:
        raise ForbiddenException(message="Chỉ Trưởng ban mới có quyền xóa thành viên ban tổ chức.")

    if get_event_status(event) == EVENT_STATUS_ENDED:
        raise BusinessRuleException(message="Sự kiện đã kết thúc, không thể thay đổi thành viên ban tổ chức.")

    member = (
        db.query(EventMember)
        .options(joinedload(EventMember.user))
        .filter(EventMember.id == member_id, EventMember.event_id == event.id)
        .first()
    )
    if not member:
        raise NotFoundException(message="Không tìm thấy thành viên ban tổ chức.")

    log_action(
        db=db,
        actor=user,
        action=ACTION_EVENT_MEMBER_REMOVE,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
        reason=f"Xóa {member.user.full_name} khỏi ban tổ chức",
    )

    db.delete(member)
    db.commit()

