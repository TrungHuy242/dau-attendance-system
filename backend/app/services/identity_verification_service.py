"""Service xử lý Xác minh giấy tờ tại sự kiện (Chức năng 13, BR-36, BR-18).

POST /api/sessions/{id}/verifications/{vid}/match
POST /api/sessions/{id}/verifications/{vid}/mismatch
"""

import logging
from sqlalchemy.orm import Session

from app.core.errors import (
    ConflictException,
    ForbiddenException,
    NotFoundException,
    SessionClosedException,
    ValidationException,
)
from app.core.time import utcnow
from app.models.audit_log import (
    ACTION_FACE_DUPLICATE_FLAG,
    ACTION_FACE_VERIFY_MATCH,
    ACTION_FACE_VERIFY_MISMATCH,
    TARGET_TYPE_FACE_PROFILE,
)
from app.models.event_member import EVENT_TEAM_OPERATIONS
from app.models.face_profile import (
    FACE_PROFILE_ACTIVE,
    FACE_PROFILE_NOT_ENROLLED,
    FACE_PROFILE_PENDING_VERIFICATION,
    FaceProfile,
    FaceVerification,
    VERIFICATION_REASON_DUPLICATE,
)
from app.models.identity_verification import (
    IDENTITY_VERIFICATION_STATUS_MATCHED,
    IDENTITY_VERIFICATION_STATUS_MISMATCHED,
    IDENTITY_VERIFICATION_STATUS_PENDING,
    IdentityVerification,
)
from app.models.session import (
    SESSION_STATUS_OPEN,
    AttendanceRecord,
    CheckinSession,
)
from app.models.user import User
from app.schemas.recognition import (
    SessionVerificationResponse,
    VerificationMatchResponse,
    VerificationMismatchRequest,
    VerificationMismatchResponse,
)
from app.services.attendance_writer import ghi_nhan_khuon_mat
from app.services.audit_service import log_action, nhan_tai_su_kien
from app.services.event_service import lay_su_kien_trong_pham_vi
from app.services.session_service import to_attendance_response, tu_dong_dong_phien

logger = logging.getLogger(__name__)


def _kiem_tra_chung_xac_minh(
    db: Session,
    organizer: User,
    session_id: str,
    verification_id: str,
) -> tuple[CheckinSession, IdentityVerification, FaceProfile]:
    """Kiểm tra đúng 6 bước chung theo thứ tự nghiệp vụ (Mục 2)."""
    # 1. Phạm vi quản lý sự kiện
    session = db.query(CheckinSession).filter(CheckinSession.id == session_id).first()
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")
    lay_su_kien_trong_pham_vi(
        db, session.event_id, organizer, for_update=True, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS,)
    )

    # 2. Lấy lượt có khóa FOR UPDATE lọc theo cả id và session_id
    verification = (
        db.query(IdentityVerification)
        .filter(
            IdentityVerification.id == verification_id,
            IdentityVerification.session_id == session_id,
        )
        .with_for_update()
        .first()
    )
    if not verification:
        raise NotFoundException(message="Không tìm thấy lượt chờ xác minh.")

    # 3. Trạng thái phiên check-in
    tu_dong_dong_phien(db, session)
    if session.status != SESSION_STATUS_OPEN:
        raise SessionClosedException(
            message="Phiên check-in đã đóng. Check-in thủ công ở màn hình kết quả."
        )

    # 4. Lượt còn PENDING
    if verification.status != IDENTITY_VERIFICATION_STATUS_PENDING:
        raise ConflictException(message="Lượt này đã được xác minh.")

    # 5. BR-18: Không tự xác minh cho chính mình ở sự kiện mình quản lý
    if verification.participant_id == organizer.id:
        raise ForbiddenException(
            message="Bạn không tự xác minh cho chính mình ở sự kiện mình quản lý."
        )

    # 6. Lấy hồ sơ khuôn mặt có khóa FOR UPDATE, phải còn PENDING_VERIFICATION
    face_profile = (
        db.query(FaceProfile)
        .filter(FaceProfile.user_id == verification.participant_id)
        .with_for_update()
        .first()
    )
    if not face_profile or face_profile.status != FACE_PROFILE_PENDING_VERIFICATION:
        raise ConflictException(
            message="Hồ sơ khuôn mặt không còn ở trạng thái chờ xác minh."
        )

    return session, verification, face_profile


