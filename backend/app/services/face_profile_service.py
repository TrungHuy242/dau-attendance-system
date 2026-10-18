"""Service quản lý hồ sơ khuôn mặt, tải ảnh lên, tự xóa và admin kiểm duyệt (Chức năng 10)."""

from typing import List, Optional, Tuple

import numpy as np
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload, undefer

from app.ai.anh import doc_anh_base64
from app.ai.face_engine import (
    BaseFaceEngine,
    ISSUE_NO_FACE,
    UPLOAD_QUALITY_ISSUE_LABELS,
)
from app.core.config import settings
from app.core.errors import (
    BusinessRuleException,
    ConflictException,
    NotFoundException,
    ValidationException,
)
from app.core.time import utcnow
from app.models.audit_log import (
    ACTION_FACE_PROFILE_DELETE,
    ACTION_FACE_PROFILE_DISABLE,
    ACTION_FACE_PROFILE_SELF_DELETE,
    TARGET_TYPE_FACE_PROFILE,
)
from app.models.face_profile import (
    FACE_METHOD_UPLOAD,
    FACE_PROFILE_ACTIVE,
    FACE_PROFILE_DISABLED,
    FACE_PROFILE_NOT_ENROLLED,
    FACE_PROFILE_PENDING_VERIFICATION,
    FaceConsent,
    FaceProfile,
    FaceVerification,
    VERIFICATION_REASON_DUPLICATE,
    VERIFICATION_REASON_UPLOAD,
)
from app.models.user import ROLE_PARTICIPANT, User
from app.schemas.face_profile import (
    FaceProfilePageResponse,
    FaceProfileResponse,
    FaceVerificationMatched,
    FaceVerificationResponse,
    UploadFaceRequest,
)
from app.core.pagination import LIKE_ESCAPE, like_pattern, paginate, parse_sort
from app.services.audit_service import log_action


def to_face_profile_response(user: User, profile: Optional[FaceProfile]) -> FaceProfileResponse:
    """Chuyển đổi User và FaceProfile sang FaceProfileResponse.
    
    Quy tắc riêng tư: Tuyệt đối không chứa embedding, feature hay ảnh.
    """
    if profile is None or profile.status == FACE_PROFILE_NOT_ENROLLED:
        return FaceProfileResponse(
            user_id=user.id,
            full_name=user.full_name,
            email=user.email,
            organization=user.organization,
            status=FACE_PROFILE_NOT_ENROLLED,
            version=0,
            updated_at=None,
            has_consent=False,
        )

    return FaceProfileResponse(
        user_id=user.id,
        full_name=user.full_name,
        email=user.email,
        organization=user.organization,
        status=profile.status,
        version=profile.version or 0,
        updated_at=profile.updated_at,
        has_consent=profile.has_consent or False,
    )


def get_my_face_profile(db: Session, participant: User) -> FaceProfileResponse:
    """Người tham gia xem hồ sơ khuôn mặt của chính mình (GET /api/me/face-profile)."""
    profile = db.query(FaceProfile).filter(FaceProfile.user_id == participant.id).first()
    return to_face_profile_response(participant, profile)


