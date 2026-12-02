"""Service xử lý toàn bộ logic nghiệp vụ Phiên check-in và Điểm danh thủ công (Chức năng 7)."""

from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.config import settings
from app.core.errors import (
    BusinessRuleException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
    SessionClosedException,
    ValidationException,
)
from app.core.constants import ly_do_nhat_ky_thu_cong
from app.core.time import utcnow
from app.models.audit_log import (
    ACTION_ATTENDANCE_MANUAL,
    ACTION_ATTENDANCE_UPDATE,
    ACTION_SESSION_CHECKOUT,
    ACTION_SESSION_CLOSE,
    ACTION_SESSION_CONFIRM,
    ACTION_SESSION_LIVENESS,
    ACTION_SESSION_OPEN,
    TARGET_TYPE_ATTENDANCE,
    TARGET_TYPE_SESSION,
)
from app.models.event import Event
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS
from app.models.face_profile import FACE_PROFILE_PENDING_VERIFICATION, FaceProfile
from app.models.identity_verification import (
    IDENTITY_VERIFICATION_STATUS_PENDING,
    IdentityVerification,
)
from app.models.registration import Registration
from app.models.session import (
    ATTENDANCE_SOURCE_FACE,
    ATTENDANCE_SOURCE_MANUAL,
    ATTENDANCE_STATUS_ABSENT,
    ATTENDANCE_STATUS_PRESENT,
    MOVEMENT_DIRECTION_OUT,
    AttendanceChange,
    AttendanceMovement,
    AttendanceRecord,
    CheckinSession,
    SESSION_STATUS_CLOSED,
    SESSION_STATUS_CONFIRMED,
    SESSION_STATUS_OPEN,
    VALID_FACE_CORRECTIONS,
    VALID_MANUAL_REASONS,
)
from app.models.station import CheckinStation
from app.models.user import User
from app.schemas.recognition import SessionVerificationResponse
from app.schemas.session import (
    AttendanceChangeResponse,
    AttendanceRecordResponse,
    ManualAttendanceRequest,
    MyAttendanceItem,
    MyAttendanceSessionBrief,
    MySessionDetailResponse,
    PatchAttendanceRequest,
    SessionCheckoutRequest,
    SessionLivenessRequest,
    SessionResponse,
    SessionStats,
)
from app.services.audit_service import log_action, nhan_tai_su_kien
from app.services.event_service import lay_su_kien_trong_pham_vi
from app.services.ra_vao import KHONG_CO_MAT, TomTatRaVao, tom_tat_ra_vao


VN_TZ = timezone(timedelta(hours=7))


def tu_dong_dong_phien(db: Session, session: CheckinSession) -> CheckinSession:
    """Tự động đóng phiên nếu đang OPEN mà giờ hiện tại > events.ends_at (Mục 3).
    
    Chuyển status sang CLOSED, đặt closed_at = ends_at, commit.
    Gọi hàm này ở mọi chỗ đọc hoặc ghi phiên và khi dựng checkinSession trong EventResponse.
    """
    if session.status == SESSION_STATUS_OPEN:
        event = session.event
        if event is None:
            event = db.query(Event).filter(Event.id == session.event_id).first()
            session.event = event

        now = utcnow()
        if event and now > event.ends_at:
            session.status = SESSION_STATUS_CLOSED
            session.closed_at = event.ends_at
            db.commit()
            db.refresh(session)
    return session


def _so_nguoi_da_ra(db: Session, session_id: str) -> int:
    """Số người Có mặt mà lượt CUỐI là RA (docs/09). Lượt vào đầu không nằm trong bảng lượt, nên người chưa có
    lượt nào vẫn đang ở trong; chỉ cần xét lượt mới nhất của những bản ghi có lượt."""
    moi_nhat = (
        select(
            AttendanceMovement.record_id,
            AttendanceMovement.direction,
            func.row_number()
            .over(
                partition_by=AttendanceMovement.record_id,
                order_by=(AttendanceMovement.at.desc(), AttendanceMovement.id.desc()),
            )
            .label("thu_tu"),
        )
        .join(AttendanceRecord, AttendanceRecord.id == AttendanceMovement.record_id)
        .where(
            AttendanceRecord.session_id == session_id,
            AttendanceRecord.status == ATTENDANCE_STATUS_PRESENT,
        )
        .subquery()
    )
    stmt = select(func.count()).select_from(moi_nhat).where(
        moi_nhat.c.thu_tu == 1, moi_nhat.c.direction == MOVEMENT_DIRECTION_OUT
    )
    return int(db.execute(stmt).scalar() or 0)


