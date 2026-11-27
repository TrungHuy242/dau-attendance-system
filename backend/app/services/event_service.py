"""Service xử lý toàn bộ logic nghiệp vụ Sự kiện (Chức năng 5)."""

from datetime import datetime
from typing import List, Optional, Tuple

from sqlalchemy import Integer, cast, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.errors import (
    BusinessRuleException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
    ValidationException,
)
from app.core.pagination import LIKE_ESCAPE, like_pattern, paginate, parse_sort
from app.core.time import to_utc, utcnow
from app.models.audit_log import (
    ACTION_EVENT_CREATE,
    ACTION_EVENT_ORGANIZER_CHANGE,
    ACTION_EVENT_DELETE,
    ACTION_EVENT_PUBLISH,
    ACTION_EVENT_UPDATE,
    TARGET_TYPE_EVENT,
)
from app.models.registration import Registration
from app.models.session import (
    CheckinSession,
    SESSION_STATUS_OPEN,
)
from app.models.event import (
    EVENT_STATUS_DRAFT,
    EVENT_STATUS_ENDED,
    EVENT_STATUS_ONGOING,
    EVENT_STATUS_PUBLISHED,
    Event,
)
from app.models.event_gift_receipt import EventGiftReceipt
from app.models.event_member import (
    EVENT_ACCESS_LEAD,
    EventMember,
)
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, User
from app.schemas.event import (
    EventFormRequest,
    EventOrganizerChangeRequest,
    EventPatchRequest,
    EventResponse,
)
from app.schemas.session import CheckinSessionBrief
from app.services.audit_service import log_action
from app.services.bieu_mau_dang_ky import chuan_bi_cau_hinh_moi, doc_cau_hinh


def get_event_status(event: Event, now: Optional[datetime] = None) -> str:
    """Xác định trạng thái sự kiện theo thời gian thực (BR-xx):
    - published_at is None -> DRAFT
    - now < starts_at -> PUBLISHED
    - now < ends_at -> ONGOING
    - còn lại -> ENDED
    """
    if now is None:
        now = utcnow()
    if event.published_at is None:
        return EVENT_STATUS_DRAFT
    if now < event.starts_at:
        return EVENT_STATUS_PUBLISHED
    if now < event.ends_at:
        return EVENT_STATUS_ONGOING
    return EVENT_STATUS_ENDED


def dem_dang_ky(db: Session, event_id: str) -> int:
    """Đếm số lượt đăng ký của sự kiện từ bảng registrations."""
    return (
        db.query(func.count(Registration.id))
        .filter(Registration.event_id == event_id)
        .scalar()
        or 0
    )


def dem_dang_ky_theo_danh_sach(db: Session, event_ids: List[str]) -> dict[str, int]:
    """Đếm số đăng ký cho cả danh sách sự kiện bằng 1 câu GROUP BY event_id để tránh N+1."""
    if not event_ids:
        return {}
    rows = (
        db.query(Registration.event_id, func.count(Registration.id))
        .filter(Registration.event_id.in_(event_ids))
        .group_by(Registration.event_id)
        .all()
    )
    return {event_id: count for event_id, count in rows}


def lay_phien_theo_danh_sach(db: Session, event_ids: List[str]) -> dict[str, CheckinSession]:
    """Lấy phiên check-in cho cả danh sách sự kiện bằng 1 câu truy vấn để tránh N+1 (Mục 7)."""
    if not event_ids:
        return {}
    from app.services.session_service import tu_dong_dong_phien
    sessions = db.query(CheckinSession).filter(CheckinSession.event_id.in_(event_ids)).all()
    res = {}
    for s in sessions:
        tu_dong_dong_phien(db, s)
        res[s.event_id] = s
    return res


def generate_event_code(db: Session, now: Optional[datetime] = None) -> str:
    """Sinh mã sự kiện dạng SK-<năm>-<ít nhất 3 chữ số>, tăng dần theo năm.

    Lấy số lớn nhất bằng phép ép kiểu SỐ trong SQL. Không sắp xếp theo chuỗi: so chuỗi thì
    "SK-2026-999" đứng sau "SK-2026-1000", mã 1000 bị sinh lại mãi và mọi lần tạo sau đó đều lỗi.
    """
    if now is None:
        now = utcnow()
    prefix = f"SK-{now.year}-"
    so_lon_nhat = db.scalar(
        select(func.max(cast(func.substr(Event.code, len(prefix) + 1), Integer))).where(
            Event.code.regexp_match(f"^{prefix}[0-9]+$")
        )
    )
    return f"{prefix}{(so_lon_nhat or 0) + 1:03d}"


