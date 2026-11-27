"""Nghiệp vụ quản lý Khách mời sự kiện (docs/08 mục 5, BR-54)."""

import uuid
from datetime import datetime
from typing import Optional

from pydantic import ValidationError
from pydantic.alias_generators import to_snake
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.errors import BusinessRuleException, ConflictException, NotFoundException
from app.core.time import utcnow
from app.models.event_invitation import (
    EventInvitation,
    INVITATION_STATUS_ATTENDED,
    INVITATION_STATUS_GIFT_RECEIVED,
    INVITATION_STATUS_INVITED,
    INVITATION_STATUS_REGISTERED,
)
from app.models.event_gift_receipt import EventGiftReceipt
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS, EventMember
from app.models.registration import Registration
from app.models.session import (
    ATTENDANCE_STATUS_PRESENT,
    MOVEMENT_DIRECTION_OUT,
    AttendanceRecord,
    CheckinSession,
)
from app.models.user import User
from app.schemas.invitation import (
    InvitationCreateRequest,
    InvitationImportRequest,
    InvitationImportResult,
    InvitationResponse,
    InvitationSkippedRow,
    InvitationUpdateRequest,
)
from app.services.event_service import lay_su_kien_trong_pham_vi
from app.services.ra_vao import luot_cuoi

# Lý do bỏ qua dòng khi nhập, theo trường sai đầu tiên. Kiểm tra dùng lại InvitationCreateRequest (một nguồn luật
# duy nhất cho thêm lẻ và nhập danh sách), ở đây chỉ đổi lỗi thành câu cho người dùng đọc.
_LY_DO_DONG_SAI = {
    "full_name": "Thiếu họ và tên",
    "email": "Email không hợp lệ",
    "organization": "Thiếu đơn vị",
    "note": "Ghi chú vượt quá 500 ký tự",
}
_TEN_TRUONG = {"full_name": "Họ và tên", "email": "Email", "organization": "Đơn vị", "note": "Ghi chú"}
_TRUNG_EMAIL = "Email này đã có trong danh sách khách mời của sự kiện."


def _ly_do_dong_sai(loi: ValidationError) -> str:
    dau = loi.errors()[0]
    # loc mang tên camelCase (alias) của trường, đổi về tên Python để tra bảng
    truong = to_snake(str(dau["loc"][0])) if dau["loc"] else ""
    if dau["type"] == "string_too_long" and truong in _TEN_TRUONG:
        return f"{_TEN_TRUONG[truong]} quá 255 ký tự"
    return _LY_DO_DONG_SAI.get(truong, "Dòng không hợp lệ")


def la_thanh_vien_operations(db: Session, event_id: str, user: User) -> bool:
    """Kiểm tra người dùng có phải là thành viên nhóm OPERATIONS của sự kiện hay không."""
    member = (
        db.query(EventMember)
        .filter(EventMember.event_id == event_id, EventMember.user_id == user.id)
        .first()
    )
    return member is not None and member.team == EVENT_TEAM_OPERATIONS


def lay_tap_email_trang_thai(db: Session, event_id: str) -> tuple[set[str], set[str], set[str]]:
    """Lấy tập email chữ thường của người đã đăng ký, người có mặt và người đã nhận quà trong sự kiện.

    Dùng đúng 3 truy vấn để tránh N+1 khi duyệt danh sách khách mời:
    1. Lấy tập lower(email) từ registrations.
    2. Lấy tập lower(email) từ attendance_records có status = 'PRESENT'.
    3. Lấy tập lower(email) từ event_gift_receipts.
    """
    # 1. Đã đăng ký (chưa hủy)
    reg_rows = (
        db.query(func.lower(User.email))
        .join(Registration, Registration.participant_id == User.id)
        .filter(Registration.event_id == event_id)
        .all()
    )
    registered_emails = {r[0] for r in reg_rows if r[0]}

    # 2. Đã có mặt (ATTENDED)
    att_rows = (
        db.query(func.lower(User.email))
        .join(AttendanceRecord, AttendanceRecord.participant_id == User.id)
        .join(CheckinSession, CheckinSession.id == AttendanceRecord.session_id)
        .filter(
            CheckinSession.event_id == event_id,
            AttendanceRecord.status == ATTENDANCE_STATUS_PRESENT,
        )
        .all()
    )
    attended_emails = {r[0] for r in att_rows if r[0]}

    # 3. Đã nhận quà (GIFT_RECEIVED)
    gift_rows = (
        db.query(func.lower(User.email))
        .join(EventGiftReceipt, EventGiftReceipt.participant_id == User.id)
        .filter(EventGiftReceipt.event_id == event_id)
        .all()
    )
    gift_received_emails = {r[0] for r in gift_rows if r[0]}

    return registered_emails, attended_emails, gift_received_emails