def upload_face_profile(
    db: Session,
    participant: User,
    data: UploadFaceRequest,
    face_engine: BaseFaceEngine,
) -> FaceProfileResponse:
    """Người tham gia tải ảnh khuôn mặt lên (POST /api/me/face-profile/upload).
    
    Quy tắc kiểm tra tuần tự (Mục 4):
    1. Email chưa xác nhận -> 422 BR-03
    2. Hồ sơ đang DISABLED -> 422
    3. consentAccepted != True -> 422
    4. consentVersion != FACE_CONSENT_VERSION -> 422 BR-23
    5. Đọc ảnh -> các lỗi 400 ValidationException details.imageBase64
    6. Phân tích chất lượng khuôn mặt -> nếu có van_de trả 422 nhãn tiếng Việt details.imageBase64
    7. Kiểm tra trùng lặp với mọi hồ sơ ACTIVE khác (BR-26): sim >= threshold -> DUPLICATE, ngược lại UPLOAD
    8. Ghi dữ liệu trong một transaction (status PENDING_VERIFICATION).
    """
    # Khóa dòng users của người gửi tới khi commit: hai lần tải lên cùng lúc của CÙNG một người chạy lần
    # lượt, không cùng tạo dòng face_profiles (đụng khóa chính -> 500). Khóa dòng users vì dòng này luôn
    # có, còn dòng face_profiles thì có thể chưa có để mà khóa.
    db.execute(select(User.id).where(User.id == participant.id).with_for_update())

    # 1. Email chưa xác nhận (BR-03)
    if not participant.email_verified:
        raise BusinessRuleException(message="Cần xác nhận email trước khi gửi khuôn mặt.")

    # 2. Hồ sơ đang bị vô hiệu hóa
    profile = db.query(FaceProfile).filter(FaceProfile.user_id == participant.id).first()
    if profile and profile.status == FACE_PROFILE_DISABLED:
        raise BusinessRuleException(message="Hồ sơ khuôn mặt đang bị vô hiệu hóa. Liên hệ quản trị viên.")

    # 3. Đồng ý điều khoản
    if data.consent_accepted is not True:
        raise BusinessRuleException(
            message="Cần đồng ý rõ ràng trước khi gửi khuôn mặt.",
            details={"consentAccepted": "Đánh dấu ô đồng ý"},
        )

    # 4. Phiên bản điều khoản (BR-23)
    if data.consent_version != settings.FACE_CONSENT_VERSION:
        raise BusinessRuleException(message="Nội dung đồng ý đã thay đổi. Tải lại trang và đọc lại.")

    # 5. Đọc và chuẩn hóa ảnh
    anh = doc_anh_base64(data.image_base64)

    # 6. Phân tích khuôn mặt
    ket_qua = face_engine.phan_tich(anh)
    if ket_qua.van_de:
        msg = UPLOAD_QUALITY_ISSUE_LABELS.get(ket_qua.van_de, "Chất lượng ảnh không đạt yêu cầu.")
        raise BusinessRuleException(message=msg, details={"imageBase64": ket_qua.van_de})

    dac_trung = ket_qua.dac_trung
    if dac_trung is None:
        raise BusinessRuleException(
            message=UPLOAD_QUALITY_ISSUE_LABELS[ISSUE_NO_FACE],
            details={"imageBase64": ISSUE_NO_FACE},
        )

    # 7. Kiểm tra trùng lặp với hồ sơ ACTIVE của tài khoản khác (BR-26)
    active_profiles = (
        db.query(FaceProfile)
        .options(undefer(FaceProfile.embedding))
        .filter(
            FaceProfile.status == FACE_PROFILE_ACTIVE,
            FaceProfile.user_id != participant.id,
            FaceProfile.embedding.isnot(None),
        )
        .all()
    )

    max_sim = 0.0
    matched_profile: Optional[FaceProfile] = None

    for other_p in active_profiles:
        if other_p.embedding:
            other_vec = np.frombuffer(other_p.embedding, dtype=np.float32)
            sim = face_engine.do_giong(dac_trung, other_vec)
            if sim > max_sim:
                max_sim = sim
                matched_profile = other_p

    if max_sim >= settings.FACE_MATCH_THRESHOLD and matched_profile is not None:
        reason = VERIFICATION_REASON_DUPLICATE
        matched_user_id = matched_profile.user_id
        similarity = float(max_sim)
    else:
        reason = VERIFICATION_REASON_UPLOAD
        matched_user_id = None
        similarity = None

    # 8. Ghi dữ liệu trong một transaction
    now = utcnow()

    # Lưu lịch sử đồng ý
    consent_record = FaceConsent(
        user_id=participant.id,
        version=data.consent_version,
        method=FACE_METHOD_UPLOAD,
        accepted_at=now,
    )
    db.add(consent_record)

    # Cập nhật hoặc tạo FaceProfile
    if profile is None:
        profile = FaceProfile(user_id=participant.id)

    profile.status = FACE_PROFILE_PENDING_VERIFICATION
    profile.method = FACE_METHOD_UPLOAD
    profile.embedding = dac_trung.tobytes()
    profile.version = (profile.version or 0) + 1
    profile.has_consent = True
    profile.updated_at = now
    db.add(profile)

    # Cập nhật hoặc tạo hàng chờ xác minh FaceVerification
    verif = db.query(FaceVerification).filter(FaceVerification.user_id == participant.id).first()
    if verif is None:
        verif = FaceVerification(user_id=participant.id)

    verif.reason = reason
    verif.method = FACE_METHOD_UPLOAD
    verif.submitted_at = now
    verif.matched_user_id = matched_user_id
    verif.similarity = similarity
    db.add(verif)

    db.commit()
    db.refresh(profile)

    return to_face_profile_response(participant, profile)


