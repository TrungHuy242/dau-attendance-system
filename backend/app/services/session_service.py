"""Service xử lý toàn bộ logic nghiệp vụ Phiên check-in và Điểm danh thủ công (Chức năng 7)."""

from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.errors import (
    BusinessRuleException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
    SessionClosedException,
)
from app.core.time import utcnow
from app.models.audit_log import (
    ACTION_ATTENDANCE_MANUAL,
    ACTION_SESSION_CLOSE,
    ACTION_SESSION_CONFIRM,
    ACTION_SESSION_OPEN,
    TARGET_TYPE_ATTENDANCE,
    TARGET_TYPE_SESSION,
)
from app.models.event import Event
from app.models.registration import Registration
from app.models.session import AttendanceRecord, CheckinSession
from app.models.user import User
from app.schemas.session import (
    AttendanceRecordResponse,
    ManualAttendanceRequest,
    MyAttendanceItem,
    MyAttendanceSessionBrief,
    MySessionDetailResponse,
    SessionResponse,
    SessionStats,
)
from app.services.audit_service import log_action
from app.services.event_service import lay_su_kien_trong_pham_vi

VN_TZ = timezone(timedelta(hours=7))


def tu_dong_dong_phien(db: Session, session: CheckinSession) -> CheckinSession:
    """Tự động đóng phiên nếu đang OPEN mà giờ hiện tại > events.ends_at (Mục 3).
    
    Chuyển status sang CLOSED, đặt closed_at = ends_at, commit.
    Gọi hàm này ở mọi chỗ đọc hoặc ghi phiên và khi dựng checkinSession trong EventResponse.
    """
    if session.status == "OPEN":
        event = session.event
        if event is None:
            event = db.query(Event).filter(Event.id == session.event_id).first()
            session.event = event

        now = utcnow()
        if event and now > event.ends_at:
            session.status = "CLOSED"
            session.closed_at = event.ends_at
            db.commit()
            db.refresh(session)
    return session


def tinh_stats_phien(db: Session, session_id: str) -> SessionStats:
    """Thống kê điểm danh của phiên bằng một câu SQL duy nhất (Mục 2)."""
    stmt = select(
        func.count().label("total"),
        func.count().filter(AttendanceRecord.status == "PRESENT").label("present"),
        func.count().filter(AttendanceRecord.status == "ABSENT").label("absent"),
        func.count().filter(AttendanceRecord.status == "PRESENT", AttendanceRecord.source == "FACE").label("by_face"),
        func.count().filter(AttendanceRecord.status == "PRESENT", AttendanceRecord.source == "MANUAL").label("by_manual"),
    ).where(AttendanceRecord.session_id == session_id)
    row = db.execute(stmt).one()
    return SessionStats(
        total=row.total or 0,
        present=row.present or 0,
        absent=row.absent or 0,
        by_face=row.by_face or 0,
        by_manual=row.by_manual or 0,
    )


def to_attendance_response(
    att: AttendanceRecord,
    user: Optional[User] = None,
) -> AttendanceRecordResponse:
    """Chuyển đổi AttendanceRecord ORM và User sang AttendanceRecordResponse đủ 15 trường."""
    u = user or getattr(att, "participant", None)
    full_name = u.full_name if u else ""
    organization = u.organization if u else ""
    student_code = u.student_code if u else None

    return AttendanceRecordResponse(
        id=att.id,
        session_id=att.session_id,
        participant_id=att.participant_id,
        full_name=full_name,
        organization=organization,
        student_code=student_code,
        status=att.status,
        source=att.source,
        manual_reason=att.manual_reason,
        reason_note=att.reason_note,
        similarity_score=att.similarity_score,
        liveness_passed=att.liveness_passed,
        recorded_at=att.recorded_at,
        has_corrections=att.has_corrections,
        identity_verified=att.identity_verified,
    )


def to_session_response(
    session: CheckinSession,
    db: Session,
    stats: Optional[SessionStats] = None,
) -> SessionResponse:
    """Chuyển đổi CheckinSession ORM sang SessionResponse đủ 11 trường."""
    if stats is None:
        stats = tinh_stats_phien(db, session.id)

    event = session.event
    if event is None:
        event = db.query(Event).filter(Event.id == session.event_id).first()

    event_code = event.code if event else ""
    event_name = event.name if event else ""

    return SessionResponse(
        id=session.id,
        event_id=session.event_id,
        event_code=event_code,
        event_name=event_name,
        organizer_id=session.opened_by_id,
        organizer_name=session.opened_by_name,
        status=session.status,
        opened_at=session.opened_at,
        closed_at=session.closed_at,
        confirmed_at=session.confirmed_at,
        stats=stats,
    )