def tinh_stats_phien(db: Session, session_id: str) -> SessionStats:
    """Thống kê điểm danh của phiên (Mục 2) + số người đang ở trong / đã ra (docs/09)."""
    stmt = select(
        func.count().label("total"),
        func.count().filter(AttendanceRecord.status == ATTENDANCE_STATUS_PRESENT).label("present"),
        func.count().filter(AttendanceRecord.status == ATTENDANCE_STATUS_ABSENT).label("absent"),
        func.count().filter(AttendanceRecord.status == ATTENDANCE_STATUS_PRESENT, AttendanceRecord.source == ATTENDANCE_SOURCE_FACE).label("by_face"),
        func.count().filter(AttendanceRecord.status == ATTENDANCE_STATUS_PRESENT, AttendanceRecord.source == ATTENDANCE_SOURCE_MANUAL).label("by_manual"),
    ).where(AttendanceRecord.session_id == session_id)
    row = db.execute(stmt).one()
    present = row.present or 0
    da_ra = _so_nguoi_da_ra(db, session_id)
    return SessionStats(
        total=row.total or 0,
        present=present,
        absent=row.absent or 0,
        by_face=row.by_face or 0,
        by_manual=row.by_manual or 0,
        inside=max(0, present - da_ra),
        checked_out=da_ra,
    )


def tom_tat_cua_ban_ghi(att: AttendanceRecord, now: Optional[datetime] = None) -> TomTatRaVao:
    """Tóm tắt ra / vào của một bản ghi, đọc lượt + sự kiện qua quan hệ ORM.

    Danh sách nhiều bản ghi phải nạp sẵn `movements` (selectinload) để không thành N+1; phiên và sự kiện là chung
    nên chỉ tốn một lần nạp nhờ identity map.
    """
    session = att.session
    event = session.event if session is not None else None
    if session is None or event is None:
        return KHONG_CO_MAT
    return tom_tat_ra_vao(att, list(att.movements), event, session.status, now or utcnow(), session.checkout_enabled)


def to_attendance_response(
    att: AttendanceRecord,
    user: Optional[User] = None,
    tom_tat: Optional[TomTatRaVao] = None,
) -> AttendanceRecordResponse:
    """Chuyển đổi AttendanceRecord ORM và User sang AttendanceRecordResponse (15 trường gốc + ra / vào)."""
    u = user or getattr(att, "participant", None)
    full_name = u.full_name if u else ""
    organization = u.organization if u else ""
    student_code = u.student_code if u else None
    tt = tom_tat if tom_tat is not None else tom_tat_cua_ban_ghi(att)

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
        inside=tt.inside,
        last_out_at=tt.last_out_at,
        movement_count=tt.movement_count,
        presence_seconds=tt.presence_seconds,
        presence_estimated=tt.presence_estimated,
        early_leave=tt.early_leave,
        no_checkout=tt.no_checkout,
        enough_presence=tt.enough_presence,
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
        liveness_mode_in=session.liveness_mode_in,
        liveness_mode_out=session.liveness_mode_out,
        checkout_enabled=session.checkout_enabled,
    )


TEN_CHE_DO = {"PASSIVE": "Thụ động", "ACTION": "Có động tác", "OFF": "Tắt"}


