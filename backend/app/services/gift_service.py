"""Nghiệp vụ quản lý Quà tặng sự kiện (docs/08 mục 7, BR-55)."""

import uuid
from datetime import timedelta, timezone
from typing import List

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import (
    BusinessRuleException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
)
from app.core.time import utcnow
from app.models.audit_log import (
    ACTION_GIFT_GIVE,
    ACTION_GIFT_REVOKE,
    TARGET_TYPE_EVENT,
)
from app.models.event import Event
from app.models.event_gift_receipt import EventGiftReceipt
from app.models.event_member import EVENT_TEAM_GUESTS
from app.models.session import (
    ATTENDANCE_STATUS_ABSENT,
    ATTENDANCE_STATUS_PRESENT,
    AttendanceRecord,
    CheckinSession,
)
from app.models.user import User
from app.schemas.gift import (
    GiftListResponse,
    GiftRowResponse,
    GiftSummaryResponse,
)
from app.services.audit_service import log_action
from app.services.event_service import lay_su_kien_trong_pham_vi

# Giờ trong câu báo cho người dùng là giờ Việt Nam, không phụ thuộc múi giờ phiên CSDL (như recognition_service)
VN_TZ = timezone(timedelta(hours=7))


def get_event_gifts(
    db: Session,
    event_id: str,
    user: User,
) -> GiftListResponse:
    """Xem danh sách quà tặng sự kiện (Trưởng ban, GUESTS).
    
    Quy tắc:
    - Sự kiện chưa bật quà: trả 200 với summary quantity=None, given=0, remaining=None và rows rỗng.
    - Sự kiện đã bật quà: rows gồm người có bản ghi PRESENT và người đã nhận quà.
    - Sắp: người chưa nhận trước, rồi theo fullName, rồi participant_id.
    - Không trả email hay studentCode.
    """
    event = lay_su_kien_trong_pham_vi(db, event_id, user, nhom_duoc_phep=(EVENT_TEAM_GUESTS,))

    if not event.has_gifts:
        return GiftListResponse(
            summary=GiftSummaryResponse(quantity=None, given=0, remaining=None),
            rows=[],
        )

    session = db.query(CheckinSession).filter(CheckinSession.event_id == event.id).first()
    receipts = db.query(EventGiftReceipt).filter(EventGiftReceipt.event_id == event.id).all()
    receipt_map = {r.participant_id: r for r in receipts}
    da_phat = len(receipts)
    quantity = event.gift_quantity
    remaining = (quantity - da_phat) if quantity is not None else None

    present_pids = set()
    status_map = {}
    if session:
        records = (
            db.query(AttendanceRecord.participant_id, AttendanceRecord.status)
            .filter(AttendanceRecord.session_id == session.id)
            .all()
        )
        for pid, st in records:
            status_map[pid] = st
            if st == ATTENDANCE_STATUS_PRESENT:
                present_pids.add(pid)

    all_pids = present_pids | set(receipt_map.keys())
    if not all_pids:
        return GiftListResponse(
            summary=GiftSummaryResponse(
                quantity=quantity,
                given=da_phat,
                remaining=remaining,
            ),
            rows=[],
        )

    users = db.query(User).filter(User.id.in_(all_pids)).all()
    user_map = {u.id: u for u in users}

    rows: List[GiftRowResponse] = []
    for pid in all_pids:
        u = user_map.get(pid)
        if not u:
            continue
        receipt = receipt_map.get(pid)
        att_status = status_map.get(pid, ATTENDANCE_STATUS_ABSENT)
        rows.append(
            GiftRowResponse(
                participant_id=u.id,
                full_name=u.full_name,
                organization=u.organization,
                is_guest=u.is_guest,
                attendance_status=att_status,
                gift_received=receipt is not None,
                given_at=receipt.given_at if receipt else None,
                given_by_name=receipt.given_by_name if receipt else None,
            )
        )

    # Sắp: chưa nhận trước (gift_received = False trước True), rồi theo fullName, rồi participant_id
    rows.sort(key=lambda r: (r.gift_received, r.full_name, r.participant_id))

    return GiftListResponse(
        summary=GiftSummaryResponse(
            quantity=quantity,
            given=da_phat,
            remaining=remaining,
        ),
        rows=rows,
    )


