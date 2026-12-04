"""Service hồ sơ khuôn mặt: tải ảnh lên, thử thách chống giả mạo + chụp trực tiếp, tự xóa, admin quản lý
trạng thái (Chức năng 10, 11).

Riêng tư (BR-27, BR-31): ảnh chỉ xử lý trong bộ nhớ; đặc trưng khuôn mặt không bao giờ ra API, log hay
nhật ký thao tác; đặc trưng tạm của thử thách / vé bị xóa ngay khi dùng xong.
"""

import hashlib
import secrets
import time
import uuid
from datetime import datetime, timedelta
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
from app.ai.liveness import (
    CAC_LOAI_THU_THACH,
    ENROLL_CHALLENGE_PENDING,
    ENROLL_LIVENESS_FAILED,
    ENROLL_MULTIPLE_FACES,
    ENROLL_NO_FACE,
    ENROLL_PASSED,
    KQ_CHO,
    BaseLivenessEngine,
    cham_thu_thach,
    dat_tu_the_ban_dau,
)
from app.core.config import settings
from app.core.errors import (
    BusinessRuleException,
    ConflictException,
    NotFoundException,
    ValidationException,
)
from app.core.pagination import LIKE_ESCAPE, like_pattern, paginate, parse_sort
from app.core.time import utcnow
from app.models.audit_log import (
    ACTION_FACE_PROFILE_DELETE,
    ACTION_FACE_PROFILE_DISABLE,
    ACTION_FACE_PROFILE_SELF_DELETE,
    TARGET_TYPE_FACE_PROFILE,
)
from app.models.face_profile import (
    CHALLENGE_PURPOSE_ENROLL,
    FACE_METHOD_LIVE,
    FACE_METHOD_UPLOAD,
    FACE_PROFILE_ACTIVE,
    FACE_PROFILE_DISABLED,
    FACE_PROFILE_NOT_ENROLLED,
    FACE_PROFILE_PENDING_VERIFICATION,
    FaceChallenge,
    FaceConsent,
    FaceProfile,
    FaceVerification,
    LivenessToken,
    VERIFICATION_REASON_DUPLICATE,
    VERIFICATION_REASON_FACE_CHANGED,
    VERIFICATION_REASON_GUEST,
    VERIFICATION_REASON_UPLOAD,
)
from app.models.user import ROLE_PARTICIPANT, User
from app.schemas.face_profile import (
    ChallengeCandidateResponse,
    ChallengeResponse,
    EnrollLivenessRequest,
    EnrollLivenessResponse,
    FaceProfilePageResponse,
    FaceProfileResponse,
    FaceVerificationMatched,
    FaceVerificationResponse,
    SubmitFaceRequest,
    UploadFaceRequest,
)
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