def _dong_luot_treo_cua_nguoi(db: Session, luot: IdentityVerification, organizer: User, luc) -> None:
    """Một người có thể đang chờ ở NHIỀU phiên (đăng ký nhiều sự kiện). Quyết định ở phiên này áp cho hồ sơ,
    nên các lượt PENDING khác của cùng người được đóng theo đúng quyết định — không để lượt treo."""
    khac = (
        db.query(IdentityVerification)
        .filter(
            IdentityVerification.participant_id == luot.participant_id,
            IdentityVerification.id != luot.id,
            IdentityVerification.status == IDENTITY_VERIFICATION_STATUS_PENDING,
        )
        .all()
    )
    for l in khac:
        l.status = luot.status
        l.decided_at = luc
        l.decided_by_id = organizer.id
        l.reason = "Đã xác minh ở phiên khác"


def _luot_ra(luot: IdentityVerification, nguoi: User) -> SessionVerificationResponse:
    """Đúng 6 trường như danh sách chờ (màn check-in quay về đám đông: không email, không MSSV)."""
    return SessionVerificationResponse(
        id=luot.id,
        session_id=luot.session_id,
        full_name=nguoi.full_name,
        organization=nguoi.organization or "",
        created_at=luot.created_at,
        status=luot.status,
    )


def _danh_dau_ho_so_trung(db: Session, organizer: User, dong_cho: FaceVerification, nguoi_dung_id: str, luc) -> None:
    """Người vừa được xác nhận đúng người trùng khuôn mặt với tài khoản khác -> hồ sơ tài khoản kia về "Chờ xác minh".

    Một khuôn mặt không được ACTIVE ở hai tài khoản: tài khoản kia có thể do người khác đăng ký hộ (điểm danh hộ),
    hoặc là anh chị em sinh đôi — lần check-in sau người quản lý của sự kiện đối chiếu (BR-36).
    """
    ben_kia = db.query(FaceProfile).filter(FaceProfile.user_id == dong_cho.matched_user_id).first()
    if ben_kia is None or ben_kia.status != FACE_PROFILE_ACTIVE:
        return
    ben_kia.status = FACE_PROFILE_PENDING_VERIFICATION
    ben_kia.updated_at = luc
    dong_ben_kia = db.query(FaceVerification).filter(FaceVerification.user_id == ben_kia.user_id).first()
    if dong_ben_kia is None:
        dong_ben_kia = FaceVerification(user_id=ben_kia.user_id)
        db.add(dong_ben_kia)
    dong_ben_kia.reason = VERIFICATION_REASON_DUPLICATE
    dong_ben_kia.method = ben_kia.method or dong_cho.method
    dong_ben_kia.submitted_at = luc
    dong_ben_kia.matched_user_id = nguoi_dung_id
    dong_ben_kia.similarity = dong_cho.similarity
    nguoi = db.query(User).filter(User.id == ben_kia.user_id).first()
    log_action(
        db=db,
        actor=organizer,
        action=ACTION_FACE_DUPLICATE_FLAG,
        target_type=TARGET_TYPE_FACE_PROFILE,
        target_id=ben_kia.user_id,
        target_label=f"{nguoi.full_name} · {nguoi.email}" if nguoi else ben_kia.user_id,
        reason="Trùng khuôn mặt với hồ sơ vừa được xác nhận đúng người tại sự kiện",
    )