def self_delete_face_profile(db: Session, participant: User) -> FaceProfileResponse:
    """Người tham gia tự xóa hồ sơ khuôn mặt của mình (DELETE /api/me/face-profile - BR-28).
    
    Quy tắc:
    - Hồ sơ NOT_ENROLLED (hoặc chưa có bản ghi, hoặc không có dữ liệu khuôn mặt) -> 409
    - Đã duyệt: nếu hồ sơ đang DISABLED -> giữ nguyên status DISABLED, chỉ xóa embedding, version = 0, has_consent = False.
    - Ngược lại -> status = NOT_ENROLLED.
    - Xóa dòng face_verifications.
    - Ghi nhật ký FACE_PROFILE_SELF_DELETE.
    """
    profile = (
        db.query(FaceProfile)
        .options(undefer(FaceProfile.embedding))
        .filter(FaceProfile.user_id == participant.id)
        .first()
    )

    if profile is None or profile.status == FACE_PROFILE_NOT_ENROLLED or profile.embedding is None:
        raise ConflictException(message="Chưa có dữ liệu khuôn mặt để xóa.")

    now = utcnow()

    # Xóa đặc trưng khuôn mặt và phiên bản
    profile.embedding = None
    profile.version = 0
    profile.has_consent = False
    profile.updated_at = now

    # Nếu đang DISABLED thì giữ nguyên DISABLED (chống lách luật); nếu không thì về NOT_ENROLLED
    if profile.status != FACE_PROFILE_DISABLED:
        profile.status = FACE_PROFILE_NOT_ENROLLED
        profile.method = None

    # Xóa dòng chờ xác minh nếu có
    db.query(FaceVerification).filter(FaceVerification.user_id == participant.id).delete()

    # Ghi nhật ký thao tác
    log_action(
        db=db,
        actor=participant,
        action=ACTION_FACE_PROFILE_SELF_DELETE,
        target_type=TARGET_TYPE_FACE_PROFILE,
        target_id=participant.id,
        target_label=f"{participant.full_name} · {participant.email}",
    )

    db.commit()
    db.refresh(profile)

    return to_face_profile_response(participant, profile)


# =========================================================================
# Dành cho Quản trị viên (ADMIN)
# =========================================================================


def list_face_profiles_admin(
    db: Session,
    page: int,
    page_size: int,
    status_filter: Optional[str] = None,
    search: Optional[str] = None,
    sort: Optional[str] = None,
) -> FaceProfilePageResponse:
    """Quản trị viên xem hồ sơ khuôn mặt của MỌI người tham gia (GET /api/face-profiles).

    Phân trang trên User (ai chưa có dòng face_profiles thì là NOT_ENROLLED), rồi lấy hồ sơ của
    những người trong trang bằng MỘT câu truy vấn — `paginate` dùng chung chỉ trả cột đầu tiên.
    """
    trang_thai = func.coalesce(FaceProfile.status, FACE_PROFILE_NOT_ENROLLED)
    query = (
        select(User)
        .outerjoin(FaceProfile, FaceProfile.user_id == User.id)
        .where(User.roles.contains([ROLE_PARTICIPANT]))
    )
    if status_filter:
        query = query.where(trang_thai == status_filter)
    if search:
        pat = like_pattern(search)
        query = query.where(
            or_(
                User.full_name.ilike(pat, escape=LIKE_ESCAPE),
                User.email.ilike(pat, escape=LIKE_ESCAPE),
                User.organization.ilike(pat, escape=LIKE_ESCAPE),
            )
        )
    thu_tu = parse_sort(
        sort,
        {"fullName": User.full_name, "organization": User.organization},
        default_order=[User.full_name.asc()],
        tie_breaker=User.id,
    )
    users, total = paginate(db, query.order_by(*thu_tu), page, page_size)

    ho_so = {}
    if users:
        ho_so = {
            p.user_id: p
            for p in db.query(FaceProfile).filter(FaceProfile.user_id.in_([u.id for u in users])).all()
        }
    return FaceProfilePageResponse(
        items=[to_face_profile_response(u, ho_so.get(u.id)) for u in users],
        total=total,
        page=page,
        page_size=page_size,
    )