GioVaoRa = tuple[Optional[datetime], Optional[datetime]]


def lay_gio_vao_ra_theo_email(db: Session, event_id: str) -> dict[str, GioVaoRa]:
    """lower(email) -> (giờ vào đầu tiên, giờ ra nếu đang ở ngoài) của người PRESENT trong sự kiện (docs/09 mục 7).

    Một truy vấn bản ghi + một truy vấn lượt (selectinload), không N+1.
    """
    rows = (
        db.query(AttendanceRecord, func.lower(User.email))
        .join(User, User.id == AttendanceRecord.participant_id)
        .join(CheckinSession, CheckinSession.id == AttendanceRecord.session_id)
        .options(selectinload(AttendanceRecord.movements))
        .filter(
            CheckinSession.event_id == event_id,
            AttendanceRecord.status == ATTENDANCE_STATUS_PRESENT,
        )
        .all()
    )
    kq: dict[str, GioVaoRa] = {}
    for rec, em in rows:
        if not em or rec.recorded_at is None:
            continue
        cuoi = luot_cuoi(rec, list(rec.movements))
        ra = cuoi[1] if cuoi and cuoi[0] == MOVEMENT_DIRECTION_OUT else None
        kq[em] = (rec.recorded_at, ra)
    return kq


def tinh_trang_thai_khach_moi(
    email: str,
    registered_emails: set[str],
    attended_emails: set[str],
    gift_received_emails: Optional[set[str]] = None,
) -> str:
    """Tính trạng thái khách mời theo thứ tự ưu tiên (BR-54):
    GIFT_RECEIVED (T3) > ATTENDED > REGISTERED > INVITED.
    So khớp theo email không phân biệt hoa thường.
    """
    em = email.strip().lower()
    if gift_received_emails and em in gift_received_emails:
        return INVITATION_STATUS_GIFT_RECEIVED
    if em in attended_emails:
        return INVITATION_STATUS_ATTENDED
    if em in registered_emails:
        return INVITATION_STATUS_REGISTERED
    return INVITATION_STATUS_INVITED


def to_invitation_response(
    invitation: EventInvitation,
    status: str,
    an_email: bool = False,
    gio: GioVaoRa = (None, None),
) -> InvitationResponse:
    """Chuyển đổi EventInvitation thành InvitationResponse đủ 9 trường camelCase.

    Nếu an_email=True (thành viên nhóm OPERATIONS), email sẽ trả về None.
    """
    return InvitationResponse(
        id=invitation.id,
        event_id=invitation.event_id,
        full_name=invitation.full_name,
        email=None if an_email else invitation.email,
        organization=invitation.organization,
        note=invitation.note,
        status=status,
        created_at=invitation.created_at,
        updated_at=invitation.updated_at,
        checked_in_at=gio[0],
        checked_out_at=gio[1],
    )


def get_event_invitations(
    db: Session,
    event_id: str,
    current_user: User,
) -> list[InvitationResponse]:
    """Xem danh sách khách mời của sự kiện.

    Quyền: Trưởng ban, OPERATIONS, GUESTS.
    Thứ tự sắp xếp: created_at ASC, id ASC.
    Thành viên nhóm OPERATIONS sẽ nhận email là null ở mọi dòng.
    """
    lay_su_kien_trong_pham_vi(
        db,
        event_id,
        current_user,
        for_update=False,
        nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS),
    )

    invitations = (
        db.query(EventInvitation)
        .filter(EventInvitation.event_id == event_id)
        .order_by(EventInvitation.created_at.asc(), EventInvitation.id.asc())
        .all()
    )

    registered_emails, attended_emails, gift_received_emails = lay_tap_email_trang_thai(db, event_id)
    an_email = la_thanh_vien_operations(db, event_id, current_user)
    gio_theo_email = lay_gio_vao_ra_theo_email(db, event_id)

    return [
        to_invitation_response(
            inv,
            tinh_trang_thai_khach_moi(
                inv.email,
                registered_emails,
                attended_emails,
                gift_received_emails,
            ),
            an_email=an_email,
            gio=gio_theo_email.get(inv.email.strip().lower(), (None, None)),
        )
        for inv in invitations
    ]