def open_session(db: Session, organizer: User, event_id: str) -> SessionResponse:
    """Mở phiên check-in cho sự kiện (POST /events/{id}/session, BR-10, BR-11).
    
    Quy tắc kiểm tra theo đúng thứ tự (Mục 5):
    1. Phạm vi: chỉ chủ sự kiện; người quản lý khác + bản nháp -> 404, đã công bố -> 403.
    2. Bản nháp -> 422
    3. Đã có phiên -> 409 (IntegrityError -> 409)
    4. Giờ hiện tại < starts_at - 30 phút -> 422 có giờ Việt Nam
    5. Giờ hiện tại > ends_at -> tạo phiên trạng thái CLOSED ngay, closed_at = opened_at
    6. Còn lại -> OPEN
    7. Tạo bản ghi rỗng cho mỗi người đã đăng ký: ABSENT, source=None
    8. Nhật ký SESSION_OPEN, target_type='Session'
    """
    # 1. Phạm vi
    event = lay_su_kien_trong_pham_vi(db, event_id, organizer, for_update=True)

    # 2. Bản nháp -> 422
    if event.published_at is None:
        raise BusinessRuleException(message="Sự kiện còn là bản nháp. Công bố trước khi mở phiên.")

    # 3. Đã có phiên -> 409
    existing = db.query(CheckinSession).filter(CheckinSession.event_id == event.id).first()
    if existing:
        raise ConflictException(message="Sự kiện này đã có phiên check-in. Mỗi sự kiện chỉ một phiên.")

    now = utcnow()
    earliest_open = event.starts_at - timedelta(minutes=settings.CHECKIN_OPEN_BEFORE_MINUTES)

    # 4. Giờ hiện tại < starts_at - 30 phút -> 422
    if now < earliest_open:
        earliest_open_vn = earliest_open.astimezone(VN_TZ)
        time_str = earliest_open_vn.strftime("%H:%M %d/%m/%Y")
        raise BusinessRuleException(
            message=f"Chưa tới giờ mở check-in. Mở được từ {time_str} (30 phút trước giờ bắt đầu)."
        )

    # 5 & 6. Xác định trạng thái ban đầu
    if now > event.ends_at:
        status = "CLOSED"
        opened_at = now
        closed_at = now
    else:
        status = "OPEN"
        opened_at = now
        closed_at = None

    # Tạo phiên
    session = CheckinSession(
        event_id=event.id,
        status=status,
        opened_by_id=organizer.id,
        opened_by_name=organizer.full_name,
        opened_at=opened_at,
        closed_at=closed_at,
        confirmed_at=None,
    )
    db.add(session)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise ConflictException(message="Sự kiện này đã có phiên check-in. Mỗi sự kiện chỉ một phiên.")

    # 7. Tạo bản ghi điểm danh rỗng cho tất cả người đã đăng ký
    registrations = db.query(Registration).filter(Registration.event_id == event.id).all()
    attendance_records = []
    for reg in registrations:
        rec = AttendanceRecord(
            session_id=session.id,
            participant_id=reg.participant_id,
            status="ABSENT",
            source=None,
            manual_reason=None,
            reason_note=None,
            similarity_score=None,
            liveness_passed=None,
            recorded_at=None,
            has_corrections=False,
            identity_verified=False,
        )
        attendance_records.append(rec)
    if attendance_records:
        db.add_all(attendance_records)

    # 8. Nhật ký SESSION_OPEN
    log_action(
        db=db,
        actor=organizer,
        action=ACTION_SESSION_OPEN,
        target_type=TARGET_TYPE_SESSION,
        target_id=session.id,
        target_label=f"{event.code} · {event.name}",
    )
    db.commit()
    db.refresh(session)
    session.event = event

    stats = SessionStats(
        total=len(attendance_records),
        present=0,
        absent=len(attendance_records),
        by_face=0,
        by_manual=0,
    )
    return to_session_response(session, db, stats=stats)


def get_session(db: Session, user: User, session_id: str) -> SessionResponse:
    """Lấy chi tiết phiên check-in (GET /sessions/{id})."""
    session = (
        db.query(CheckinSession)
        .options(joinedload(CheckinSession.event))
        .filter(CheckinSession.id == session_id)
        .first()
    )
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")

    tu_dong_dong_phien(db, session)
    lay_su_kien_trong_pham_vi(db, session.event_id, user, for_update=False)
    return to_session_response(session, db)