def set_session_liveness(
    db: Session, user: User, session_id: str, data: SessionLivenessRequest
) -> SessionResponse:
    """Đổi chế độ chống giả mạo của MỘT cửa (PUT /sessions/{id}/liveness, docs/09 BR-74, BR-77).

    Chỉ Trưởng ban (Nhóm Check-in, Nhóm Mời khách, Admin -> 403). Phiên đã xác nhận -> 409. Đổi thật mới ghi nhật ký;
    gửi lại đúng giá trị đang có thì không đổi gì.
    """
    session = (
        db.query(CheckinSession)
        .options(joinedload(CheckinSession.event))
        .filter(CheckinSession.id == session_id)
        .with_for_update(of=CheckinSession)
        .first()
    )
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")
    tu_dong_dong_phien(db, session)
    lay_su_kien_trong_pham_vi(db, session.event_id, user, for_update=True)
    if session.status == SESSION_STATUS_CONFIRMED:
        raise ConflictException(message="Phiên đã xác nhận, không đổi cài đặt camera được nữa.")

    cot = "liveness_mode_out" if data.direction == MOVEMENT_DIRECTION_OUT else "liveness_mode_in"
    if getattr(session, cot) != data.mode:
        setattr(session, cot, data.mode)
        cua = "RA" if data.direction == MOVEMENT_DIRECTION_OUT else "VÀO"
        log_action(
            db=db,
            actor=user,
            action=ACTION_SESSION_LIVENESS,
            target_type=TARGET_TYPE_SESSION,
            target_id=session.id,
            target_label=f"{session.event.code} · {session.event.name}",
            reason=f"Chống giả mạo cửa {cua}: {TEN_CHE_DO[data.mode]}",
        )
        db.commit()
        db.refresh(session)
    return to_session_response(session, db)


def set_session_checkout(
    db: Session, user: User, session_id: str, data: SessionCheckoutRequest
) -> SessionResponse:
    """Bật / tắt theo dõi check-out của phiên (PUT /sessions/{id}/checkout, docs/09 mục 3.7, BR-79).

    Quyền như chống giả mạo: chỉ Trưởng ban; phiên đã xác nhận -> 409. TẮT bị chặn (409, kèm lý do) khi đã có lượt RA
    hoặc còn trạm cửa RA chưa gỡ — để dữ liệu ra / vào không nửa vời. Gửi lại đúng giá trị đang có thì không đổi gì.
    """
    session = (
        db.query(CheckinSession)
        .options(joinedload(CheckinSession.event))
        .filter(CheckinSession.id == session_id)
        .with_for_update(of=CheckinSession)
        .first()
    )
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")
    tu_dong_dong_phien(db, session)
    lay_su_kien_trong_pham_vi(db, session.event_id, user, for_update=True)
    if session.status == SESSION_STATUS_CONFIRMED:
        raise ConflictException(message="Phiên đã xác nhận, không đổi cài đặt camera được nữa.")
    if session.checkout_enabled == data.enabled:
        return to_session_response(session, db)

    if not data.enabled:
        so_luot_ra = (
            db.query(func.count(AttendanceMovement.id))
            .join(AttendanceRecord, AttendanceRecord.id == AttendanceMovement.record_id)
            .filter(AttendanceRecord.session_id == session.id, AttendanceMovement.direction == MOVEMENT_DIRECTION_OUT)
            .scalar()
            or 0
        )
        if so_luot_ra:
            raise ConflictException(message=f"Đã có {so_luot_ra} lượt ra — không tắt check-out được nữa.")
        now = utcnow()
        tram_ra = (
            db.query(func.count(CheckinStation.id))
            .filter(
                CheckinStation.session_id == session.id,
                CheckinStation.direction == MOVEMENT_DIRECTION_OUT,
                CheckinStation.revoked_at.is_(None),
                (CheckinStation.paired_at.isnot(None)) | (CheckinStation.pair_expires_at >= now),
            )
            .scalar()
            or 0
        )
        if tram_ra:
            raise ConflictException(message="Còn trạm cửa RA chưa gỡ — gỡ trạm đó trước khi tắt check-out.")

    session.checkout_enabled = data.enabled
    log_action(
        db=db,
        actor=user,
        action=ACTION_SESSION_CHECKOUT,
        target_type=TARGET_TYPE_SESSION,
        target_id=session.id,
        target_label=f"{session.event.code} · {session.event.name}",
        reason="Bật check-out (theo dõi ra / vào)" if data.enabled else "Tắt check-out (chỉ check-in)",
    )
    db.commit()
    db.refresh(session)
    return to_session_response(session, db)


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
    event = lay_su_kien_trong_pham_vi(
        db, event_id, organizer, for_update=True, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS,)
    )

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
        status = SESSION_STATUS_CLOSED
        opened_at = now
        closed_at = now
    else:
        status = SESSION_STATUS_OPEN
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
            status=ATTENDANCE_STATUS_ABSENT,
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
    lay_su_kien_trong_pham_vi(
        db, session.event_id, user, for_update=False, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS)
    )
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
    lay_su_kien_trong_pham_vi(
        db, session.event_id, user, for_update=False, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS)
    )

    records = (
        db.query(AttendanceRecord, User)
        .join(User, AttendanceRecord.participant_id == User.id)
        .options(selectinload(AttendanceRecord.movements))
        .filter(AttendanceRecord.session_id == session.id)
        .order_by(User.full_name.asc())
        .all()
    )

    now = utcnow()
    return [
        to_attendance_response(
            att, u, tom_tat_ra_vao(att, list(att.movements), session.event, session.status, now, session.checkout_enabled)
        )
        for att, u in records
    ]