def validate_event_times(starts_at: datetime, ends_at: datetime, registration_deadline: datetime) -> None:
    """Kiểm tra logic thời gian sự kiện (BR-xx)."""
    details = {}
    if ends_at <= starts_at:
        details["endsAt"] = "Giờ kết thúc phải sau giờ bắt đầu"
    if registration_deadline > ends_at:
        details["registrationDeadline"] = "Hạn đăng ký không được sau giờ kết thúc"
    if details:
        raise ValidationException(
            message="Thời gian sự kiện không hợp lệ.",
            details=details,
        )


def to_event_response(
    event: Event,
    db: Session,
    now: Optional[datetime] = None,
    so_dang_ky: Optional[dict[str, int]] = None,
    danh_sach_phien: Optional[dict[str, CheckinSession]] = None,
    current_user: Optional[User] = None,
    user_memberships: Optional[dict[str, str]] = None,
) -> EventResponse:
    """Chuyển đổi Event ORM sang EventResponse chuẩn 21 trường."""
    if now is None:
        now = utcnow()
    status = get_event_status(event, now)
    if so_dang_ky is not None:
        registered_count = so_dang_ky.get(event.id, 0)
    else:
        registered_count = dem_dang_ky(db, event.id)

    if danh_sach_phien is not None:
        session = danh_sach_phien.get(event.id)
    else:
        from app.services.session_service import tu_dong_dong_phien
        session = db.query(CheckinSession).filter(CheckinSession.event_id == event.id).first()
        if session:
            tu_dong_dong_phien(db, session)

    checkin_session = (
        CheckinSessionBrief(id=session.id, status=session.status) if session else None
    )

    # myAccess: "LEAD" nếu là Trưởng ban, "OPERATIONS" / "GUESTS" nếu là thành viên, null với người khác, với Admin và ở API công khai
    my_access = None
    if current_user is not None and ROLE_ADMIN not in current_user.roles:
        if current_user.id == event.organizer_id:
            my_access = EVENT_ACCESS_LEAD
        elif user_memberships is not None:
            my_access = user_memberships.get(event.id)
        else:
            member = (
                db.query(EventMember)
                .filter(EventMember.event_id == event.id, EventMember.user_id == current_user.id)
                .first()
            )
            if member:
                my_access = member.team

    organizer_name = event.organizer.full_name if event.organizer else ""
    return EventResponse(
        id=event.id,
        code=event.code,
        name=event.name,
        description=event.description,
        starts_at=event.starts_at,
        ends_at=event.ends_at,
        venue_name=event.venue_name,
        venue_type=event.venue_type,
        capacity=event.capacity,
        registration_deadline=event.registration_deadline,
        audience=event.audience,
        status=status,
        published_at=event.published_at,
        organizer_id=event.organizer_id,
        organizer_name=organizer_name,
        registered_count=registered_count,
        checkin_session=checkin_session,
        created_at=event.created_at,
        my_access=my_access,
        has_gifts=event.has_gifts,
        gift_quantity=event.gift_quantity,
        min_presence_percent=event.min_presence_percent,
        registration_form=doc_cau_hinh(event.registration_form),
    )


