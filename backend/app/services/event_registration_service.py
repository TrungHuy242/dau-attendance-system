"""Service đăng ký sự kiện và hủy đăng ký (Chức năng 6).

Không nhầm với đăng ký TÀI KHOẢN: từ 27/10/2026 tài khoản người của trường do nhà trường cấp
(docs/06), không tự tạo.
"""

from typing import Optional, List

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.errors import BusinessRuleException, ConflictException, ForbiddenException, NotFoundException
from app.core.time import utcnow
from app.models.audit_log import ACTION_CONTACT_CONSENT_WITHDRAW, TARGET_TYPE_EVENT
from app.models.event import AUDIENCE_INTERNAL, EVENT_STATUS_ONGOING, EVENT_STATUS_PUBLISHED, Event
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS, EventMember
from app.models.face_profile import FACE_PROFILE_NOT_ENROLLED, FaceProfile
from app.models.identity_verification import IDENTITY_VERIFICATION_STATUS_PENDING, IdentityVerification
from app.models.registration import Registration
from app.models.session import (
    ATTENDANCE_STATUS_ABSENT,
    AttendanceRecord,
    CheckinSession,
    SESSION_STATUS_CONFIRMED,
)
from app.models.user import ROLE_ADMIN, User
from app.schemas.registration import MyRegistration, RegistrationRow
from app.services.audit_service import log_action
from app.services.event_service import (
    dem_dang_ky_theo_danh_sach,
    get_event_status,
    lay_su_kien_trong_pham_vi,
    to_event_response,
)
from app.schemas.registration_form import FormAnswers, StoredFormAnswers
from app.services.bieu_mau_dang_ky import kiem_cau_tra_loi

DA_CHECK_IN_KHONG_HUY = "Bạn đã check-in sự kiện này, không hủy đăng ký được."
PHIEN_DA_XAC_NHAN_KHONG_HUY = "Phiên check-in đã xác nhận, không hủy đăng ký được."


def trang_thai_ho_so_khuon_mat(db: Session, user_id: str) -> str:
    """Lấy trạng thái hồ sơ khuôn mặt của người dùng (Chức năng 10)."""
    p = db.query(FaceProfile.status).filter(FaceProfile.user_id == user_id).first()
    return p[0] if p else FACE_PROFILE_NOT_ENROLLED