def get_session_attendance(db: Session, user: User, session_id: str) -> List[AttendanceRecordResponse]:
    """Lấy danh sách điểm danh của phiên (GET /sessions/{id}/attendance)."""
    session = (
        db.query(CheckinSession)
        .options(joinedload(CheckinSession.event))
        .filter(CheckinSession.id == session_id)
        .first()
    )
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")

    tu_dong_dong_phien(db, session)
    lay_su_kien_trong_pham_vi(db, session.event_id, user, for_update=False)

    records = (
        db.query(AttendanceRecord, User)
        .join(User, AttendanceRecord.participant_id == User.id)
        .filter(AttendanceRecord.session_id == session.id)
        .order_by(User.full_name.asc())
        .all()
    )

    return [to_attendance_response(att, u) for att, u in records]


def get_session_verifications(db: Session, user: User, session_id: str) -> List[dict]:
    """Danh sách "Chờ xác minh" của phiên (GET /sessions/{id}/verifications, khung bên phải MH-23).

    Trả RỖNG — và rỗng là đúng sự thật: chưa có bảng hồ sơ khuôn mặt nên không thể có hồ sơ
    PENDING_VERIFICATION nào đứng trước camera. Chức năng hồ sơ khuôn mặt / xác minh (BR-36) sẽ
    thay bằng dữ liệu thật. Vẫn kiểm phạm vi như mọi endpoint của phiên.
    """
    session = db.query(CheckinSession).filter(CheckinSession.id == session_id).first()
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")
    lay_su_kien_trong_pham_vi(db, session.event_id, user, for_update=False)
    return []