def give_gift(
    db: Session,
    event_id: str,
    participant_id: str,
    user: User,
) -> EventGiftReceipt:
    """Đánh dấu phát quà cho người tham gia (POST /events/{id}/gifts).
    
    Thứ tự kiểm tra (docs/08 mục 7):
    1. Phạm vi và quyền: Trưởng ban hoặc GUESTS (403).
    2. Khóa dòng sự kiện (with_for_update): sự kiện chưa bật quà -> 422.
    3. participant_id là chính người gọi -> 403 (BR-53).
    4. Không có bản ghi PRESENT của phiên thuộc sự kiện -> 422.
    5. Đã nhận -> 409 kèm giờ nhận.
    6. Có gift_quantity và đã phát đủ -> 409 "Đã phát hết quà."
    7. Ghi dòng và nhật ký GIFT_GIVE trong cùng giao dịch.
    """
    # 1. Phạm vi và quyền
    lay_su_kien_trong_pham_vi(db, event_id, user, nhom_duoc_phep=(EVENT_TEAM_GUESTS,))

    # 2. Khóa dòng sự kiện và kiểm tra có bật quà
    event = db.query(Event).filter(Event.id == event_id).with_for_update().first()
    if not event or not event.has_gifts:
        raise BusinessRuleException(message="Sự kiện chưa bật tính năng quà tặng.")

    # 3. BR-53: Không được tự phát quà cho chính mình
    if participant_id == user.id:
        raise ForbiddenException(message="Không được tự phát quà cho chính mình.")

    # 4. Kiểm tra có mặt (PRESENT)
    session = db.query(CheckinSession).filter(CheckinSession.event_id == event.id).first()
    if not session:
        raise BusinessRuleException(message="Người này chưa check-in.")
    record = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.session_id == session.id,
            AttendanceRecord.participant_id == participant_id,
            AttendanceRecord.status == ATTENDANCE_STATUS_PRESENT,
        )
        .first()
    )
    if not record:
        raise BusinessRuleException(message="Người này chưa check-in.")

    # 5. Đã nhận quà
    existing_receipt = (
        db.query(EventGiftReceipt)
        .filter(
            EventGiftReceipt.event_id == event.id,
            EventGiftReceipt.participant_id == participant_id,
        )
        .first()
    )
    if existing_receipt:
        gio_nhan = existing_receipt.given_at.astimezone(VN_TZ).strftime("%H:%M %d/%m/%Y")
        raise ConflictException(message=f"Đã nhận quà lúc {gio_nhan}.")

    # 6. Kiểm tra giới hạn số lượng quà
    if event.gift_quantity is not None:
        da_phat = db.query(EventGiftReceipt).filter(EventGiftReceipt.event_id == event.id).count()
        if da_phat >= event.gift_quantity:
            raise ConflictException(message="Đã phát hết quà.")

    # 7. Ghi nhận receipt và audit log
    participant = db.query(User).filter(User.id == participant_id).first()
    if not participant:
        raise NotFoundException(message="Người tham gia không tồn tại.")

    receipt = EventGiftReceipt(
        id=str(uuid.uuid4()),
        event_id=event.id,
        participant_id=participant_id,
        given_by_id=user.id,
        given_by_name=user.full_name,
        given_at=utcnow(),
    )
    db.add(receipt)

    log_action(
        db=db,
        actor=user,
        action=ACTION_GIFT_GIVE,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
        reason=f"Phát quà cho {participant.full_name}",
    )

    try:
        db.commit()
        db.refresh(receipt)
    except IntegrityError:
        db.rollback()
        raise ConflictException(message="Đã nhận quà.")

    return receipt


def revoke_gift(
    db: Session,
    event_id: str,
    participant_id: str,
    user: User,
    reason: str,
) -> None:
    """Hủy/bỏ đánh dấu nhận quà (DELETE /events/{id}/gifts/{participantId}).
    
    Quyền: Trưởng ban hoặc GUESTS.
    Lý do: Bắt buộc tối thiểu 5 ký tự.
    Chưa nhận: 404.
    """
    event = lay_su_kien_trong_pham_vi(db, event_id, user, nhom_duoc_phep=(EVENT_TEAM_GUESTS,))

    receipt = (
        db.query(EventGiftReceipt)
        .filter(
            EventGiftReceipt.event_id == event.id,
            EventGiftReceipt.participant_id == participant_id,
        )
        .first()
    )
    if not receipt:
        raise NotFoundException(message="Người này chưa nhận quà.")

    participant = db.query(User).filter(User.id == participant_id).first()
    ten_nguoi_nhan = participant.full_name if participant else receipt.participant_id

    db.delete(receipt)

    log_action(
        db=db,
        actor=user,
        action=ACTION_GIFT_REVOKE,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
        reason=f"{ten_nguoi_nhan}: {reason.strip()}",
    )

    db.commit()