def register_event(
    db: Session,
    participant: User,
    event_id: str,
    contact_consent: bool = False,
    form_answers: Optional[FormAnswers] = None,
) -> MyRegistration:
    """Người tham gia đăng ký sự kiện (POST /events/{id}/registrations).
    
    Quy tắc kiểm tra theo đúng thứ tự (Mục 3):
    1. Sự kiện không tồn tại hoặc là bản nháp -> 404
    2. Khóa dòng sự kiện (FOR UPDATE) trước khi đếm chỗ
    3. Trạng thái không phải PUBLISHED hay ONGOING (tức là ENDED) -> 422
    4. Giờ hiện tại > registration_deadline -> 422
    5. Sự kiện INTERNAL (BR-06): tài khoản khách hoặc chưa xác nhận -> 422. Xét theo tài khoản, không theo đuôi email:
       giảng viên dùng email ngoài vẫn là người của trường.
    6. Đã đăng ký rồi -> 409
    7. capacity không null và số đăng ký >= capacity -> 409
    8. Lưu bản ghi (bắt IntegrityError nếu chạy song song -> 409)
    """
    # 1 & 2. Khóa dòng sự kiện trước khi đếm chỗ
    event = (
        db.query(Event)
        .filter(Event.id == event_id)
        .with_for_update()
        .first()
    )
    if not event or event.published_at is None:
        raise NotFoundException(message="Không tìm thấy sự kiện.")

    now = utcnow()

    # 3. Trạng thái không phải PUBLISHED hay ONGOING (tức ENDED) -> 422
    current_status = get_event_status(event, now)
    if current_status not in (EVENT_STATUS_PUBLISHED, EVENT_STATUS_ONGOING):
        raise BusinessRuleException(message="Sự kiện không còn nhận đăng ký.")

    # 4. Giờ hiện tại > registration_deadline -> 422
    if now > event.registration_deadline:
        raise BusinessRuleException(message="Đã quá hạn đăng ký.")

    # 5. Sự kiện INTERNAL (BR-06)
    if event.audience == AUDIENCE_INTERNAL:
        if participant.is_guest:
            raise BusinessRuleException(message="Sự kiện nội bộ trường: chỉ tài khoản trường cấp đăng ký được.")
        if not participant.email_verified:
            raise BusinessRuleException(
                message="Sự kiện nội bộ trường: xác nhận email trước khi đăng ký."
            )

    # 6. Đã đăng ký rồi -> 409
    da_dang_ky = (
        db.query(Registration)
        .filter(
            Registration.event_id == event.id,
            Registration.participant_id == participant.id,
        )
        .first()
    )
    if da_dang_ky:
        raise ConflictException(message="Bạn đã đăng ký sự kiện này.")

    # 7. capacity không null và số đăng ký >= capacity -> 409
    current_count = (
        db.query(func.count(Registration.id))
        .filter(Registration.event_id == event.id)
        .scalar()
        or 0
    )
    if event.capacity is not None and current_count >= event.capacity:
        raise ConflictException(message="Sự kiện đã đủ chỗ.")

    # BR-83: kiểm câu trả lời biểu mẫu theo cấu hình của sự kiện (một chỗ cho cả khách lẫn tài khoản đã đăng nhập).
    cau_tra_loi = kiem_cau_tra_loi(event.registration_form, form_answers)

    # 8. Lưu bản ghi
    new_reg = Registration(
        event_id=event.id,
        participant_id=participant.id,
        registered_at=now,
        contact_consent=contact_consent,
        contact_consented_at=now if contact_consent else None,
        form_answers=cau_tra_loi,
    )
    db.add(new_reg)

    # Chức năng 7: Nếu sự kiện đã có phiên và phiên chưa CONFIRMED -> tạo kèm bản ghi ABSENT
    session = db.query(CheckinSession).filter(CheckinSession.event_id == event.id).first()
    if session and session.status != SESSION_STATUS_CONFIRMED:
        att_rec = AttendanceRecord(
            session_id=session.id,
            participant_id=participant.id,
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
        db.add(att_rec)

    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise ConflictException(message="Bạn đã đăng ký sự kiện này.")

    db.commit()
    db.refresh(new_reg)

    # Phản hồi MyRegistration với registeredCount đã bao gồm lượt mới
    new_count = current_count + 1
    event_resp = to_event_response(event, db, now=now, so_dang_ky={event.id: new_count})
    return MyRegistration(
        registration_id=new_reg.id,
        registered_at=new_reg.registered_at,
        event=event_resp,
    )


def cancel_registration(db: Session, participant: User, event_id: str) -> None:
    """Người tham gia hủy đăng ký sự kiện của mình (DELETE /events/{id}/registrations/me, BR-34).
    
    Quy tắc (Mục 4):
    1. Sự kiện không tồn tại -> 404
    2. Chưa đăng ký -> 404
    3. Giờ hiện tại > registration_deadline -> 422
    4. Hợp lệ: xóa dòng đăng ký, chỗ trống được trả lại ngay.
    5. Chức năng 7: Nếu sự kiện có phiên và bản ghi còn source null -> xóa bản ghi điểm danh đó.
    6. Đã check-in (bản ghi có nguồn) hoặc đang chờ xác minh tại sự kiện -> 409. Hủy lúc đó sẽ để lại bản ghi
       "Có mặt" không còn đăng ký, chỗ được trả lại dù người đó vẫn tính là có mặt.
    """
    event = db.query(Event).filter(Event.id == event_id).first()
    if not event:
        raise NotFoundException(message="Không tìm thấy sự kiện.")

    reg = (
        db.query(Registration)
        .filter(
            Registration.event_id == event_id,
            Registration.participant_id == participant.id,
        )
        .first()
    )
    if not reg:
        raise NotFoundException(message="Bạn chưa đăng ký sự kiện này.")

    now = utcnow()
    if now > event.registration_deadline:
        raise BusinessRuleException(message="Đã quá hạn đăng ký, không hủy được nữa.")

    # Chức năng 7: khi hủy đăng ký mà bản ghi còn source null -> xóa bản ghi đó
    session = db.query(CheckinSession).filter(CheckinSession.event_id == event_id).first()
    if session:
        att_rec = (
            db.query(AttendanceRecord)
            .filter(
                AttendanceRecord.session_id == session.id,
                AttendanceRecord.participant_id == participant.id,
            )
            .first()
        )
        if att_rec and att_rec.source is not None:
            raise ConflictException(message=DA_CHECK_IN_KHONG_HUY)
        dang_cho = (
            db.query(IdentityVerification.id)
            .filter(
                IdentityVerification.session_id == session.id,
                IdentityVerification.participant_id == participant.id,
                IdentityVerification.status == IDENTITY_VERIFICATION_STATUS_PENDING,
            )
            .first()
        )
        if dang_cho is not None:
            raise ConflictException(message=DA_CHECK_IN_KHONG_HUY)
        if att_rec:
            # B11: kết quả đã xác nhận chỉ đổi qua sửa kết quả có lý do (BR-19). Hạn đăng ký có thể còn sau khi
            # xác nhận, xóa bản ghi vắng ở đây sẽ làm số liệu đã chốt đổi mà không có nhật ký. Người đăng ký
            # SAU khi xác nhận không có bản ghi nên vẫn hủy được.
            if session.status == SESSION_STATUS_CONFIRMED:
                raise ConflictException(message=PHIEN_DA_XAC_NHAN_KHONG_HUY)
            db.delete(att_rec)

    db.delete(reg)
    db.commit()


def get_my_registrations(db: Session, participant: User) -> List[MyRegistration]:
    """Lấy danh sách các sự kiện mà người dùng hiện tại đã đăng ký (GET /me/registrations).
    
    Sắp theo event.startsAt tăng dần (Mục 2). Tránh truy vấn N+1 bằng GROUP BY.
    """
    regs = (
        db.query(Registration)
        .join(Event, Registration.event_id == Event.id)
        .options(joinedload(Registration.event).joinedload(Event.organizer))
        .filter(Registration.participant_id == participant.id)
        .order_by(Event.starts_at.asc(), Event.id.asc())
        .all()
    )
    event_ids = [r.event_id for r in regs]
    so_dang_ky = dem_dang_ky_theo_danh_sach(db, event_ids)
    now = utcnow()

    return [
        MyRegistration(
            registration_id=r.id,
            registered_at=r.registered_at,
            event=to_event_response(r.event, db, now=now, so_dang_ky=so_dang_ky),
        )
        for r in regs
    ]


def get_event_registrations(db: Session, event_id: str, user: User) -> List[RegistrationRow]:
    """Người quản lý hoặc Admin xem danh sách đăng ký của một sự kiện (GET /events/{id}/registrations).
    
    Dùng lại lay_su_kien_trong_pham_vi (Mục 2 & docs/08 mục 6). Sắp theo registeredAt tăng dần.
    """
    event = lay_su_kien_trong_pham_vi(
        db, event_id, user, for_update=False,
        nhom_duoc_phep=(EVENT_TEAM_OPERATIONS, EVENT_TEAM_GUESTS),
    )

    # Ẩn email đối với thành viên nhóm OPERATIONS (docs/08 mục 4 và 6)
    is_operations = False
    if event.organizer_id != user.id:
        member = (
            db.query(EventMember)
            .filter(EventMember.event_id == event_id, EventMember.user_id == user.id)
            .first()
        )
        if member and member.team == EVENT_TEAM_OPERATIONS:
            is_operations = True

    regs = (
        db.query(Registration)
        .join(User, Registration.participant_id == User.id)
        .options(joinedload(Registration.participant))
        .filter(Registration.event_id == event_id)
        .order_by(Registration.registered_at.asc(), Registration.id.asc())
        .all()
    )

    p_ids = [r.participant_id for r in regs]
    status_map = {}
    if p_ids:
        rows = db.query(FaceProfile.user_id, FaceProfile.status).filter(FaceProfile.user_id.in_(p_ids)).all()
        status_map = {uid: st for uid, st in rows}

    return [
        RegistrationRow(
            id=r.id,
            event_id=r.event_id,
            participant_id=r.participant_id,
            full_name=r.participant.full_name,
            email=None if is_operations else r.participant.email,
            organization=r.participant.organization,
            student_code=r.participant.student_code,
            registered_at=r.registered_at,
            face_profile_status=status_map.get(r.participant_id, FACE_PROFILE_NOT_ENROLLED),
            contact_consent=r.contact_consent,
            # BR-84: câu trả lời chỉ cho người vốn thấy email (Trưởng ban, Nhóm Mời khách); Nhóm Check-in không thấy.
            form_answers=None if is_operations or not r.form_answers else StoredFormAnswers.model_validate(r.form_answers),
        )
        for r in regs
    ]


def withdraw_contact_consent(
    db: Session,
    event_id: str,
    registration_id: str,
    user: User,
    reason: str,
) -> None:
    """Trưởng ban hoặc Nhóm Mời khách gỡ đồng ý nhận email của người tham gia (DELETE .../contact-consent).
    
    Quy tắc:
    - Admin và OPERATIONS -> 403.
    - registrationId không thuộc sự kiện -> 404.
    - Đăng ký chưa đồng ý nhận email -> 409.
    - Ghi nhật ký CONTACT_CONSENT_WITHDRAW trong cùng giao dịch.
    """
    if ROLE_ADMIN in user.roles:
        raise ForbiddenException(message="Quản trị viên không có quyền gỡ đồng ý nhận email.")

    event = lay_su_kien_trong_pham_vi(
        db, event_id, user, for_update=False,
        nhom_duoc_phep=(EVENT_TEAM_GUESTS,),
    )

    reg = (
        db.query(Registration)
        .options(joinedload(Registration.participant))
        .filter(Registration.id == registration_id, Registration.event_id == event.id)
        .first()
    )
    if not reg:
        raise NotFoundException(message="Không tìm thấy bản ghi đăng ký.")

    if not reg.contact_consent:
        raise ConflictException(message="Người này chưa đồng ý nhận email.")

    reg.contact_consent = False
    reg.contact_consented_at = None

    ten_nguoi = reg.participant.full_name if reg.participant else "Người tham gia"
    log_action(
        db=db,
        actor=user,
        action=ACTION_CONTACT_CONSENT_WITHDRAW,
        target_type=TARGET_TYPE_EVENT,
        target_id=event.id,
        target_label=f"{event.code} · {event.name}",
        reason=f"{ten_nguoi}: {reason.strip()}",
    )
    db.commit()


def tao_file_csv_dang_ky(db: Session, event: Event) -> str:
    """CSV danh sách đăng ký kèm câu trả lời biểu mẫu (docs/09 BR-85): mỗi câu hỏi một cột, chọn nhiều nối '; '.

    Cột cố định: Họ tên, Email, Đơn vị, Số điện thoại, MSSV (tài khoản), Đăng ký lúc, Đồng ý nhận email.
    Sau đó: các ô chuẩn đang bật + mọi câu hỏi (kể cả câu đã ẩn, để câu trả lời cũ không mất). Chống CSV injection.
    """
    import csv
    import io

    from app.services.bieu_mau_dang_ky import cot_xuat, gia_tri_xuat
    from app.services.report_service import dinh_dang_gio_vn, sanitize_csv_cell

    them = cot_xuat(event.registration_form)
    output = io.StringIO()
    writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL, lineterminator="\r\n")
    writer.writerow(
        ["Họ tên", "Email", "Đơn vị", "Số điện thoại", "MSSV", "Đăng ký lúc", "Đồng ý nhận email"] + [t for _, t in them]
    )
    regs = (
        db.query(Registration)
        .options(joinedload(Registration.participant))
        .filter(Registration.event_id == event.id)
        .order_by(Registration.registered_at.asc(), Registration.id.asc())
        .all()
    )
    for r in regs:
        u = r.participant
        writer.writerow(
            [
                sanitize_csv_cell(u.full_name),
                sanitize_csv_cell(u.email),
                sanitize_csv_cell(u.organization),
                sanitize_csv_cell(u.phone or ""),
                f'="{u.student_code}"' if u.student_code else "",
                dinh_dang_gio_vn(r.registered_at),
                "Có" if r.contact_consent else "Không",
            ]
            + [sanitize_csv_cell(gia_tri_xuat(r.form_answers, k)) for k, _ in them]
        )
    return "﻿" + output.getvalue()