def create_invitation(
    db: Session,
    event_id: str,
    current_user: User,
    payload: InvitationCreateRequest,
) -> InvitationResponse:
    """Thêm một khách mời vào sự kiện.

    Quyền: Trưởng ban, GUESTS.
    Email được chuẩn hóa về chữ thường; nếu đã tồn tại trong sự kiện -> 409.
    """
    lay_su_kien_trong_pham_vi(
        db,
        event_id,
        current_user,
        for_update=True,
        nhom_duoc_phep=(EVENT_TEAM_GUESTS,),
    )

    email_lower = payload.email.strip().lower()
    full_name = payload.full_name.strip()
    organization = payload.organization.strip()
    note = payload.note.strip() if payload.note else None

    # Kiểm tra trùng email trong cùng sự kiện
    existing = (
        db.query(EventInvitation)
        .filter(EventInvitation.event_id == event_id, EventInvitation.email == email_lower)
        .first()
    )
    if existing:
        raise ConflictException(message=_TRUNG_EMAIL)

    now = utcnow()
    inv = EventInvitation(
        id=str(uuid.uuid4()),
        event_id=event_id,
        full_name=full_name,
        email=email_lower,
        organization=organization,
        note=note,
        created_by_id=current_user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(inv)
    try:
        db.commit()
    except IntegrityError:
        # Hai request cùng email lọt qua bước kiểm tra trên cùng lúc: ràng buộc duy nhất chặn, trả 409 thay vì 500
        db.rollback()
        raise ConflictException(message=_TRUNG_EMAIL)
    db.refresh(inv)

    reg_emails, att_emails, gift_emails = lay_tap_email_trang_thai(db, event_id)
    status = tinh_trang_thai_khach_moi(inv.email, reg_emails, att_emails, gift_emails)
    an_email = la_thanh_vien_operations(db, event_id, current_user)

    return to_invitation_response(inv, status, an_email=an_email)


def import_invitations(
    db: Session,
    event_id: str,
    current_user: User,
    payload: InvitationImportRequest,
) -> InvitationImportResult:
    """Nhập danh sách khách mời từ file/mảng (tối đa 200 dòng).

    Quyền: Trưởng ban, GUESTS.
    Dòng sai hoặc trùng (trong lô hoặc trong CSDL) sẽ bị bỏ qua và ghi vào `skipped`.
    Các dòng hợp lệ được lưu nguyên giá trị đã chuẩn hóa.
    """
    lay_su_kien_trong_pham_vi(
        db,
        event_id,
        current_user,
        for_update=True,
        nhom_duoc_phep=(EVENT_TEAM_GUESTS,),
    )

    if len(payload.rows) > 200:
        raise BusinessRuleException(message="Tối đa 200 dòng trong một lần nhập.")

    existing_emails = {
        row[0]
        for row in db.query(EventInvitation.email)
        .filter(EventInvitation.event_id == event_id)
        .all()
    }

    batch_emails: set[str] = set()
    new_invitations: list[EventInvitation] = []
    skipped: list[InvitationSkippedRow] = []
    now = utcnow()

    for idx, row in enumerate(payload.rows, start=1):
        try:
            hop_le = InvitationCreateRequest.model_validate(row.model_dump())
        except ValidationError as loi:
            email_tho = (row.email or "").strip().lower() or None
            skipped.append(InvitationSkippedRow(index=idx, email=email_tho, reason=_ly_do_dong_sai(loi)))
            continue
        full_name, email_lower, organization, note = (
            hop_le.full_name, hop_le.email, hop_le.organization, hop_le.note
        )

        # Trùng trong cùng lô nhập
        if email_lower in batch_emails:
            skipped.append(
                InvitationSkippedRow(
                    index=idx, email=email_lower, reason="Email trùng lặp trong danh sách nhập"
                )
            )
            continue

        # Trùng với khách mời đã có
        if email_lower in existing_emails:
            skipped.append(
                InvitationSkippedRow(
                    index=idx, email=email_lower, reason="Email đã tồn tại trong danh sách khách mời"
                )
            )
            continue

        # Hợp lệ
        batch_emails.add(email_lower)
        existing_emails.add(email_lower)
        new_invitations.append(
            EventInvitation(
                id=str(uuid.uuid4()),
                event_id=event_id,
                full_name=full_name,
                email=email_lower,
                organization=organization,
                note=note,
                created_by_id=current_user.id,
                created_at=now,
                updated_at=now,
            )
        )

    if new_invitations:
        db.add_all(new_invitations)
        try:
            db.commit()
        except IntegrityError:
            # Có người vừa thêm trùng email trong lúc nhập: không ghi dở dang, báo nhập lại
            db.rollback()
            raise ConflictException(message="Danh sách khách mời vừa thay đổi. Nhập lại để bỏ qua các dòng trùng.")

    return InvitationImportResult(created=len(new_invitations), skipped=skipped)


def update_invitation(
    db: Session,
    event_id: str,
    invitation_id: str,
    current_user: User,
    payload: InvitationUpdateRequest,
) -> InvitationResponse:
    """Cập nhật thông tin khách mời.

    Quyền: Trưởng ban, GUESTS.
    Nếu id không thuộc sự kiện -> 404.
    Nếu đổi sang email đã tồn tại trong sự kiện -> 409.
    """
    lay_su_kien_trong_pham_vi(
        db,
        event_id,
        current_user,
        for_update=True,
        nhom_duoc_phep=(EVENT_TEAM_GUESTS,),
    )

    inv = (
        db.query(EventInvitation)
        .filter(EventInvitation.id == invitation_id, EventInvitation.event_id == event_id)
        .first()
    )
    if not inv:
        raise NotFoundException(message="Không tìm thấy khách mời.")

    if payload.email is not None:
        new_email = payload.email.strip().lower()
        if new_email != inv.email:
            dup = (
                db.query(EventInvitation)
                .filter(
                    EventInvitation.event_id == event_id,
                    EventInvitation.email == new_email,
                    EventInvitation.id != invitation_id,
                )
                .first()
            )
            if dup:
                raise ConflictException(message=_TRUNG_EMAIL)
            inv.email = new_email

    if payload.full_name is not None:
        inv.full_name = payload.full_name.strip()

    if payload.organization is not None:
        inv.organization = payload.organization.strip()

    if payload.note is not None:
        n = payload.note.strip()
        inv.note = n if n else None

    inv.updated_at = utcnow()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ConflictException(message=_TRUNG_EMAIL)
    db.refresh(inv)

    reg_emails, att_emails, gift_emails = lay_tap_email_trang_thai(db, event_id)
    status = tinh_trang_thai_khach_moi(inv.email, reg_emails, att_emails, gift_emails)
    an_email = la_thanh_vien_operations(db, event_id, current_user)

    return to_invitation_response(inv, status, an_email=an_email)


def delete_invitation(
    db: Session,
    event_id: str,
    invitation_id: str,
    current_user: User,
) -> None:
    """Xóa khách mời khỏi sự kiện.

    Quyền: Trưởng ban, GUESTS.
    Nếu id không thuộc sự kiện -> 404.
    """
    lay_su_kien_trong_pham_vi(
        db,
        event_id,
        current_user,
        for_update=True,
        nhom_duoc_phep=(EVENT_TEAM_GUESTS,),
    )

    inv = (
        db.query(EventInvitation)
        .filter(EventInvitation.id == invitation_id, EventInvitation.event_id == event_id)
        .first()
    )
    if not inv:
        raise NotFoundException(message="Không tìm thấy khách mời.")

    db.delete(inv)
    db.commit()