def lay_su_kien_trong_pham_vi(
    db: Session,
    event_id: str,
    user: User,
    for_update: bool = False,
    nhom_duoc_phep: tuple[str, ...] = (),
) -> Event:
    """Lấy sự kiện theo phạm vi phân quyền của người dùng (Mục 5 & docs/08 mục 6):
    - Không tồn tại -> 404
    - Trưởng ban (event.organizer_id == user.id) -> được xem và sửa
    - ADMIN -> được xem (for_update=False); gọi sửa sự kiện (for_update=True) -> 403
    - Thành viên ban tổ chức (EventMember):
        - Nếu team có trong nhom_duoc_phep -> được phép
        - Ngược lại (không trong nhom_duoc_phep, kể cả khi nhom_duoc_phep rỗng) -> 403
    - Người không thuộc ban tổ chức:
        - Bản nháp -> 404 (để không lộ sự kiện nháp)
        - Đã công bố -> 403
    """
    event = (
        db.query(Event)
        .options(joinedload(Event.organizer))
        .filter(Event.id == event_id)
        .first()
    )
    if not event:
        raise NotFoundException(message="Không tìm thấy sự kiện.")

    is_admin = ROLE_ADMIN in user.roles
    is_owner = event.organizer_id == user.id

    # 1. Trưởng ban luôn có toàn quyền trong sự kiện của mình (cả đọc và sửa)
    if is_owner:
        return event

    # 2. Kiểm tra xem người dùng có phải là thành viên ban tổ chức sự kiện này không
    member = (
        db.query(EventMember)
        .filter(EventMember.event_id == event.id, EventMember.user_id == user.id)
        .first()
    )
    if member:
        if member.team in nhom_duoc_phep:
            return event
        raise ForbiddenException(message="Bạn không có quyền thực hiện thao tác này.")

    # 3. Với thao tác đọc (for_update=False), Admin luôn được xem
    if not for_update and is_admin:
        return event

    # 4. Người không thuộc ban tổ chức (kể cả Admin khi gọi thao tác sửa for_update=True)
    if event.published_at is None:
        raise NotFoundException(message="Không tìm thấy sự kiện.")

    is_organizer = ROLE_ORGANIZER in user.roles
    if is_organizer:
        raise ForbiddenException(message="Bạn không quản lý sự kiện này.")

    raise ForbiddenException(message="Bạn không có quyền thực hiện thao tác này.")


def get_public_events(
    db: Session,
    upcoming: Optional[bool] = None,
    venue_type: Optional[str] = None,
) -> List[Event]:
    """Lấy danh sách sự kiện công khai (chỉ sự kiện đã công bố):
    - upcoming=true: chỉ giữ status == PUBLISHED (now < starts_at)
    - Sắp xếp: sự kiện chưa kết thúc lên trước (bắt đầu gần nhất trước), sự kiện ENDED xuống cuối (mới nhất trước).
    """
    now = utcnow()
    query = (
        db.query(Event)
        .options(joinedload(Event.organizer))
        .filter(Event.published_at.is_not(None))
    )
    if venue_type:
        query = query.filter(Event.venue_type == venue_type.strip().upper())
    if upcoming:
        query = query.filter(Event.starts_at > now)

    events = query.all()

    chua_ket_thuc = [e for e in events if e.ends_at > now]
    chua_ket_thuc.sort(key=lambda e: (e.starts_at, e.id))

    da_ket_thuc = [e for e in events if e.ends_at <= now]
    da_ket_thuc.sort(key=lambda e: e.starts_at, reverse=True)

    return chua_ket_thuc + da_ket_thuc


def get_public_event_by_id(db: Session, event_id: str) -> Event:
    """Lấy chi tiết sự kiện công khai (không tồn tại hoặc bản nháp -> 404)."""
    event = (
        db.query(Event)
        .options(joinedload(Event.organizer))
        .filter(Event.id == event_id)
        .first()
    )
    if not event or event.published_at is None:
        raise NotFoundException(message="Không tìm thấy sự kiện.")
    return event


def get_organizer_events(db: Session, organizer_id: str) -> List[Event]:
    """Lấy danh sách sự kiện của người quản lý (cả sự kiện do mình quản lý và sự kiện mình là thành viên), sắp theo startsAt giảm dần."""
    member_subq = (
        db.query(EventMember.event_id)
        .filter(EventMember.user_id == organizer_id)
        .subquery()
    )
    return (
        db.query(Event)
        .options(joinedload(Event.organizer))
        .filter(
            or_(
                Event.organizer_id == organizer_id,
                Event.id.in_(select(member_subq)),
            )
        )
        .order_by(Event.starts_at.desc(), Event.id.asc())
        .all()
    )


