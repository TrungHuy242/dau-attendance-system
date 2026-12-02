"""Ghi và đọc lượt ra / vào (docs/09 mục 2, BR-60..BR-67).

- `them_luot_khuon_mat`: chỗ DUY NHẤT ghi lượt RA / VÀO LẠI bằng khuôn mặt (gọi từ recognition_service).
- `manual_movement`: check-out / vào lại thủ công (BR-63) — bắt buộc nguyên nhân + lý do, không tự làm cho mình.
- `get_attendance_movements`: dòng thời gian của một người cho báo cáo (lượt vào đầu + các lượt sau).
"""

from datetime import datetime
from typing import List, Optional

from sqlalchemy.orm import Session, joinedload

from app.core.errors import (
    BusinessRuleException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
    SessionClosedException,
)
from app.core.constants import ly_do_nhat_ky_thu_cong
from app.core.time import utcnow
from app.models.audit_log import ACTION_ATTENDANCE_MOVEMENT_MANUAL, TARGET_TYPE_ATTENDANCE
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS
from app.models.session import (
    ATTENDANCE_SOURCE_FACE,
    ATTENDANCE_SOURCE_MANUAL,
    ATTENDANCE_STATUS_PRESENT,
    MOVEMENT_DIRECTION_IN,
    MOVEMENT_DIRECTION_OUT,
    SESSION_STATUS_CONFIRMED,
    AttendanceMovement,
    AttendanceRecord,
    CheckinSession,
)
from app.models.user import User
from app.schemas.session import AttendanceMovementResponse, AttendanceRecordResponse, ManualMovementRequest
from app.services.attendance_writer import ep_diem
from app.services.audit_service import log_action, nhan_tai_su_kien
from app.services.event_service import lay_su_kien_trong_pham_vi
from app.services.ra_vao import MSG_CHI_CHECK_IN, luot_cuoi
from app.services.session_service import to_attendance_response, tu_dong_dong_phien

MSG_CHUA_CHECK_IN = "Người này chưa check-in nên chưa có lượt ra / vào."
MSG_DANG_O_TRONG = "Người này đang ở trong hội trường — không cần vào lại."
MSG_DA_RA = "Người này đã check-out — không cần check-out lại."


def them_luot_khuon_mat(
    db: Session,
    record: AttendanceRecord,
    direction: str,
    at: datetime,
    similarity: Optional[float],
    station_id: Optional[str] = None,
) -> AttendanceMovement:
    """Chỗ DUY NHẤT ghi lượt RA / VÀO LẠI bằng khuôn mặt. Người gọi đã kiểm hướng hợp lệ và tự commit."""
    luot = AttendanceMovement(
        record_id=record.id,
        direction=direction,
        at=at,
        source=ATTENDANCE_SOURCE_FACE,
        similarity_score=ep_diem(similarity),
        station_id=station_id,
    )
    db.add(luot)
    record.movements.append(luot)
    return luot


def _da_check_in(record: AttendanceRecord) -> bool:
    return record.status == ATTENDANCE_STATUS_PRESENT and record.source is not None and record.recorded_at is not None