def get_session_verifications(
    db: Session, user: User, session_id: str
) -> List[SessionVerificationResponse]:
    """Danh sách "Chờ xác minh" của phiên (GET /sessions/{id}/verifications, khung bên phải MH-23).

    Trả các lượt PENDING của phiên mà hồ sơ vẫn đang PENDING_VERIFICATION, mới nhất trước. Người đã có bản ghi
    check-in (vd. check-in thủ công trong lúc chờ — B10, 01/11/2026) không còn nằm trong khung: không treo tên.
    Mỗi phần tử có đúng 6 trường { id, sessionId, fullName, organization, createdAt, status }.
    Không email, MSSV hay lý do chờ xác minh: màn này quay về phía đám đông.
    """
    session = db.query(CheckinSession).filter(CheckinSession.id == session_id).first()
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")
    tu_dong_dong_phien(db, session)
    lay_su_kien_trong_pham_vi(
        db, session.event_id, user, for_update=False, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS)
    )

    rows = (
        db.query(IdentityVerification, User)
        .join(User, IdentityVerification.participant_id == User.id)
        .join(FaceProfile, User.id == FaceProfile.user_id)
        .join(
            AttendanceRecord,
            (AttendanceRecord.session_id == IdentityVerification.session_id)
            & (AttendanceRecord.participant_id == IdentityVerification.participant_id),
        )
        .filter(
            IdentityVerification.session_id == session_id,
            IdentityVerification.status == IDENTITY_VERIFICATION_STATUS_PENDING,
            FaceProfile.status == FACE_PROFILE_PENDING_VERIFICATION,
            AttendanceRecord.source.is_(None),
        )
        .order_by(IdentityVerification.created_at.desc(), IdentityVerification.id.desc())
        .all()
    )
    return [
        SessionVerificationResponse(
            id=iv.id,
            session_id=iv.session_id,
            full_name=u.full_name,
            organization=u.organization or "",
            created_at=iv.created_at,
            status=iv.status,
        )
        for iv, u in rows
    ]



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
    lay_su_kien_trong_pham_vi(
        db, session.event_id, organizer, for_update=True, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS,)
    )

    if session.status == SESSION_STATUS_CONFIRMED:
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

    if att_rec.status == ATTENDANCE_STATUS_PRESENT:
        raise ConflictException(message="Người này đã được ghi nhận có mặt.")

    att_rec.status = ATTENDANCE_STATUS_PRESENT
    att_rec.source = ATTENDANCE_SOURCE_MANUAL
    att_rec.manual_reason = data.manual_reason
    ghi_chu = (data.reason_note or "").strip() or None  # N12: lý do tùy chọn, nguyên nhân vẫn bắt buộc
    att_rec.reason_note = ghi_chu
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
        target_label=nhan_tai_su_kien(session.event.code, p_name, p_org),
        reason=ly_do_nhat_ky_thu_cong(data.manual_reason, ghi_chu),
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
    lay_su_kien_trong_pham_vi(
        db, session.event_id, organizer, for_update=True, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS,)
    )

    if session.status != SESSION_STATUS_OPEN:
        raise ConflictException(message="Phiên này không ở trạng thái đang mở.")

    now = utcnow()
    session.status = SESSION_STATUS_CLOSED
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

    if session.status != SESSION_STATUS_CLOSED:
        raise ConflictException(message="Chỉ xác nhận được phiên đã đóng và chưa xác nhận.")

    now = utcnow()
    session.status = SESSION_STATUS_CONFIRMED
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
            CheckinSession.status == SESSION_STATUS_OPEN,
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
            CheckinSession.status.in_([SESSION_STATUS_CLOSED, SESSION_STATUS_CONFIRMED]),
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