def _luu_ho_so(
    db: Session,
    participant: User,
    dac_trung: np.ndarray,
    method: str,
    consent_version: str,
    face_engine: BaseFaceEngine,
) -> FaceProfileResponse:
    """Ghi hồ sơ khuôn mặt dùng chung cho cả UPLOAD và LIVE (bước 6-8 của upload / bước 7-8 của live).

    Quy tắc phân biệt:
    - UPLOAD: không bao giờ thành ACTIVE (nếu trùng -> DUPLICATE, không trùng -> UPLOAD; status luôn là PENDING_VERIFICATION).
    - LIVE: nếu trùng -> PENDING_VERIFICATION (reason DUPLICATE); nếu KHÔNG trùng -> ACTIVE (và xóa dòng face_verifications cũ nếu có).
    - Tài khoản KHÁCH (docs/05 v0.2): không trùng thì luôn PENDING_VERIFICATION, reason GUEST — kể cả LIVE. Chụp
      trực tiếp chỉ chứng minh đó là người thật, không chứng minh người đó đúng tên đã khai (không có mã email).
    - KHÓA ĐỔI MẶT (31/10/2026): hồ sơ đang ACTIVE mà LIVE gửi một khuôn mặt KHÁC HẲN mặt cũ (độ giống dưới ngưỡng)
      -> PENDING_VERIFICATION, reason FACE_CHANGED. Cùng người chụp lại (giống mặt cũ) vẫn ACTIVE như thường.
    """
    now = utcnow()

    # Kiểm tra trùng lặp với hồ sơ ACTIVE **và** PENDING_VERIFICATION của tài khoản khác (BR-26). Chỉ so ACTIVE thì
    # hai hồ sơ cùng một khuôn mặt đều đang "Chờ xác minh" không bị phát hiện.
    active_profiles = (
        db.query(FaceProfile)
        .options(undefer(FaceProfile.embedding))
        .filter(
            FaceProfile.status.in_([FACE_PROFILE_ACTIVE, FACE_PROFILE_PENDING_VERIFICATION]),
            FaceProfile.user_id != participant.id,
            FaceProfile.embedding.isnot(None),
            FaceProfile.embedding_model == face_engine.ten_mo_hinh,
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

    is_duplicate = max_sim >= settings.nguong_trung and matched_profile is not None

    # Khóa đổi mặt: so với mặt CŨ của chính tài khoản này khi hồ sơ đang ACTIVE.
    ho_so_cu = (
        db.query(FaceProfile)
        .options(undefer(FaceProfile.embedding))
        .filter(FaceProfile.user_id == participant.id)
        .first()
    )
    doi_mat = (
        ho_so_cu is not None
        and ho_so_cu.status == FACE_PROFILE_ACTIVE
        and ho_so_cu.embedding is not None
        # Mặt cũ do mô hình khác tạo (vừa đổi FACE_RECOGNIZER): không so được, mọi người đều phải gửi lại — không
        # coi là đổi mặt, nếu không cả trường phải đối chiếu tại sự kiện.
        and ho_so_cu.embedding_model == face_engine.ten_mo_hinh
        and face_engine.do_giong(dac_trung, np.frombuffer(ho_so_cu.embedding, dtype=np.float32))
        < settings.nguong_khop
    )

    if is_duplicate:
        new_status = FACE_PROFILE_PENDING_VERIFICATION
        verif_reason = VERIFICATION_REASON_DUPLICATE
        matched_user_id = matched_profile.user_id  # type: ignore[union-attr]
        similarity = float(max_sim)
    elif participant.is_guest:
        new_status = FACE_PROFILE_PENDING_VERIFICATION
        verif_reason = VERIFICATION_REASON_GUEST
        matched_user_id = None
        similarity = None
    else:
        if method == FACE_METHOD_LIVE and doi_mat:
            new_status = FACE_PROFILE_PENDING_VERIFICATION
            verif_reason = VERIFICATION_REASON_FACE_CHANGED
            matched_user_id = None
            similarity = None
        elif method == FACE_METHOD_LIVE:
            new_status = FACE_PROFILE_ACTIVE
            verif_reason = None
            matched_user_id = None
            similarity = None
        else:
            new_status = FACE_PROFILE_PENDING_VERIFICATION
            verif_reason = VERIFICATION_REASON_UPLOAD
            matched_user_id = None
            similarity = None

    # Lưu lịch sử đồng ý
    consent_record = FaceConsent(
        user_id=participant.id,
        version=consent_version,
        method=method,
        accepted_at=now,
    )
    db.add(consent_record)

    # Cập nhật hoặc tạo FaceProfile
    profile = db.query(FaceProfile).filter(FaceProfile.user_id == participant.id).first()
    if profile is None:
        profile = FaceProfile(user_id=participant.id)

    profile.status = new_status
    profile.method = method
    profile.embedding = dac_trung.tobytes()
    profile.embedding_model = face_engine.ten_mo_hinh
    profile.version = (profile.version or 0) + 1
    profile.has_consent = True
    profile.updated_at = now
    db.add(profile)

    # Cập nhật hoặc tạo hàng chờ xác minh FaceVerification
    verif = db.query(FaceVerification).filter(FaceVerification.user_id == participant.id).first()
    if verif_reason is not None:
        if verif is None:
            verif = FaceVerification(user_id=participant.id)
        verif.reason = verif_reason
        verif.method = method
        verif.submitted_at = now
        verif.matched_user_id = matched_user_id
        verif.similarity = similarity
        db.add(verif)
    else:
        if verif is not None:
            db.delete(verif)

    db.commit()
    db.refresh(profile)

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
    7. Kiểm tra trùng lặp với mọi hồ sơ ACTIVE khác (BR-26)
    8. Ghi dữ liệu trong một transaction (status PENDING_VERIFICATION).
    """
    # Khóa dòng users của người gửi tới khi commit: hai lần gửi cùng lúc của CÙNG một người chạy lần lượt,
    # không cùng tạo dòng face_profiles (đụng khóa chính -> 500) và không dùng một vé hai lần. Khóa dòng
    # users vì dòng này luôn có, còn dòng face_profiles thì có thể chưa có để mà khóa.
    db.execute(select(User.id).where(User.id == participant.id).with_for_update())

    # 1. Email chưa xác nhận (BR-03)
    # Khách (docs/05 v0.2) không có email đã xác nhận: danh tính đối chiếu bằng giấy tờ tại sự kiện thay thế.
    if not participant.email_verified and not participant.is_guest:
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

    # 7-8. Lưu hồ sơ qua hàm dùng chung
    return _luu_ho_so(
        db=db,
        participant=participant,
        dac_trung=dac_trung,
        method=FACE_METHOD_UPLOAD,
        consent_version=data.consent_version,
        face_engine=face_engine,
    )


def _phan_hoi_thu_thach(
    outcome: str,
    bat_dau: float,
    message: str,
    participant: Optional[User] = None,
    challenge: Optional[FaceChallenge] = None,
    ve: Optional[str] = None,
) -> EnrollLivenessResponse:
    """Dựng phản hồi đủ 5 trường. `challenge` chỉ có khi CHALLENGE_PENDING, vé chỉ có khi PASSED."""
    thu_thach = None
    if challenge is not None and participant is not None:
        thu_thach = ChallengeResponse(
            challenge_id=challenge.id,
            type=challenge.type,
            expires_at=challenge.expires_at,
            candidate=ChallengeCandidateResponse(full_name=participant.full_name, organization=participant.organization),
        )
    return EnrollLivenessResponse(
        outcome=outcome,
        challenge=thu_thach,
        liveness_token=ve,
        latency_ms=max(0, int((time.perf_counter() - bat_dau) * 1000)),
        message=message,
    )


def _ket_thuc_thu_thach(challenge: FaceChallenge, luc) -> None:
    """Đánh dấu đã dùng và XÓA đặc trưng tạm — gọi ở mọi đường kết thúc (đạt, trượt, hết hạn)."""
    challenge.used_at = luc
    challenge.sample_embedding = None


def process_enroll_liveness(
    db: Session,
    participant: User,
    data: EnrollLivenessRequest,
    liveness_engine: BaseLivenessEngine,
    face_engine: BaseFaceEngine,
) -> EnrollLivenessResponse:
    """Thử thách chống giả mạo khi gửi khuôn mặt (POST /api/me/face-profile/liveness - BR-25).

    Hai pha trên cùng một endpoint:
    - Pha 1 (không có challengeId): đúng một mặt, MỞ MẮT, NHÌN THẲNG, ảnh đủ chất lượng -> mở thử thách
      ngẫu nhiên (secrets.choice) kèm đặc trưng mẫu.
    - Pha 2 (có challengeId): kiểm lại danh tính ở MỌI khung so với đặc trưng mẫu, rồi mới chấm động tác.
      Đạt -> vé dùng một lần.
    """
    bat_dau = time.perf_counter()

    # Điều kiện chung kiểm trước cả 2 pha
    # Khách (docs/05 v0.2) không có email đã xác nhận: danh tính đối chiếu bằng giấy tờ tại sự kiện thay thế.
    if not participant.email_verified and not participant.is_guest:
        raise BusinessRuleException(message="Cần xác nhận email trước khi gửi khuôn mặt.")
    profile = db.query(FaceProfile).filter(FaceProfile.user_id == participant.id).first()
    if profile and profile.status == FACE_PROFILE_DISABLED:
        raise BusinessRuleException(message="Hồ sơ khuôn mặt đang bị vô hiệu hóa. Liên hệ quản trị viên.")

    anh = doc_anh_base64(data.image_base64)
    now = utcnow()

    # ============================ PHA 1: mở thử thách ============================
    if not data.challenge_id:
        kq_do = liveness_engine.do(anh)
        if kq_do.so_mat == 0:
            return _phan_hoi_thu_thach(ENROLL_NO_FACE, bat_dau, "Không thấy khuôn mặt.")
        if kq_do.so_mat > 1:
            return _phan_hoi_thu_thach(ENROLL_MULTIPLE_FACES, bat_dau, "Nhiều khuôn mặt trong khung.")
        if not dat_tu_the_ban_dau(kq_do):
            return _phan_hoi_thu_thach(ENROLL_NO_FACE, bat_dau, "Nhìn thẳng vào camera, mở mắt.")

        ket_qua_mat = face_engine.phan_tich(anh)
        if ket_qua_mat.van_de or ket_qua_mat.dac_trung is None:
            van_de = ket_qua_mat.van_de or ISSUE_NO_FACE
            return _phan_hoi_thu_thach(ENROLL_NO_FACE, bat_dau, UPLOAD_QUALITY_ISSUE_LABELS[van_de])

        challenge = FaceChallenge(
            id=str(uuid.uuid4()),
            purpose=CHALLENGE_PURPOSE_ENROLL,
            user_id=participant.id,
            type=secrets.choice(CAC_LOAI_THU_THACH),
            sample_embedding=ket_qua_mat.dac_trung.tobytes(),
            expires_at=now + timedelta(seconds=settings.CHALLENGE_TTL_SECONDS),
            created_at=now,
        )
        db.add(challenge)
        db.commit()
        return _phan_hoi_thu_thach(
            ENROLL_CHALLENGE_PENDING, bat_dau, "Đang chờ thử thách.", participant=participant, challenge=challenge
        )

    # ============================ PHA 2: trong thử thách ============================
    challenge = (
        db.query(FaceChallenge)
        .options(undefer(FaceChallenge.sample_embedding))
        .filter(FaceChallenge.id == data.challenge_id)
        # Khóa dòng thử thách tới khi commit: hai khung gửi song song cho CÙNG một thử thách không thể cùng
        # thấy "chưa dùng" rồi cùng PASSED (một thử thách cấp ra hai vé).
        .with_for_update()
        .first()
    )
    if (
        not challenge
        or challenge.purpose != CHALLENGE_PURPOSE_ENROLL
        or challenge.user_id != participant.id
        or challenge.used_at is not None
    ):
        raise BusinessRuleException(message="Mã thử thách không hợp lệ hoặc đã được dùng.")

    def _van_cho() -> EnrollLivenessResponse:
        return _phan_hoi_thu_thach(
            ENROLL_CHALLENGE_PENDING, bat_dau, "Đang chờ thử thách.", participant=participant, challenge=challenge
        )

    def _truot(message: str) -> EnrollLivenessResponse:
        _ket_thuc_thu_thach(challenge, now)
        db.commit()
        return _phan_hoi_thu_thach(ENROLL_LIVENESS_FAILED, bat_dau, message)

    if now > challenge.expires_at:
        return _truot("Hết thời gian thử thách.")

    kq_do = liveness_engine.do(anh)
    if kq_do.so_mat > 1:
        return _truot("Chỉ một người trong khung thôi nhé.")
    if kq_do.so_mat == 0:
        # Người đó có thể vừa nghiêng ra khỏi khung — chờ khung sau, cùng thử thách.
        return _van_cho()

    ket_qua_mat = face_engine.phan_tich(anh)
    if ket_qua_mat.van_de or ket_qua_mat.dac_trung is None:
        # Khung nhòe / quá nhỏ (rất hay gặp khi đang quay đầu, chớp mắt): KHÔNG kết luận được là đổi người,
        # bỏ qua khung này. Chỉ một đặc trưng hợp lệ mà không giống mới là đổi người.
        return _van_cho()

    mau = np.frombuffer(challenge.sample_embedding or b"", dtype=np.float32)
    if mau.size == 0 or face_engine.do_giong(ket_qua_mat.dac_trung, mau) < settings.nguong_khop:
        # Kiểm danh tính ở MỌI khung: không có bước này, người thật có thể chớp mắt THAY cho tấm ảnh của người
        # khác vừa được chụp ở pha 1.
        return _truot("Khuôn mặt đã đổi giữa thử thách.")

    if cham_thu_thach(challenge.type, kq_do) == KQ_CHO:
        return _van_cho()

    # Đạt: chép đặc trưng mẫu sang vé (để kiểm ảnh gửi lên đúng người), rồi xóa ở thử thách.
    mau_bytes = challenge.sample_embedding
    _ket_thuc_thu_thach(challenge, now)
    ve = secrets.token_urlsafe(32)
    db.add(
        LivenessToken(
            token_hash=hashlib.sha256(ve.encode()).hexdigest(),
            user_id=participant.id,
            sample_embedding=mau_bytes,
            expires_at=now + timedelta(seconds=settings.LIVENESS_TOKEN_TTL_SECONDS),
            created_at=now,
        )
    )
    db.commit()
    return _phan_hoi_thu_thach(ENROLL_PASSED, bat_dau, "Đã qua thử thách.", ve=ve)


def submit_live_face_profile(
    db: Session,
    participant: User,
    data: SubmitFaceRequest,
    face_engine: BaseFaceEngine,
) -> FaceProfileResponse:
    """Người tham gia gửi ảnh chụp trực tiếp kèm vé liveness đã qua thử thách (POST /api/me/face-profile - BR-25).

    Kiểm đúng thứ tự:
    1. Khóa dòng users FOR UPDATE; email chưa xác nhận -> 422; hồ sơ DISABLED -> 422.
    2. Đồng ý: consentAccepted !== true -> 422 details.consentAccepted; sai consentVersion -> 422.
    3. Vé: tìm theo SHA-256 của livenessToken. Không có, của người khác, đã dùng, hoặc hết hạn -> 422:
       "Thử thách đã hết hạn — làm lại thử thách rồi chụp lại.", details: {"livenessToken": "Làm lại thử thách"}.
    4. Đọc ảnh (doc_anh_base64), phan_tich. Có vấn đề chất lượng -> 422 (giống upload).
    5. Đặc trưng của ảnh so với sample_embedding của vé, thấp hơn ngưỡng -> 422:
       "Ảnh chụp không khớp với người vừa làm thử thách. Làm lại thử thách.", details.livenessToken.
    6. Đánh dấu vé đã dùng (used_at), xóa sample_embedding của vé.
    7. Lưu hồ sơ bằng _luu_ho_so (method = LIVE).
    """
    # Khóa dòng users của người gửi tới khi commit: hai lần gửi cùng lúc của CÙNG một người chạy lần lượt,
    # không cùng tạo dòng face_profiles (đụng khóa chính -> 500) và không dùng một vé hai lần. Khóa dòng
    # users vì dòng này luôn có, còn dòng face_profiles thì có thể chưa có để mà khóa.
    db.execute(select(User.id).where(User.id == participant.id).with_for_update())

    # 1. Email chưa xác nhận (BR-03)
    # Khách (docs/05 v0.2) không có email đã xác nhận: danh tính đối chiếu bằng giấy tờ tại sự kiện thay thế.
    if not participant.email_verified and not participant.is_guest:
        raise BusinessRuleException(message="Cần xác nhận email trước khi gửi khuôn mặt.")

    profile = db.query(FaceProfile).filter(FaceProfile.user_id == participant.id).first()
    if profile and profile.status == FACE_PROFILE_DISABLED:
        raise BusinessRuleException(message="Hồ sơ khuôn mặt đang bị vô hiệu hóa. Liên hệ quản trị viên.")

    # 2. Đồng ý
    if data.consent_accepted is not True:
        raise BusinessRuleException(
            message="Cần đồng ý rõ ràng trước khi gửi khuôn mặt.",
            details={"consentAccepted": "Đánh dấu ô đồng ý"},
        )

    if data.consent_version != settings.FACE_CONSENT_VERSION:
        raise BusinessRuleException(message="Nội dung đồng ý đã thay đổi. Tải lại trang và đọc lại.")

    # 3. Tìm vé theo SHA-256
    token_hash = hashlib.sha256(data.liveness_token.encode()).hexdigest()
    token_record = (
        db.query(LivenessToken)
        .options(undefer(LivenessToken.sample_embedding))
        .filter(LivenessToken.token_hash == token_hash)
        .first()
    )

    now = utcnow()
    if (
        not token_record
        or token_record.user_id != participant.id
        or token_record.used_at is not None
        or now > token_record.expires_at
    ):
        raise BusinessRuleException(
            message="Thử thách đã hết hạn — làm lại thử thách rồi chụp lại.",
            details={"livenessToken": "Làm lại thử thách"},
        )

    # 4. Đọc ảnh và phân tích
    anh = doc_anh_base64(data.image_base64)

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

    # 5. So sánh đặc trưng ảnh chụp với sample_embedding của vé
    if not token_record.sample_embedding:
        raise BusinessRuleException(
            message="Ảnh chụp không khớp với người vừa làm thử thách. Làm lại thử thách.",
            details={"livenessToken": "Làm lại thử thách"},
        )

    ticket_vec = np.frombuffer(token_record.sample_embedding, dtype=np.float32)
    sim = face_engine.do_giong(dac_trung, ticket_vec)
    if sim < settings.nguong_khop:
        raise BusinessRuleException(
            message="Ảnh chụp không khớp với người vừa làm thử thách. Làm lại thử thách.",
            details={"livenessToken": "Làm lại thử thách"},
        )

    # 6. Đánh dấu vé đã dùng và xóa sample_embedding
    token_record.used_at = now
    token_record.sample_embedding = None
    db.add(token_record)

    # 7. Lưu hồ sơ
    return _luu_ho_so(
        db=db,
        participant=participant,
        dac_trung=dac_trung,
        method=FACE_METHOD_LIVE,
        consent_version=data.consent_version,
        face_engine=face_engine,
    )


def xoa_dac_trung(
    db: Session,
    profile: FaceProfile,
    now: datetime,
    giu_disabled: bool = True,
) -> None:
    """Xóa đặc trưng khuôn mặt của hồ sơ và xóa hàng chờ xác minh nếu có.

    - Đặt embedding = None, version = 0, has_consent = False, updated_at = now;
    - Nếu hồ sơ đang DISABLED và giu_disabled = True thì giữ nguyên DISABLED (chống lách luật BR-28);
      trường hợp còn lại về NOT_ENROLLED và method = None;
    - Xóa dòng face_verifications của người đó;
    - Xóa mẫu tạm ở thử thách và vé chưa dùng của người đó: mẫu cũng là đặc trưng khuôn mặt, để lại thì xóa hồ sơ
      chưa xóa hết. Chỉ gán None, không đánh dấu đã dùng: mọi chỗ đọc mẫu đã từ chối khi mẫu rỗng, còn vòng check-in
      đang dở vẫn nhận câu "Hồ sơ không còn hiệu lực" thay vì lỗi mã thử thách.
    Không commit và không ghi nhật ký — người gọi tự làm hai việc này.
    Dùng chung cho: người dùng tự xóa (BR-28), quản trị viên xóa (BR-27), lệnh dọn định kỳ (BR-29).
    """
    profile.embedding = None
    profile.version = 0
    profile.has_consent = False
    profile.updated_at = now

    if not (giu_disabled and profile.status == FACE_PROFILE_DISABLED):
        profile.status = FACE_PROFILE_NOT_ENROLLED
        profile.method = None

    db.query(FaceVerification).filter(FaceVerification.user_id == profile.user_id).delete()
    for bang in (FaceChallenge, LivenessToken):
        db.query(bang).filter(bang.user_id == profile.user_id, bang.sample_embedding.isnot(None)).update(
            {bang.sample_embedding: None}, synchronize_session=False
        )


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
    xoa_dac_trung(db, profile, now, giu_disabled=True)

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
    xoa_dac_trung(db, profile, now, giu_disabled=False)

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