def manual_movement(
    db: Session, organizer: User, session_id: str, data: ManualMovementRequest
) -> AttendanceRecordResponse:
    """Check-out / vào lại thủ công (POST /sessions/{id}/attendance/manual-movement, BR-63).

    Thứ tự kiểm: phiên tồn tại -> phạm vi (Trưởng ban + Nhóm Check-in) -> chưa xác nhận -> không làm cho mình
    (BR-53) -> có bản ghi -> đã check-in -> hướng khớp trạng thái hiện tại (RA khi đang trong, VÀO khi đang ngoài).
    """
    session = (
        db.query(CheckinSession)
        .options(joinedload(CheckinSession.event))
        .filter(CheckinSession.id == session_id)
        .first()
    )
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")
    tu_dong_dong_phien(db, session)
    lay_su_kien_trong_pham_vi(db, session.event_id, organizer, for_update=True, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS,))

    if session.status == SESSION_STATUS_CONFIRMED:
        raise SessionClosedException(message="Phiên đã xác nhận. Dùng chức năng sửa kết quả kèm lý do.")
    if not session.checkout_enabled:
        raise BusinessRuleException(message=MSG_CHI_CHECK_IN)  # BR-79: phiên chỉ check-in thì không có ra / vào
    if data.participant_id == organizer.id:
        raise ForbiddenException(message="Không tự check-out / vào lại thủ công cho chính mình ở sự kiện mình quản lý.")

    record = (
        db.query(AttendanceRecord)
        .filter(AttendanceRecord.session_id == session.id, AttendanceRecord.participant_id == data.participant_id)
        .with_for_update()
        .first()
    )
    if not record:
        raise NotFoundException(message="Người này không có trong danh sách đăng ký của sự kiện.")
    if not _da_check_in(record):
        raise BusinessRuleException(message=MSG_CHUA_CHECK_IN)

    cuoi = luot_cuoi(record, list(record.movements))
    dang_trong = cuoi is not None and cuoi[0] == MOVEMENT_DIRECTION_IN
    if data.direction == MOVEMENT_DIRECTION_OUT and not dang_trong:
        raise ConflictException(message=MSG_DA_RA)
    if data.direction == MOVEMENT_DIRECTION_IN and dang_trong:
        raise ConflictException(message=MSG_DANG_O_TRONG)

    ghi_chu = (data.reason_note or "").strip() or None  # N12: lý do tùy chọn
    luot = AttendanceMovement(
        record_id=record.id,
        direction=data.direction,
        at=utcnow(),
        source=ATTENDANCE_SOURCE_MANUAL,
        manual_reason=data.manual_reason,
        reason_note=ghi_chu,
        actor_id=organizer.id,
        actor_name=organizer.full_name,
    )
    db.add(luot)
    record.movements.append(luot)

    nguoi = db.query(User).filter(User.id == record.participant_id).first()
    log_action(
        db=db,
        actor=organizer,
        action=ACTION_ATTENDANCE_MOVEMENT_MANUAL,
        target_type=TARGET_TYPE_ATTENDANCE,
        target_id=record.id,
        target_label=nhan_tai_su_kien(
            session.event.code, nguoi.full_name if nguoi else "", nguoi.organization if nguoi else ""
        ),
        reason=ly_do_nhat_ky_thu_cong(data.manual_reason, ghi_chu),
    )
    db.commit()
    db.refresh(record)
    return to_attendance_response(record, nguoi)


def get_attendance_movements(db: Session, user: User, record_id: str) -> List[AttendanceMovementResponse]:
    """Dòng thời gian ra / vào của một người (GET /attendance/{recordId}/movements). Chưa check-in -> rỗng."""
    record = db.query(AttendanceRecord).filter(AttendanceRecord.id == record_id).first()
    if not record:
        raise NotFoundException(message="Không tìm thấy kết quả check-in.")
    session = db.query(CheckinSession).filter(CheckinSession.id == record.session_id).first()
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")
    lay_su_kien_trong_pham_vi(
        db, session.event_id, user, for_update=False, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS)
    )
    if not _da_check_in(record):
        return []

    assert record.recorded_at is not None and record.source is not None
    dau = AttendanceMovementResponse(
        id=record.id,
        direction=MOVEMENT_DIRECTION_IN,
        at=record.recorded_at,
        source=record.source,
        manual_reason=record.manual_reason,
        reason_note=record.reason_note,
        actor_name=None,
        is_first=True,
    )
    sau = [
        AttendanceMovementResponse(
            id=m.id,
            direction=m.direction,
            at=m.at,
            source=m.source,
            manual_reason=m.manual_reason,
            reason_note=m.reason_note,
            actor_name=m.actor_name,
            is_first=False,
        )
        for m in sorted(record.movements, key=lambda m: (m.at, m.id))
    ]
    return [dau] + sau