def patch_attendance(
    db: Session,
    organizer: User,
    record_id: str,
    data: PatchAttendanceRequest,
) -> AttendanceRecordResponse:
    """Sửa kết quả điểm danh sau khi phiên đã CONFIRMED (Chức năng 9 - BR-18, BR-19)."""
    # 1. Kiểm tra bản ghi tồn tại
    record = (
        db.query(AttendanceRecord)
        .options(joinedload(AttendanceRecord.participant))
        .filter(AttendanceRecord.id == record_id)
        # Khóa riêng dòng bản ghi tới khi commit: hai lần bấm "Lưu" cùng lúc không ghi đôi lịch sử.
        # `of=` vì joinedload dùng LEFT JOIN, PostgreSQL không khóa được phía có thể null của nó.
        .with_for_update(of=AttendanceRecord)
        .first()
    )
    if not record:
        raise NotFoundException(message="Không tìm thấy kết quả check-in.")

    # 2. Kiểm tra phiên và sự kiện trong phạm vi quản lý
    session = db.query(CheckinSession).filter(CheckinSession.id == record.session_id).first()
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")

    tu_dong_dong_phien(db, session)
    lay_su_kien_trong_pham_vi(db, session.event_id, organizer, for_update=True)

    # 3. Phiên phải ở trạng thái CONFIRMED
    if session.status != SESSION_STATUS_CONFIRMED:
        raise ConflictException(
            message="Chỉ sửa kết quả sau khi đã xác nhận danh sách. Trước đó dùng check-in thủ công."
        )

    # 4. BR-18: Không tự sửa kết quả của chính mình ở sự kiện mình quản lý
    if record.participant_id == organizer.id:
        raise ForbiddenException(message="Không tự sửa kết quả của chính mình ở sự kiện mình quản lý.")

    # 5. BR-19: Kiểm tra lý do (bắt buộc, tối thiểu 5 ký tự -> 422; tối đa 300 ký tự -> 400)
    reason_val = data.reason
    if reason_val is None or not isinstance(reason_val, str) or len(reason_val.strip()) < 5:
        raise BusinessRuleException(
            message="BR-19: mọi lần sửa kết quả đều bắt buộc có lý do, tối thiểu 5 ký tự."
        )
    reason_clean = reason_val.strip()
    if len(reason_clean) > 300:
        raise ValidationException(details={"reason": "Lý do tối đa 300 ký tự"})

    # 6. Kiểm tra status hợp lệ nếu có gửi
    if data.status is not None and data.status not in (ATTENDANCE_STATUS_PRESENT, ATTENDANCE_STATUS_ABSENT):
        raise ValidationException(details={"status": "Chỉ Có mặt hoặc Vắng"})

    # 7. Tính 3 cờ nghiệp vụ
    doi_trang_thai = (data.status is not None) and (data.status != record.status)
    thanh_thu_cong = doi_trang_thai and (data.status == ATTENDANCE_STATUS_PRESENT) and (record.source is None)
    sua_khuon_mat = doi_trang_thai and (data.status == ATTENDANCE_STATUS_ABSENT) and (record.source == ATTENDANCE_SOURCE_FACE)

    # 8. Kiểm tra 2 trường đi kèm (chỉ hợp lệ đúng trường hợp)
    if thanh_thu_cong:
        if not data.manual_reason or data.manual_reason not in VALID_MANUAL_REASONS:
            raise ValidationException(details={"manualReason": "Chọn một trong 6 nguyên nhân"})
    else:
        if data.manual_reason is not None:  # chuỗi rỗng cũng tính là có gửi
            raise ValidationException(details={"manualReason": "Không áp dụng cho lần sửa này"})

    if sua_khuon_mat:
        if not data.face_correction_kind or data.face_correction_kind not in VALID_FACE_CORRECTIONS:
            raise ValidationException(details={"faceCorrectionKind": "Chọn một trong 3 lựa chọn"})
    else:
        if data.face_correction_kind is not None:  # chuỗi rỗng cũng tính là có gửi
            raise ValidationException(details={"faceCorrectionKind": "Không áp dụng cho lần sửa này"})

    # 9. Kiểm tra có thay đổi trường nào không
    if not doi_trang_thai:
        raise ValidationException(message="Chưa thay đổi trường nào.")

    # 10. Ghi dữ liệu trong một transaction
    now = utcnow()
    old_status = record.status
    new_status = data.status

    # Dòng lịch sử 1: status
    chg_status = AttendanceChange(
        record_id=record.id,
        field="status",
        old_value=old_status,
        new_value=new_status,
        reason=reason_clean,
        face_correction_kind=data.face_correction_kind if sua_khuon_mat else None,
        changed_by_id=organizer.id,
        changed_by_name=organizer.full_name,
        changed_at=now,
    )
    db.add(chg_status)

    if thanh_thu_cong:
        # Dòng lịch sử 2: source
        chg_source = AttendanceChange(
            record_id=record.id,
            field="source",
            old_value=None,
            new_value=ATTENDANCE_SOURCE_MANUAL,
            reason=reason_clean,
            face_correction_kind=None,
            changed_by_id=organizer.id,
            changed_by_name=organizer.full_name,
            changed_at=now,
        )
        db.add(chg_source)

        # Dòng lịch sử 3: manualReason
        chg_manual_reason = AttendanceChange(
            record_id=record.id,
            field="manualReason",
            old_value=None,
            new_value=data.manual_reason,
            reason=reason_clean,
            face_correction_kind=None,
            changed_by_id=organizer.id,
            changed_by_name=organizer.full_name,
            changed_at=now,
        )
        db.add(chg_manual_reason)

        # Cập nhật bản ghi thành thủ công
        record.source = ATTENDANCE_SOURCE_MANUAL
        record.manual_reason = data.manual_reason
        record.reason_note = reason_clean
        record.similarity_score = None
        record.liveness_passed = None
        record.recorded_at = now

    record.status = new_status
    record.has_corrections = True

    # Ghi nhật ký thao tác ATTENDANCE_UPDATE
    participant = record.participant
    p_name = participant.full_name if participant else ""
    p_org = participant.organization if participant else ""
    log_action(
        db=db,
        actor=organizer,
        action=ACTION_ATTENDANCE_UPDATE,
        target_type=TARGET_TYPE_ATTENDANCE,
        target_id=record.id,
        target_label=nhan_tai_su_kien(session.event.code, p_name, p_org),
        reason=reason_clean,
    )

    db.commit()
    db.refresh(record)

    return to_attendance_response(record)


def get_attendance_changes(
    db: Session,
    user: User,
    record_id: str,
) -> List[AttendanceChangeResponse]:
    """Lấy danh sách lịch sử sửa đổi của bản ghi điểm danh (Chức năng 9)."""
    record = db.query(AttendanceRecord).filter(AttendanceRecord.id == record_id).first()
    if not record:
        raise NotFoundException(message="Không tìm thấy kết quả check-in.")

    session = db.query(CheckinSession).filter(CheckinSession.id == record.session_id).first()
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")

    lay_su_kien_trong_pham_vi(
        db, session.event_id, user, for_update=False, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS)
    )

    changes = (
        db.query(AttendanceChange)
        .filter(AttendanceChange.record_id == record_id)
        .order_by(AttendanceChange.changed_at.asc(), AttendanceChange.id.asc())
        .all()
    )
    return [
        AttendanceChangeResponse(
            id=c.id,
            record_id=c.record_id,
            field=c.field,
            old_value=c.old_value,
            new_value=c.new_value,
            reason=c.reason,
            face_correction_kind=c.face_correction_kind,
            changed_by_name=c.changed_by_name,
            changed_at=c.changed_at,
        )
        for c in changes
    ]


