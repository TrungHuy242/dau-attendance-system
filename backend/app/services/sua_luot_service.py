"""Sửa lượt ra / vào SAU khi phiên đã xác nhận (docs/09 BR-67).

Trưởng ban thêm một lượt (quên check-out, trạm hỏng...) hoặc xóa một lượt ghi nhầm, bắt buộc lý do. Mỗi lần sửa ghi:
- một dòng `attendance_changes` (field = "movement", old / new = mô tả lượt) — hiện ở "Lịch sử sửa" của bản ghi;
- một dòng nhật ký thao tác `ATTENDANCE_MOVEMENT_EDIT`.

Ràng buộc:
- Chỉ Trưởng ban (như sửa kết quả, BR-19); không sửa lượt của chính mình (BR-53).
- Chỉ khi phiên đã `CONFIRMED`; trước đó dùng check-out / vào lại thủ công (BR-63).
- Lượt VÀO đầu tiên (check-in, chính `recorded_at`) không xóa / không thêm trước nó ở đây — đó là việc của sửa kết quả.
- Sau khi sửa, dãy lượt phải luân phiên VÀO -> RA -> VÀO...; thời điểm thêm phải sau lượt check-in và không ở tương lai.
"""

from datetime import timedelta, timezone
from typing import List, Tuple

from sqlalchemy.orm import Session

from app.core.errors import BusinessRuleException, ConflictException, ForbiddenException, NotFoundException
from app.core.time import utcnow
from app.models.audit_log import ACTION_ATTENDANCE_MOVEMENT_EDIT, TARGET_TYPE_ATTENDANCE
from app.models.session import (
    ATTENDANCE_SOURCE_MANUAL,
    ATTENDANCE_STATUS_PRESENT,
    MOVEMENT_DIRECTION_IN,
    MOVEMENT_DIRECTION_OUT,
    SESSION_STATUS_CONFIRMED,
    AttendanceChange,
    AttendanceMovement,
    AttendanceRecord,
    CheckinSession,
)
from app.models.user import User
from app.schemas.session import AttendanceMovementResponse, MovementAddRequest, MovementDeleteRequest
from app.services.audit_service import log_action
from app.services.event_service import lay_su_kien_trong_pham_vi
from app.services.ra_vao_service import get_attendance_movements

TRUONG_LICH_SU = "movement"
_VN = timezone(timedelta(hours=7))
_TEN_HUONG = {MOVEMENT_DIRECTION_IN: "Vào", MOVEMENT_DIRECTION_OUT: "Ra"}


def mo_ta_luot(huong: str, luc) -> str:
    """"Ra · 14:05 28/11" — giờ Việt Nam, để đọc trong lịch sử sửa."""
    return f"{_TEN_HUONG.get(huong, huong)} · {luc.astimezone(_VN).strftime('%H:%M %d/%m')}"


def kiem_luan_phien(luot: List[Tuple[str, object]]) -> bool:
    """Dãy (hướng, thời điểm) đã sắp xếp, bắt đầu bằng lượt check-in VÀO, phải luân phiên VÀO / RA."""
    mong = MOVEMENT_DIRECTION_IN
    for huong, _ in luot:
        if huong != mong:
            return False
        mong = MOVEMENT_DIRECTION_OUT if mong == MOVEMENT_DIRECTION_IN else MOVEMENT_DIRECTION_IN
    return True