def disable_face_profile_admin(
    db: Session,
    admin: User,
    user_id: str,
    reason: str,
) -> FaceProfileResponse:
    """Quản trị viên vô hiệu hóa hồ sơ khuôn mặt (POST /api/face-profiles/{userId}/disable - BR-27)."""
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user or ROLE_PARTICIPANT not in target_user.roles:
        raise NotFoundException(message="Không tìm thấy hồ sơ khuôn mặt.")

    profile = db.query(FaceProfile).filter(FaceProfile.user_id == user_id).first()
    if profile is None or profile.status == FACE_PROFILE_NOT_ENROLLED:
        raise ConflictException(message="Hồ sơ chưa có dữ liệu để vô hiệu hóa.")

    if profile.status == FACE_PROFILE_DISABLED:
        raise ConflictException(message="Hồ sơ đã ở trạng thái vô hiệu hóa.")

    now = utcnow()
    profile.status = FACE_PROFILE_DISABLED
    profile.updated_at = now

    # Xóa khỏi hàng chờ xác minh nếu đang chờ
    db.query(FaceVerification).filter(FaceVerification.user_id == user_id).delete()

    # Ghi nhật ký thao tác
    log_action(
        db=db,
        actor=admin,
        action=ACTION_FACE_PROFILE_DISABLE,
        target_type=TARGET_TYPE_FACE_PROFILE,
        target_id=target_user.id,
        target_label=f"{target_user.full_name} · {target_user.email}",
        reason=reason.strip(),
    )

    db.commit()
    db.refresh(profile)

    return to_face_profile_response(target_user, profile)


def delete_face_profile_admin(
    db: Session,
    admin: User,
    user_id: str,
    reason: str,
) -> FaceProfileResponse:
    """Quản trị viên xóa hồ sơ khuôn mặt (DELETE /api/face-profiles/{userId} - BR-27)."""
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user or ROLE_PARTICIPANT not in target_user.roles:
        raise NotFoundException(message="Không tìm thấy hồ sơ khuôn mặt.")

    profile = db.query(FaceProfile).filter(FaceProfile.user_id == user_id).first()
    if profile is None or profile.status == FACE_PROFILE_NOT_ENROLLED:
        raise ConflictException(message="Hồ sơ chưa có dữ liệu để xóa.")

    now = utcnow()
    profile.status = FACE_PROFILE_NOT_ENROLLED
    profile.method = None
    profile.embedding = None
    profile.version = 0
    profile.has_consent = False
    profile.updated_at = now

    # Xóa khỏi hàng chờ xác minh
    db.query(FaceVerification).filter(FaceVerification.user_id == user_id).delete()

    # Ghi nhật ký thao tác
    log_action(
        db=db,
        actor=admin,
        action=ACTION_FACE_PROFILE_DELETE,
        target_type=TARGET_TYPE_FACE_PROFILE,
        target_id=target_user.id,
        target_label=f"{target_user.full_name} · {target_user.email}",
        reason=reason.strip(),
    )

    db.commit()
    db.refresh(profile)

    return to_face_profile_response(target_user, profile)


def get_admin_face_verifications(db: Session) -> List[FaceVerificationResponse]:
    """Quản trị viên xem danh sách hàng chờ xác minh (GET /api/admin/face-verifications).
    
    Quy tắc:
    - Đúng 9 trường (không thêm bất kỳ trường nào vì frontend dùng .strict()).
    - matched là object { fullName, email, organization } khi reason == "DUPLICATE", ngược lại là null.
    """
    rows = (
        db.query(FaceVerification)
        .options(joinedload(FaceVerification.user), joinedload(FaceVerification.matched_user))
        .join(FaceProfile, FaceVerification.user_id == FaceProfile.user_id)
        .filter(FaceProfile.status == FACE_PROFILE_PENDING_VERIFICATION)
        .order_by(FaceVerification.submitted_at.asc(), FaceVerification.user_id.asc())
        .all()
    )

    result = []
    for row in rows:
        user = row.user
        matched = None
        if row.reason == VERIFICATION_REASON_DUPLICATE and row.matched_user:
            matched = FaceVerificationMatched(
                full_name=row.matched_user.full_name,
                email=row.matched_user.email,
                organization=row.matched_user.organization,
            )

        item = FaceVerificationResponse(
            user_id=row.user_id,
            full_name=user.full_name,
            email=user.email,
            organization=user.organization,
            reason=row.reason,
            method=row.method,
            submitted_at=row.submitted_at,
            similarity=row.similarity,
            matched=matched,
        )
        result.append(item)

    return result