def get_admin_events(
    db: Session,
    page: int,
    page_size: int,
    search: Optional[str] = None,
    sort: Optional[str] = None,
) -> Tuple[List[Event], int]:
    """Danh sách sự kiện cho admin có phân trang, tìm kiếm và sắp xếp an toàn."""
    query = (
        select(Event)
        .join(User, Event.organizer_id == User.id)
        .options(joinedload(Event.organizer))
    )
    if search:
        pattern = like_pattern(search)
        query = query.where(
            or_(
                Event.code.ilike(pattern, escape=LIKE_ESCAPE),
                Event.name.ilike(pattern, escape=LIKE_ESCAPE),
                User.full_name.ilike(pattern, escape=LIKE_ESCAPE),
                Event.venue_name.ilike(pattern, escape=LIKE_ESCAPE),
            )
        )

    allowed_sort_fields = {
        "name": Event.name,
        "startsAt": Event.starts_at,
    }
    default_order = [Event.starts_at.desc()]
    order_by_clauses = parse_sort(sort, allowed_sort_fields, default_order)
    order_by_clauses.append(Event.id.asc())
    query = query.order_by(*order_by_clauses)

    return paginate(db, query, page, page_size)


SO_LAN_THU_SINH_MA = 3
# Khóa advisory của PostgreSQL dành riêng cho việc sinh mã sự kiện (số tùy chọn, chỉ cần không trùng khóa khác).
KHOA_SINH_MA_SU_KIEN = 520260005


def _luu_voi_ma_moi(db: Session, event: Event) -> None:
    """Gán mã rồi lưu. Hai người tạo cùng lúc sẽ cùng đọc ra một số lớn nhất, nên phải xếp hàng:
    khóa advisory theo transaction (tự nhả khi commit / rollback) cho các lần sinh mã chạy lần lượt.
    Vòng thử lại với savepoint chỉ là lưới an toàn khi có mã được chèn bằng đường khác (seed)."""
    db.execute(select(func.pg_advisory_xact_lock(KHOA_SINH_MA_SU_KIEN)))
    for _ in range(SO_LAN_THU_SINH_MA):
        event.code = generate_event_code(db)
        try:
            with db.begin_nested():
                db.add(event)
                db.flush()
            return
        except IntegrityError:
            continue
    raise ConflictException(message="Hệ thống đang bận, vui lòng thử lại.")


def create_event(
    db: Session,
    organizer: User,
    data: EventFormRequest,
) -> Event:
    """Người quản lý tạo sự kiện bản nháp (POST /events)."""
    validate_event_times(data.starts_at, data.ends_at, data.registration_deadline)
    new_event = Event(
        name=data.name,
        description=data.description or "",
        starts_at=data.starts_at,
        ends_at=data.ends_at,
        venue_name=data.venue_name,
        venue_type=data.venue_type,
        capacity=data.capacity,
        registration_deadline=data.registration_deadline,
        audience=data.audience,
        has_gifts=data.has_gifts,
        gift_quantity=data.gift_quantity,
        min_presence_percent=data.min_presence_percent,
        registration_form=chuan_bi_cau_hinh_moi(None, data.registration_form, co_dang_ky=False),
        published_at=None,
        organizer_id=organizer.id,
    )
    _luu_voi_ma_moi(db, new_event)

    log_action(
        db=db,
        actor=organizer,
        action=ACTION_EVENT_CREATE,
        target_type=TARGET_TYPE_EVENT,
        target_id=new_event.id,
        target_label=f"{new_event.code} · {new_event.name}",
    )
    db.commit()
    db.refresh(new_event)
    return new_event


DA_MO_PHIEN_GIO_BAT_DAU = "Đã mở phiên check-in — không đổi được giờ bắt đầu."
DA_MO_PHIEN_GIO_KET_THUC = "Đã mở phiên check-in — chỉ được kéo dài giờ kết thúc, không sửa sớm hơn."