def manual_attendance(
    db: Session,
    organizer: User,
    session_id: str,
    data: ManualAttendanceRequest,
) -> AttendanceRecordResponse:
    """Điểm danh thủ công (POST /sessions/{id}/attendance/manual, BR-17, BR-18).
    
    Quy tắc (Mục 6):
    1. Phiên CONFIRMED -> 409 SESSION_CLOSED
    2. Phiên OPEN hoặc CLOSED đều được
    3. participantId == organizer.id -> 403
    4. Không có bản ghi trong phiên -> 404
    5. Bản ghi đã PRESENT -> 409
    6. Cập nhật PRESENT, MANUAL, ghi nhận lý do
    7. Ghi nhật ký ATTENDANCE_MANUAL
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
    lay_su_kien_trong_pham_vi(db, session.event_id, organizer, for_update=True)

    if session.status == "CONFIRMED":
        raise SessionClosedException(message="Phiên đã xác nhận. Dùng chức năng sửa kết quả kèm lý do.")

    if data.participant_id == organizer.id:
        raise ForbiddenException(message="Không tự check-in thủ công cho chính mình ở sự kiện mình quản lý.")

    att_rec = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.session_id == session.id,
            AttendanceRecord.participant_id == data.participant_id,
        )
        .with_for_update()
        .first()
    )
    if not att_rec:
        raise NotFoundException(message="Người này không có trong danh sách đăng ký của sự kiện.")

    if att_rec.status == "PRESENT":
        raise ConflictException(message="Người này đã được ghi nhận có mặt.")

    att_rec.status = "PRESENT"
    att_rec.source = "MANUAL"
    att_rec.manual_reason = data.manual_reason
    att_rec.reason_note = data.reason_note.strip()
    att_rec.similarity_score = None
    att_rec.liveness_passed = None
    att_rec.recorded_at = utcnow()

    participant = db.query(User).filter(User.id == data.participant_id).first()
    p_name = participant.full_name if participant else ""
    p_org = participant.organization if participant else ""

    log_action(
        db=db,
        actor=organizer,
        action=ACTION_ATTENDANCE_MANUAL,
        target_type=TARGET_TYPE_ATTENDANCE,
        target_id=att_rec.id,
        target_label=f"{p_name} · {p_org}",
        reason=data.reason_note.strip(),
    )
    db.commit()
    db.refresh(att_rec)

    return to_attendance_response(att_rec, participant)


def close_session(db: Session, organizer: User, session_id: str) -> SessionResponse:
    """Đóng phiên check-in (POST /sessions/{id}/close)."""
    session = (
        db.query(CheckinSession)
        .options(joinedload(CheckinSession.event))
        .filter(CheckinSession.id == session_id)
        .first()
    )
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")

    tu_dong_dong_phien(db, session)
    lay_su_kien_trong_pham_vi(db, session.event_id, organizer, for_update=True)

    if session.status != "OPEN":
        raise ConflictException(message="Phiên này không ở trạng thái đang mở.")

    now = utcnow()
    session.status = "CLOSED"
    session.closed_at = now

    log_action(
        db=db,
        actor=organizer,
        action=ACTION_SESSION_CLOSE,
        target_type=TARGET_TYPE_SESSION,
        target_id=session.id,
        target_label=f"{session.event.code} · {session.event.name}",
    )
    db.commit()
    db.refresh(session)

    return to_session_response(session, db)


def confirm_session(db: Session, organizer: User, session_id: str) -> SessionResponse:
    """Xác nhận danh sách điểm danh của phiên (POST /sessions/{id}/confirm)."""
    session = (
        db.query(CheckinSession)
        .options(joinedload(CheckinSession.event))
        .filter(CheckinSession.id == session_id)
        .first()
    )
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")

    tu_dong_dong_phien(db, session)
    lay_su_kien_trong_pham_vi(db, session.event_id, organizer, for_update=True)

    if session.status != "CLOSED":
        raise ConflictException(message="Chỉ xác nhận được phiên đã đóng và chưa xác nhận.")

    now = utcnow()
    session.status = "CONFIRMED"
    session.confirmed_at = now

    log_action(
        db=db,
        actor=organizer,
        action=ACTION_SESSION_CONFIRM,
        target_type=TARGET_TYPE_SESSION,
        target_id=session.id,
        target_label=f"{session.event.code} · {session.event.name}",
    )
    db.commit()
    db.refresh(session)

    return to_session_response(session, db)


def get_my_attendance_history(db: Session, participant: User) -> List[MyAttendanceItem]:
    """Lấy danh sách lịch sử điểm danh của chính người tham gia (GET /me/attendance).
    
    Quy tắc (Chức năng 8):
    - Chỉ lấy bản ghi của người đang đăng nhập.
    - Chỉ ở các phiên có trạng thái CLOSED hoặc CONFIRMED (phiên OPEN không hiện).
    - Tự động đóng các phiên liên quan quá giờ kết thúc trước khi lọc.
    - Sắp theo session.openedAt giảm dần (mới nhất trước).
    - Một câu truy vấn JOIN duy nhất tránh N+1.
    """
    # 1. Tự động đóng các phiên OPEN liên quan nếu đã quá giờ kết thúc
    open_sessions = (
        db.query(CheckinSession)
        .options(joinedload(CheckinSession.event))
        .join(AttendanceRecord, AttendanceRecord.session_id == CheckinSession.id)
        .filter(
            AttendanceRecord.participant_id == participant.id,
            CheckinSession.status == "OPEN",
        )
        .all()
    )
    for s in open_sessions:
        tu_dong_dong_phien(db, s)

    # 2. Truy vấn danh sách bản ghi kèm phiên và sự kiện trong một câu SQL
    rows = (
        db.query(AttendanceRecord, CheckinSession, Event, User)
        .join(CheckinSession, AttendanceRecord.session_id == CheckinSession.id)
        .join(Event, CheckinSession.event_id == Event.id)
        .join(User, AttendanceRecord.participant_id == User.id)
        .filter(
            AttendanceRecord.participant_id == participant.id,
            CheckinSession.status.in_(["CLOSED", "CONFIRMED"]),
        )
        .order_by(CheckinSession.opened_at.desc(), AttendanceRecord.id.asc())
        .all()
    )

    items = []
    for att, sess, evt, u in rows:
        rec_resp = to_attendance_response(att, u)
        sess_brief = MyAttendanceSessionBrief(
            id=sess.id,
            event_id=evt.id,
            event_code=evt.code,
            event_name=evt.name,
            opened_at=sess.opened_at,
            status=sess.status,
        )
        items.append(MyAttendanceItem(record=rec_resp, session=sess_brief))
    return items


def get_my_session_detail(
    db: Session,
    participant: User,
    session_id: str,
) -> MySessionDetailResponse:
    """Lấy chi tiết kết quả tham gia của chính người dùng ở một phiên (GET /me/sessions/{id}).
    
    Quy tắc (Chức năng 8):
    - Phiên không tồn tại hoặc người đó không có bản ghi trong phiên -> 404
      'Không tìm thấy kết quả của bạn ở sự kiện này.' (không trả 403 để tránh lộ thông tin).
    """
    session = (
        db.query(CheckinSession)
        .options(joinedload(CheckinSession.event))
        .filter(CheckinSession.id == session_id)
        .first()
    )
    if not session:
        raise NotFoundException(message="Không tìm thấy kết quả của bạn ở sự kiện này.")

    tu_dong_dong_phien(db, session)

    att = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.session_id == session.id,
            AttendanceRecord.participant_id == participant.id,
        )
        .first()
    )
    if not att:
        raise NotFoundException(message="Không tìm thấy kết quả của bạn ở sự kiện này.")

    session_resp = to_session_response(session, db)
    record_resp = to_attendance_response(att, participant)
    return MySessionDetailResponse(session=session_resp, record=record_resp)

