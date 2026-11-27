"""API Router cho Quản lý Sự kiện (Chức năng 5)."""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_ban_to_chuc, require_roles
from app.core.pagination import PaginationParams
from app.db.session import get_db
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS, EventMember
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, User
from app.schemas.event import (
    EventFormRequest,
    EventOrganizerChangeRequest,
    EventPatchRequest,
    EventResponse,
)
from app.schemas.event_member import (
    EventMemberCandidateResponse,
    EventMemberCreateRequest,
    EventMemberResponse,
    EventMemberUpdateRequest,
)
from app.schemas.pagination import PaginatedResponse
from app.services import event_member_service, event_service

router = APIRouter(tags=["Sự kiện"])


# 1. GET /public/events - Khách xem danh sách công khai (không cần đăng nhập)
@router.get("/public/events", response_model=List[EventResponse])
def get_public_events(
    upcoming: Optional[bool] = Query(None, description="Lọc sự kiện sắp tới (status == PUBLISHED)"),
    venue_type: Optional[str] = Query(None, alias="venueType", description="Lọc theo loại địa điểm (INDOOR | OUTDOOR)"),
    db: Session = Depends(get_db),
):
    """Danh sách sự kiện công khai (chỉ sự kiện đã công bố, bản nháp không bao giờ lộ)."""
    events = event_service.get_public_events(db=db, upcoming=upcoming, venue_type=venue_type)
    event_ids = [e.id for e in events]
    so_dang_ky = event_service.dem_dang_ky_theo_danh_sach(db, event_ids)
    danh_sach_phien = event_service.lay_phien_theo_danh_sach(db, event_ids)
    return [
        event_service.to_event_response(
            e, db, so_dang_ky=so_dang_ky, danh_sach_phien=danh_sach_phien
        )
        for e in events
    ]


# 2. GET /public/events/{id} - Khách xem chi tiết sự kiện công khai (không cần đăng nhập)
@router.get("/public/events/{id}", response_model=EventResponse)
def get_public_event_detail(
    id: str,
    db: Session = Depends(get_db),
):
    """Chi tiết sự kiện công khai (không tồn tại hoặc bản nháp -> 404)."""
    event = event_service.get_public_event_by_id(db=db, event_id=id)
    return event_service.to_event_response(event, db)