def update_event(
    db: Session,
    organizer: User,
    event_id: str,
    data: EventPatchRequest,
) -> Event:
    """Người quản lý chủ sự kiện sửa thông tin (PATCH /events/{id})."""
    event = lay_su_kien_trong_pham_vi(db, event_id, organizer, for_update=True)
    values = data.values
    validate_event_times(values.starts_at, values.ends_at, values.registration_deadline)

    now = utcnow()
    current_status = get_event_status(event, now)
    if current_status == EVENT_STATUS_ENDED:
        raise ConflictException(message="Sự kiện đã kết thúc, không sửa được nữa.")

    # B10 (01/11/2026): đã mở phiên check-in thì giờ bắt đầu khóa, giờ kết thúc CHỈ được kéo dài — sự kiện trễ giờ thì
    # kéo dài để phiên không tự đóng giữa chừng; không cho kéo về sớm hơn (đóng phiên ngang, lượt chờ xác minh bị kẹt).
    co_phien = db.query(CheckinSession.id).filter(CheckinSession.event_id == event.id).first() is not None
    if co_phien:
        if to_utc(values.starts_at).replace(microsecond=0) != to_utc(event.starts_at).replace(microsecond=0):
            raise ValidationException(
                message=DA_MO_PHIEN_GIO_BAT_DAU, details={"startsAt": DA_MO_PHIEN_GIO_BAT_DAU}
            )
        if to_utc(values.ends_at).replace(microsecond=0) < to_utc(event.ends_at).replace(microsecond=0):
            raise ValidationException(
                message=DA_MO_PHIEN_GIO_KET_THUC, details={"endsAt": DA_MO_PHIEN_GIO_KET_THUC}
            )

    if values.capacity is not None:
        registered_count = dem_dang_ky(db, event.id)
        if values.capacity < registered_count:
            raise ConflictException(
                message=f"Đã có {registered_count} người đăng ký, không hạ số chỗ thấp hơn.",
                details={"capacity": f"Tối thiểu {registered_count}"},
            )

    da_phat = db.query(EventGiftReceipt).filter(EventGiftReceipt.event_id == event.id).count()
    if event.has_gifts and not values.has_gifts and da_phat > 0:
        raise BusinessRuleException("Đã phát quà, không tắt được.")
    if values.gift_quantity is not None and values.gift_quantity < da_phat:
        raise BusinessRuleException(
            f"Số lượng quà mới ({values.gift_quantity}) không được nhỏ hơn số quà đã phát ({da_phat})."
        )

    doi_thoi_gian = (
        to_utc(event.starts_at).replace(microsecond=0) != to_utc(values.starts_at).replace(microsecond=0)
        or to_utc(event.ends_at).replace(microsecond=0) != to_utc(values.ends_at).replace(microsecond=0)
    )
    doi_dia_diem = event.venue_name.strip() != values.venue_name.strip()
    da_cong_bo = event.published_at is not None

    reason_valid = data.reason is not None and len(data.reason.strip()) >= 5
    if da_cong_bo and (doi_thoi_gian or doi_dia_diem):
        if not reason_valid:
            raise ValidationException(
                message="Đổi thời gian hoặc địa điểm sau khi công bố bắt buộc nhập lý do.",
                details={"reason": "Nhập lý do, tối thiểu 5 ký tự"},
            )
        audit_reason = data.reason.strip()
    else:
        audit_reason = None

    event.name = values.name
    event.description = values.description or ""
    event.starts_at = values.starts_at
    event.ends_at = values.ends_at
    event.venue_name = values.venue_name
    event.venue_type = values.venue_type
    event.capacity = values.capacity
    event.registration_deadline = values.registration_deadline
    event.audience = values.audience
    event.has_gifts = values.has_gifts
    event.gift_quantity = values.gift_quantity
    event.min_presence_percent = values.min_presence_percent
    # BR-81: đã có người đăng ký thì câu hỏi cũ chỉ ẩn được, không xóa / đổi kiểu.
    event.registration_form = chuan_bi_cau_hinh_moi(
        event.registration_form, values.registration_form, co_dang_ky=dem_dang_ky(db, event.id) > 0
    )

    log_action(
        db=db,
        actor=organizer,
        action=ACTION_EVENT_UPDATE,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
        reason=audit_reason,
    )
    db.commit()
    db.refresh(event)
    return event