def _ban_ghi_duoc_sua(db: Session, user: User, record_id: str) -> Tuple[AttendanceRecord, CheckinSession]:
    record = db.query(AttendanceRecord).filter(AttendanceRecord.id == record_id).with_for_update().first()
    if not record:
        raise NotFoundException(message="Không tìm thấy kết quả check-in.")
    session = db.query(CheckinSession).filter(CheckinSession.id == record.session_id).first()
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")
    # Chỉ Trưởng ban (không truyền nhóm nào: thành viên mọi nhóm -> 403, Admin sửa -> 403).
    lay_su_kien_trong_pham_vi(db, session.event_id, user, for_update=True)
    if session.status != SESSION_STATUS_CONFIRMED:
        raise ConflictException(message="Phiên chưa xác nhận — dùng check-out / vào lại thủ công ở màn check-in.")
    if record.participant_id == user.id:
        raise ForbiddenException(message="Không tự sửa lượt ra / vào của chính mình ở sự kiện mình quản lý.")
    if record.status != ATTENDANCE_STATUS_PRESENT or record.recorded_at is None:
        raise BusinessRuleException(message="Người này không có mặt — không có lượt ra / vào để sửa.")
    return record, session


def _ghi_lich_su(db: Session, user: User, record: AttendanceRecord, cu, moi, ly_do: str) -> None:
    db.add(AttendanceChange(
        record_id=record.id, field=TRUONG_LICH_SU, old_value=cu, new_value=moi, reason=ly_do,
        changed_by_id=user.id, changed_by_name=user.full_name, changed_at=utcnow(),
    ))
    log_action(
        db=db, actor=user, action=ACTION_ATTENDANCE_MOVEMENT_EDIT, target_type=TARGET_TYPE_ATTENDANCE,
        target_id=record.id, target_label=f"{record.participant.full_name if record.participant else record.id}",
        reason=f"{'Thêm' if moi else 'Xóa'} lượt {moi or cu}: {ly_do}",
    )


def them_luot(db: Session, user: User, record_id: str, data: MovementAddRequest) -> List[AttendanceMovementResponse]:
    record, session = _ban_ghi_duoc_sua(db, user, record_id)
    if not session.checkout_enabled:
        raise BusinessRuleException(message="Phiên này chỉ check-in — không thêm lượt ra / vào.")  # BR-79
    luc = data.at
    if luc <= record.recorded_at:
        raise BusinessRuleException(message="Thời điểm phải sau lượt check-in.")
    if luc > utcnow():
        raise BusinessRuleException(message="Không thêm lượt ở tương lai.")
    day = sorted(
        [(MOVEMENT_DIRECTION_IN, record.recorded_at)] + [(m.direction, m.at) for m in record.movements] + [(data.direction, luc)],
        key=lambda x: x[1],
    )
    if not kiem_luan_phien(day):
        raise BusinessRuleException(message="Lượt không hợp lệ: vào / ra phải xen kẽ (sau lượt vào là lượt ra, và ngược lại).")
    db.add(AttendanceMovement(
        record_id=record.id, direction=data.direction, at=luc, source=ATTENDANCE_SOURCE_MANUAL,
        reason_note=data.reason, actor_id=user.id, actor_name=user.full_name,
    ))
    _ghi_lich_su(db, user, record, None, mo_ta_luot(data.direction, luc), data.reason)
    db.commit()
    return get_attendance_movements(db, user, record.id)


def xoa_luot(
    db: Session, user: User, record_id: str, movement_id: str, data: MovementDeleteRequest
) -> List[AttendanceMovementResponse]:
    record, _ = _ban_ghi_duoc_sua(db, user, record_id)
    luot = next((m for m in record.movements if m.id == movement_id), None)
    if luot is None:
        raise NotFoundException(message="Không tìm thấy lượt này (lượt check-in đầu tiên sửa ở 'Sửa kết quả').")
    day = sorted(
        [(MOVEMENT_DIRECTION_IN, record.recorded_at)] + [(m.direction, m.at) for m in record.movements if m.id != movement_id],
        key=lambda x: x[1],
    )
    if not kiem_luan_phien(day):
        raise BusinessRuleException(
            message="Xóa lượt này làm vào / ra không còn xen kẽ — xóa lượt liền kề trước (hoặc xóa từ lượt cuối)."
        )
    cu = mo_ta_luot(luot.direction, luot.at)
    db.delete(luot)
    _ghi_lich_su(db, user, record, cu, None, data.reason)
    db.commit()
    db.refresh(record)
    return get_attendance_movements(db, user, record.id)