# 3. GET /organizer/events - Người quản lý xem danh sách sự kiện của mình
@router.get("/organizer/events", response_model=List[EventResponse])
def get_organizer_events(
    organizer: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Danh sách sự kiện do mình quản lý hoặc là thành viên (kể cả bản nháp), sắp theo startsAt giảm dần.

    Mở cho MỌI tài khoản đã đăng nhập (docs/09 mục 6): chỉ trả sự kiện của chính người gọi, nên người không thuộc ban
    tổ chức nào nhận danh sách rỗng. FE dùng danh sách này để biết sinh viên có khu "Ban tổ chức" hay không.
    """
    events = event_service.get_organizer_events(db=db, organizer_id=organizer.id)
    event_ids = [e.id for e in events]
    so_dang_ky = event_service.dem_dang_ky_theo_danh_sach(db, event_ids)
    danh_sach_phien = event_service.lay_phien_theo_danh_sach(db, event_ids)
    memberships = {
        m.event_id: m.team
        for m in db.query(EventMember).filter(EventMember.user_id == organizer.id).all()
    }
    return [
        event_service.to_event_response(
            e,
            db,
            so_dang_ky=so_dang_ky,
            danh_sach_phien=danh_sach_phien,
            current_user=organizer,
            user_memberships=memberships,
        )
        for e in events
    ]


# 4. GET /admin/events - Quản trị viên xem tất cả sự kiện (phân trang)
@router.get("/admin/events", response_model=PaginatedResponse[EventResponse])
def get_admin_events(
    params: PaginationParams = Depends(),
    admin: User = Depends(require_roles([ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Quản trị viên xem toàn bộ sự kiện có phân trang, tìm kiếm và sắp xếp an toàn."""
    items, total = event_service.get_admin_events(
        db=db,
        page=params.page,
        page_size=params.page_size,
        search=params.search,
        sort=params.sort,
    )
    event_ids = [e.id for e in items]
    so_dang_ky = event_service.dem_dang_ky_theo_danh_sach(db, event_ids)
    danh_sach_phien = event_service.lay_phien_theo_danh_sach(db, event_ids)
    return PaginatedResponse(
        items=[
            event_service.to_event_response(
                e, db, so_dang_ky=so_dang_ky, danh_sach_phien=danh_sach_phien
            )
            for e in items
        ],
        total=total,
        page=params.page,
        page_size=params.page_size,
    )


# 5. POST /events - Người quản lý tạo sự kiện bản nháp
@router.post("/events", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_event(
    data: EventFormRequest,
    # Chỉ Người quản lý sự kiện tạo sự kiện. Sinh viên trong ban tổ chức KHÔNG tạo được (docs/09 mục 6).
    organizer: User = Depends(require_roles([ROLE_ORGANIZER])),
    db: Session = Depends(get_db),
):
    """Tạo bản nháp sự kiện (chỉ ORGANIZER, admin không có vai trò này -> 403)."""
    event = event_service.create_event(db=db, organizer=organizer, data=data)
    return event_service.to_event_response(event, db, current_user=organizer)


# 6. GET /events/{id} - Xem chi tiết sự kiện theo phạm vi phân quyền
@router.get("/events/{id}", response_model=EventResponse)
def get_event_detail(
    id: str,
    user: User = Depends(require_ban_to_chuc(admin=True)),
    db: Session = Depends(get_db),
):
    """Xem sự kiện: ADMIN xem được; Ban tổ chức xem được; ORGANIZER khác xem bản nháp -> 404, đã công bố -> 403."""
    event = event_service.lay_su_kien_trong_pham_vi(
        db=db,
        event_id=id,
        user=user,
        for_update=False,
        nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS),
    )
    return event_service.to_event_response(event, db, current_user=user)


# 7. PATCH /events/{id} - Người quản lý chủ sự kiện cập nhật thông tin
@router.patch("/events/{id}", response_model=EventResponse)
def update_event(
    id: str,
    data: EventPatchRequest,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Chủ sự kiện cập nhật thông tin (admin gọi -> 403; sự kiện đã công bố đổi giờ/địa điểm bắt buộc lý do)."""
    event = event_service.update_event(db=db, organizer=organizer, event_id=id, data=data)
    return event_service.to_event_response(event, db, current_user=organizer)


# 8. POST /events/{id}/publish - Người quản lý chủ sự kiện công bố sự kiện
@router.post("/events/{id}/publish", response_model=EventResponse)
def publish_event(
    id: str,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Chủ sự kiện công bố sự kiện (đã công bố -> 409; giờ bắt đầu đã qua -> 422)."""
    event = event_service.publish_event(db=db, organizer=organizer, event_id=id)
    return event_service.to_event_response(event, db, current_user=organizer)


# 8b. DELETE /events/{id} - Người quản lý chủ sự kiện xóa BẢN NHÁP (docs/04 mục 5.1)
@router.delete("/events/{id}", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
def delete_draft_event(
    id: str,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
) -> None:
    """Chỉ bản nháp (đã công bố -> 422); không phải chủ -> 404; ghi nhật ký EVENT_DELETE."""
    event_service.delete_draft_event(db=db, organizer=organizer, event_id=id)


# 9. PUT /events/{id}/organizer - Quản trị viên đổi người quản lý sự kiện
@router.put("/events/{id}/organizer", response_model=EventResponse)
def change_event_organizer(
    id: str,
    data: EventOrganizerChangeRequest,
    admin: User = Depends(require_roles([ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Admin đổi người quản lý sự kiện (bắt buộc lý do >= 5 ký tự; người mới phải có vai trò ORGANIZER)."""
    event = event_service.change_event_organizer(db=db, admin=admin, event_id=id, data=data)
    return event_service.to_event_response(event, db, current_user=admin)


# ===========================================================================
# 10. API Ban tổ chức sự kiện (docs/08 mục 7)
# ===========================================================================


@router.get("/events/{id}/members", response_model=List[EventMemberResponse])
def get_event_members(
    id: str,
    user: User = Depends(require_ban_to_chuc(admin=True)),
    db: Session = Depends(get_db),
):
    """Xem danh sách thành viên ban tổ chức (Ban tổ chức, Admin)."""
    return event_member_service.get_event_members(db=db, event_id=id, user=user)


@router.get("/events/{id}/member-candidates", response_model=List[EventMemberCandidateResponse])
def get_member_candidates(
    id: str,
    search: Optional[str] = Query(None, description="Tìm theo tên, email, đơn vị"),
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Tìm ứng viên có thể thêm vào ban tổ chức (chỉ Trưởng ban)."""
    return event_member_service.get_member_candidates(
        db=db, event_id=id, user=organizer, search=search
    )


@router.post(
    "/events/{id}/members",
    response_model=EventMemberResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_event_member(
    id: str,
    data: EventMemberCreateRequest,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Trưởng ban thêm thành viên vào ban tổ chức."""
    return event_member_service.add_event_member(
        db=db, event_id=id, user=organizer, data=data
    )


@router.patch("/events/{id}/members/{member_id}", response_model=EventMemberResponse)
def update_event_member(
    id: str,
    member_id: str,
    data: EventMemberUpdateRequest,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Trưởng ban đổi nhóm cho thành viên ban tổ chức."""
    return event_member_service.update_event_member(
        db=db, event_id=id, member_id=member_id, user=organizer, data=data
    )


@router.delete(
    "/events/{id}/members/{member_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def remove_event_member(
    id: str,
    member_id: str,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
) -> None:
    """Trưởng ban xóa thành viên khỏi ban tổ chức (mất quyền ngay ở request kế tiếp)."""
    event_member_service.remove_event_member(
        db=db, event_id=id, member_id=member_id, user=organizer
    )