def publish_event(
    db: Session,
    organizer: User,
    event_id: str,
) -> Event:
    """Người quản lý chủ sự kiện công bố sự kiện (POST /events/{id}/publish)."""
    event = lay_su_kien_trong_pham_vi(db, event_id, organizer, for_update=True)
    if event.published_at is not None:
        raise ConflictException(message="Sự kiện đã được công bố.")

    now = utcnow()
    if event.starts_at <= now:
        raise BusinessRuleException(message="Giờ bắt đầu đã qua. Sửa thời gian trước khi công bố.")

    event.published_at = now

    log_action(
        db=db,
        actor=organizer,
        action=ACTION_EVENT_PUBLISH,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
    )
    db.commit()
    db.refresh(event)
    return event


def delete_draft_event(
    db: Session,
    organizer: User,
    event_id: str,
) -> None:
    """Người quản lý chủ sự kiện xóa BẢN NHÁP (DELETE /events/{id}, docs/04 mục 5.1).

    Chỉ bản nháp: chưa công bố thì chưa ai đăng ký, chưa có phiên check-in -> xóa không mất dữ liệu của ai.
    Sự kiện đã công bố không xóa được (hủy sự kiện đã công bố là [WON'T] ở bản này) — sửa thông tin thay vì xóa.
    Phạm vi dùng lại `lay_su_kien_trong_pham_vi(for_update=True)`: không phải chủ -> 404 (bản nháp người khác
    không lộ ra), Admin không xóa (BR-05: Admin không làm thay việc nghiệp vụ, route cũng chỉ nhận ORGANIZER).
    """
    event = lay_su_kien_trong_pham_vi(db, event_id, organizer, for_update=True)
    if event.published_at is not None:
        raise BusinessRuleException(
            message="Chỉ xóa được bản nháp. Sự kiện đã công bố không xóa được — hãy sửa thông tin nếu cần."
        )

    # Ghi nhật ký TRƯỚC khi xóa: nhật ký không có khóa ngoại sang events nên vẫn còn sau khi sự kiện mất.
    log_action(
        db=db,
        actor=organizer,
        action=ACTION_EVENT_DELETE,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
    )
    db.delete(event)
    db.commit()


def change_event_organizer(
    db: Session,
    admin: User,
    event_id: str,
    data: EventOrganizerChangeRequest,
) -> Event:
    """Admin đổi người quản lý sự kiện (PUT /events/{id}/organizer)."""
    if not data.reason or len(data.reason.strip()) < 5:
        raise ValidationException(
            message="Thao tác này bắt buộc nhập lý do.",
            details={"reason": "Nhập lý do, tối thiểu 5 ký tự"},
        )

    event = (
        db.query(Event)
        .options(joinedload(Event.organizer))
        .filter(Event.id == event_id)
        .first()
    )
    if not event:
        raise NotFoundException(message="Không tìm thấy sự kiện.")

    if get_event_status(event) == EVENT_STATUS_ENDED:
        raise ConflictException(message="Sự kiện đã kết thúc, không đổi người quản lý nữa.")

    new_organizer = db.query(User).filter(User.id == data.organizer_id).first()
    if not new_organizer or ROLE_ORGANIZER not in new_organizer.roles or not new_organizer.is_active:
        raise ValidationException(
            message="Người quản lý không hợp lệ.",
            details={"organizerId": "Chọn một người quản lý sự kiện"},
        )

    # Chức năng 7 (BR-09): Phiên check-in đang mở -> 409
    from app.services.session_service import tu_dong_dong_phien
    session = db.query(CheckinSession).filter(CheckinSession.event_id == event.id).first()
    if session:
        tu_dong_dong_phien(db, session)
        if session.status == SESSION_STATUS_OPEN:
            raise ConflictException(message="Phiên check-in đang mở. Đóng phiên trước khi đổi người quản lý.")

    event.organizer_id = new_organizer.id

    # Người được chọn đang là thành viên thì bỏ dòng thành viên trong cùng giao dịch (docs/08 mục 6)
    db.query(EventMember).filter(
        EventMember.event_id == event.id,
        EventMember.user_id == new_organizer.id,
    ).delete(synchronize_session=False)

    log_action(
        db=db,
        actor=admin,
        action=ACTION_EVENT_ORGANIZER_CHANGE,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
        reason=data.reason.strip(),
    )
    db.commit()
    db.refresh(event)
    return event