def match_identity_verification(
    db: Session,
    organizer: User,
    session_id: str,
    verification_id: str,
) -> VerificationMatchResponse:
    """Xác minh giấy tờ: Khớp (POST /sessions/{id}/verifications/{vid}/match)."""
    session, verification, face_profile = _kiem_tra_chung_xac_minh(
        db=db,
        organizer=organizer,
        session_id=session_id,
        verification_id=verification_id,
    )

    # Khóa bản ghi điểm danh của người đó
    record = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.session_id == session.id,
            AttendanceRecord.participant_id == verification.participant_id,
        )
        .with_for_update()
        .first()
    )
    if not record:
        raise NotFoundException(message="Không tìm thấy bản ghi điểm danh của người tham gia.")

    # Bản ghi đã có nguồn (đã check-in thủ công trong lúc chờ) -> 409
    if record.source is not None:
        raise ConflictException(message="Người này đã có bản ghi check-in.")

    now = utcnow()

    # Hồ sơ -> ACTIVE. Ca TRÙNG: đọc lý do TRƯỚC khi xóa dòng face_verifications, để không mất dấu tài khoản bị trùng.
    face_profile.status = FACE_PROFILE_ACTIVE
    face_profile.updated_at = now
    dong_cho = db.query(FaceVerification).filter(FaceVerification.user_id == verification.participant_id).first()
    if dong_cho is not None and dong_cho.reason == VERIFICATION_REASON_DUPLICATE and dong_cho.matched_user_id:
        _danh_dau_ho_so_trung(db, organizer, dong_cho, verification.participant_id, now)
    db.query(FaceVerification).filter(FaceVerification.user_id == verification.participant_id).delete()

    # Ghi bản ghi FACE
    ghi_nhan_khuon_mat(
        record,
        similarity=verification.similarity,
        recorded_at=now,
        identity_verified=True,
    )

    # Cập nhật lượt hiện tại -> MATCHED
    verification.status = IDENTITY_VERIFICATION_STATUS_MATCHED
    verification.decided_at = now
    verification.decided_by_id = organizer.id

    _dong_luot_treo_cua_nguoi(db, verification, organizer, now)

    # Nhật ký FACE_VERIFY_MATCH
    user = db.query(User).filter(User.id == verification.participant_id).first()
    user_label = nhan_tai_su_kien(session.event.code, *((user.full_name, user.email) if user else (verification.participant_id,)))
    log_action(
        db=db,
        actor=organizer,
        action=ACTION_FACE_VERIFY_MATCH,
        target_type=TARGET_TYPE_FACE_PROFILE,
        target_id=verification.participant_id,
        target_label=user_label,
        reason=None,
    )

    db.commit()
    db.refresh(verification)
    db.refresh(record)

    verif_resp = _luot_ra(verification, user)
    record_resp = to_attendance_response(record, user)

    return VerificationMatchResponse(verification=verif_resp, record=record_resp)


def mismatch_identity_verification(
    db: Session,
    organizer: User,
    session_id: str,
    verification_id: str,
    data: VerificationMismatchRequest,
) -> VerificationMismatchResponse:
    """Xác minh giấy tờ: Không khớp (POST /sessions/{id}/verifications/{vid}/mismatch)."""
    session, verification, face_profile = _kiem_tra_chung_xac_minh(
        db=db,
        organizer=organizer,
        session_id=session_id,
        verification_id=verification_id,
    )

    # Kiểm tra lý do: cắt khoảng trắng, dài 5-300
    reason_clean = (data.reason or "").strip()
    if len(reason_clean) < 5:
        raise ValidationException(
            message='"Không đúng người" bắt buộc nhập lý do.',
            details={"reason": "Nhập lý do, tối thiểu 5 ký tự"},
        )
    if len(reason_clean) > 300:
        raise ValidationException(
            message='"Không đúng người" bắt buộc nhập lý do.',
            details={"reason": "Lý do tối đa 300 ký tự"},
        )

    now = utcnow()

    # Không tạo bản ghi điểm danh
    # Hồ sơ -> NOT_ENROLLED, xóa đặc trưng
    face_profile.status = FACE_PROFILE_NOT_ENROLLED
    face_profile.embedding = None
    face_profile.version = 0
    face_profile.has_consent = False
    face_profile.method = None
    face_profile.updated_at = now
    db.query(FaceVerification).filter(FaceVerification.user_id == verification.participant_id).delete()

    # Lượt -> MISMATCHED
    verification.status = IDENTITY_VERIFICATION_STATUS_MISMATCHED
    verification.decided_at = now
    verification.decided_by_id = organizer.id
    verification.reason = reason_clean

    _dong_luot_treo_cua_nguoi(db, verification, organizer, now)

    # Nhật ký FACE_VERIFY_MISMATCH
    user = db.query(User).filter(User.id == verification.participant_id).first()
    user_label = nhan_tai_su_kien(session.event.code, *((user.full_name, user.email) if user else (verification.participant_id,)))
    log_action(
        db=db,
        actor=organizer,
        action=ACTION_FACE_VERIFY_MISMATCH,
        target_type=TARGET_TYPE_FACE_PROFILE,
        target_id=verification.participant_id,
        target_label=user_label,
        reason=reason_clean,
    )

    db.commit()
    db.refresh(verification)

    verif_resp = _luot_ra(verification, user)

    return VerificationMismatchResponse(verification=verif_resp)
