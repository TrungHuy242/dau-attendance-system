"""Service xử lý Nhận diện khuôn mặt tại sự kiện (POST /sessions/{id}/recognize - Chức năng 12, BR-12..BR-16).

Hai pha trên cùng một endpoint (BR-13):
- Pha 1 (không có challengeId): tìm người trong danh sách đăng ký của ĐÚNG phiên này, chưa check-in thì mở
  thử thách. KHÔNG tạo bản ghi.
- Pha 2 (có challengeId): kiểm lại danh tính ở MỌI khung, chấm động tác, đạt mới ghi nhận.

Frontend KHÔNG BAO GIỜ gửi id người (CLAUDE.md mục 6): danh tính chỉ đến từ so khớp của máy chủ.
Bộ máy thử thách (`dat_tu_the_ban_dau`, `cham_thu_thach`) dùng chung với lúc gửi khuôn mặt (Chức năng 11).
"""

import logging
import secrets
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Tuple

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session, undefer

from app.ai.anh import doc_anh_base64
from app.ai.face_engine import UPLOAD_QUALITY_ISSUE_LABELS, BaseFaceEngine
from app.ai.liveness import (
    CAC_LOAI_THU_THACH,
    KQ_CHO,
    BaseLivenessEngine,
    cham_thu_thach,
    dat_tu_the_ban_dau,
    trong_vung_giua,
)
from app.core.config import settings
from app.core.errors import (
    BusinessRuleException,
    NotFoundException,
    SessionClosedException,
    ValidationException,
)
from app.core.time import utcnow
from app.models.face_profile import (
    CHALLENGE_PURPOSE_CHECKIN,
    FACE_PROFILE_ACTIVE,
    FACE_PROFILE_PENDING_VERIFICATION,
    FaceChallenge,
    FaceProfile,
)
from app.models.identity_verification import (
    IDENTITY_VERIFICATION_STATUS_PENDING,
    IdentityVerification,
)
from app.models.session import (
    ATTENDANCE_SOURCE_FACE,
    ATTENDANCE_STATUS_PRESENT,
    SESSION_STATUS_OPEN,
    AttendanceRecord,
    CheckinSession,
)
from app.models.user import User
from app.schemas.face_profile import ChallengeCandidateResponse, ChallengeResponse
from app.schemas.recognition import (
    RecognizedParticipantBrief,
    RecognizeRequest,
    RecognizeResponse,
)
from app.schemas.session import AttendanceRecordResponse
from app.services.session_service import (
    lay_su_kien_trong_pham_vi,
    to_attendance_response,
    tu_dong_dong_phien,
)

logger = logging.getLogger(__name__)

VN_TZ = timezone(timedelta(hours=7))

# Kết quả một khung — khớp RECOGNIZE_OUTCOME ở frontend/src/shared/constants/recognition.ts
RECOGNIZE_ACCEPTED = "ACCEPTED"
RECOGNIZE_ALREADY_RECORDED = "ALREADY_RECORDED"
RECOGNIZE_NO_FACE = "NO_FACE"
RECOGNIZE_LIVENESS_FAILED = "LIVENESS_FAILED"
RECOGNIZE_LOW_CONFIDENCE = "LOW_CONFIDENCE"
RECOGNIZE_NOT_REGISTERED = "NOT_REGISTERED"
RECOGNIZE_CHALLENGE_PENDING = "CHALLENGE_PENDING"
RECOGNIZE_MULTIPLE_FACES = "MULTIPLE_FACES"
RECOGNIZE_NEEDS_VERIFICATION = "NEEDS_VERIFICATION"

# Quy tắc "khi và chỉ khi" của recognizeResponseSchema
_KQ_KEM_NGUOI = {RECOGNIZE_ACCEPTED, RECOGNIZE_ALREADY_RECORDED, RECOGNIZE_NEEDS_VERIFICATION}
_KQ_KEM_BAN_GHI = {RECOGNIZE_ACCEPTED, RECOGNIZE_ALREADY_RECORDED}

# Hồ sơ dùng được để so khớp và để ghi nhận. DISABLED / NOT_ENROLLED không bao giờ được nhận ra.
_HO_SO_DUNG_DUOC = (FACE_PROFILE_ACTIVE, FACE_PROFILE_PENDING_VERIFICATION)

MSG_DOI_NGUOI = "Khuôn mặt không còn là người vừa được nhận ra."
MSG_DANG_CHO = "Đang chờ thử thách"
MSG_DO_TUONG_DONG_THAP = "Độ tương đồng thấp — gặp ban tổ chức để check-in thủ công."


def _diem(x: Optional[float]) -> Optional[float]:
    """Độ giống cosine nằm trong [-1, 1], frontend chỉ nhận [0, 1]: ép vào [0, 1] trước khi trả ra.

    Không ép thì một người KHÁC HẲN đứng vào giữa thử thách cho điểm âm, phản hồi LIVENESS_FAILED bị frontend
    coi là sai định dạng — màn hình báo lỗi đúng lúc phải báo "đổi người".
    """
    if x is None:
        return None
    return round(max(0.0, min(1.0, float(x))), 4)


def _ms(bat_dau: float) -> int:
    return max(0, int((time.perf_counter() - bat_dau) * 1000))


def _phan_hoi_nhan_dien(
    outcome: str,
    bat_dau: float,
    message: str,
    participant: Optional[RecognizedParticipantBrief] = None,
    record: Optional[AttendanceRecordResponse] = None,
    challenge: Optional[ChallengeResponse] = None,
    verification_id: Optional[str] = None,
    similarity_score: Optional[float] = None,
    liveness_passed: Optional[bool] = None,
) -> RecognizeResponse:
    """Dựng phản hồi đủ 9 trường; các quy tắc "khi và chỉ khi" của recognizeResponseSchema nằm ở ĐÂY."""
    return RecognizeResponse(
        outcome=outcome,
        participant=participant if outcome in _KQ_KEM_NGUOI else None,
        similarity_score=_diem(similarity_score),
        liveness_passed=liveness_passed,
        latency_ms=_ms(bat_dau),
        message=message,
        record=record if outcome in _KQ_KEM_BAN_GHI else None,
        challenge=challenge if outcome == RECOGNIZE_CHALLENGE_PENDING else None,
        verification_id=verification_id if outcome == RECOGNIZE_NEEDS_VERIFICATION else None,
    )


def _thu_thach_gui_fe(challenge: FaceChallenge, nguoi: User) -> ChallengeResponse:
    """Ứng viên của thử thách: CHỈ họ tên + đơn vị (BR-16) — không id, không email, không MSSV."""
    return ChallengeResponse(
        challenge_id=challenge.id,
        type=challenge.type,
        expires_at=challenge.expires_at,
        candidate=ChallengeCandidateResponse(full_name=nguoi.full_name, organization=nguoi.organization),
    )


def _nguoi(user: User) -> RecognizedParticipantBrief:
    return RecognizedParticipantBrief(id=user.id, full_name=user.full_name, organization=user.organization)


def _da_check_in(bat_dau: float, record: AttendanceRecord, user: User, diem_du_phong: float) -> RecognizeResponse:
    """BR-14 — đã có bản ghi: tông trung tính "Đã check-in lúc HH:mm", không mở thử thách, không ghi đè."""
    gio = record.recorded_at.astimezone(VN_TZ).strftime("%H:%M") if record.recorded_at else ""
    return _phan_hoi_nhan_dien(
        RECOGNIZE_ALREADY_RECORDED,
        bat_dau,
        f"Đã check-in lúc {gio}" if gio else "Đã check-in trước đó",
        participant=_nguoi(user),
        record=to_attendance_response(record, user),
        similarity_score=record.similarity_score if record.similarity_score is not None else diem_du_phong,
        liveness_passed=record.liveness_passed,
    )


def _ghi_nhan_khuon_mat(record: AttendanceRecord, similarity: float, recorded_at: datetime) -> None:
    """Chỗ DUY NHẤT trong toàn bộ code ghi nhận bản ghi điểm danh FACE."""
    record.status = ATTENDANCE_STATUS_PRESENT
    record.source = ATTENDANCE_SOURCE_FACE
    record.similarity_score = _diem(similarity)
    record.liveness_passed = True
    record.recorded_at = recorded_at


def _ma_tran(embeddings: List[bytes]) -> Optional[np.ndarray]:
    vecs = [np.frombuffer(e, dtype=np.float32) for e in embeddings if e and len(e) == 512]
    return np.array(vecs, dtype=np.float32) if vecs else None


def _ket_thuc_thu_thach(challenge: FaceChallenge, luc: datetime) -> None:
    challenge.used_at = luc
    challenge.sample_embedding = None


def recognize_participant_face(
    db: Session,
    organizer: User,
    session_id: str,
    data: RecognizeRequest,
    face_engine: BaseFaceEngine,
    liveness_engine: BaseLivenessEngine,
) -> RecognizeResponse:
    """Quy trình nhận diện 2 pha tại sự kiện (POST /sessions/{id}/recognize - BR-12..BR-16)."""
    bat_dau = time.perf_counter()

    session = db.query(CheckinSession).filter(CheckinSession.id == session_id).first()
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")
    # Chỉ ORGANIZER chủ sự kiện (route đã chặn admin bằng require_roles)
    lay_su_kien_trong_pham_vi(db, session.event_id, organizer, for_update=False)
    tu_dong_dong_phien(db, session)
    if session.status != SESSION_STATUS_OPEN:
        raise SessionClosedException(message="Phiên check-in đã đóng, không ghi nhận thêm được.")

    if not data.image_base64 or not data.image_base64.strip():
        raise ValidationException(details={"imageBase64": "Thiếu ảnh khuôn mặt"})
    anh = doc_anh_base64(data.image_base64)

    if not data.challenge_id:
        return _pha_1_tim_nguoi(db, session, anh, face_engine, liveness_engine, bat_dau)
    return _pha_2_thu_thach(db, session, data.challenge_id, anh, face_engine, liveness_engine, bat_dau)


def _pha_1_tim_nguoi(
    db: Session,
    session: CheckinSession,
    anh: np.ndarray,
    face_engine: BaseFaceEngine,
    liveness_engine: BaseLivenessEngine,
    bat_dau: float,
) -> RecognizeResponse:
    kq_do = liveness_engine.do(anh)
    if kq_do.so_mat > 1:
        return _phan_hoi_nhan_dien(RECOGNIZE_MULTIPLE_FACES, bat_dau, "Nhiều khuôn mặt trong khung hình.")
    if kq_do.so_mat == 0:
        return _phan_hoi_nhan_dien(RECOGNIZE_NO_FACE, bat_dau, "Không tìm thấy khuôn mặt trong khung hình.")
    if not trong_vung_giua(kq_do.tam_mat):
        return _phan_hoi_nhan_dien(RECOGNIZE_NO_FACE, bat_dau, "Đứng vào giữa khung hình.")
    if not dat_tu_the_ban_dau(kq_do):
        return _phan_hoi_nhan_dien(RECOGNIZE_NO_FACE, bat_dau, "Nhìn thẳng vào camera, mở mắt.")

    kq_mat = face_engine.phan_tich(anh)
    if kq_mat.van_de or kq_mat.dac_trung is None:
        msg = UPLOAD_QUALITY_ISSUE_LABELS.get(kq_mat.van_de or "", "Chất lượng ảnh không đạt yêu cầu.")
        return _phan_hoi_nhan_dien(RECOGNIZE_NO_FACE, bat_dau, msg)
    dac_trung = kq_mat.dac_trung

    # BR-12: CHỈ so trong danh sách đăng ký của ĐÚNG phiên này. undefer: lấy đặc trưng của cả nhóm trong CÙNG
    # câu truy vấn — cột khai báo deferred(), không undefer thì mỗi hồ sơ tốn thêm một câu (N+1) ở 3 khung/giây.
    ung_vien: List[Tuple[AttendanceRecord, User, FaceProfile]] = (
        db.query(AttendanceRecord, User, FaceProfile)
        .join(User, AttendanceRecord.participant_id == User.id)
        .join(FaceProfile, User.id == FaceProfile.user_id)
        .options(undefer(FaceProfile.embedding))
        .filter(
            AttendanceRecord.session_id == session.id,
            FaceProfile.status.in_(_HO_SO_DUNG_DUOC),
            FaceProfile.embedding.isnot(None),
        )
        .all()
    )
    ung_vien = [uv for uv in ung_vien if uv[2].embedding and len(uv[2].embedding) == 512]

    nhat, nhi, chi_so = -1.0, -1.0, -1
    ma_tran = _ma_tran([fp.embedding for _, _, fp in ung_vien])
    if ma_tran is not None:
        do_giong = ma_tran @ dac_trung
        thu_tu = np.argsort(do_giong)[::-1]
        chi_so = int(thu_tu[0])
        nhat = float(do_giong[chi_so])
        if len(thu_tu) > 1:
            nhi = float(do_giong[thu_tu[1]])

    if nhat < settings.FACE_MATCH_THRESHOLD:
        # BR-15: có khớp ai NGOÀI danh sách đăng ký không — có thì NOT_REGISTERED, KHÔNG kèm danh tính.
        da_dang_ky = select(AttendanceRecord.participant_id).where(AttendanceRecord.session_id == session.id)
        ngoai = (
            db.query(FaceProfile.embedding)
            .filter(
                ~FaceProfile.user_id.in_(da_dang_ky),
                FaceProfile.status.in_(_HO_SO_DUNG_DUOC),
                FaceProfile.embedding.isnot(None),
            )
            .all()
        )
        ma_tran_ngoai = _ma_tran([e for (e,) in ngoai])
        nhat_ngoai = float(np.max(ma_tran_ngoai @ dac_trung)) if ma_tran_ngoai is not None else -1.0
        if nhat_ngoai >= settings.FACE_MATCH_THRESHOLD:
            return _phan_hoi_nhan_dien(
                RECOGNIZE_NOT_REGISTERED, bat_dau, "Bạn chưa đăng ký sự kiện này, gặp ban tổ chức."
            )
        cao_nhat = max(nhat, nhat_ngoai)
        return _phan_hoi_nhan_dien(
            RECOGNIZE_LOW_CONFIDENCE,
            bat_dau,
            MSG_DO_TUONG_DONG_THAP,
            similarity_score=cao_nhat if cao_nhat >= 0 else None,
        )

    # Hai người quá giống nhau: không đoán bừa — nhận nhầm người nặng hơn nhiều so với check-in thủ công.
    if nhi >= settings.FACE_MATCH_THRESHOLD and (nhat - nhi) < settings.FACE_MATCH_MARGIN:
        return _phan_hoi_nhan_dien(RECOGNIZE_LOW_CONFIDENCE, bat_dau, MSG_DO_TUONG_DONG_THAP, similarity_score=nhat)

    ban_ghi, nguoi, _ = ung_vien[chi_so]
    if ban_ghi.source is not None:
        return _da_check_in(bat_dau, ban_ghi, nguoi, nhat)

    now = utcnow()
    challenge = FaceChallenge(
        id=str(uuid.uuid4()),
        purpose=CHALLENGE_PURPOSE_CHECKIN,
        session_id=session.id,
        user_id=nguoi.id,
        type=secrets.choice(CAC_LOAI_THU_THACH),
        sample_embedding=dac_trung.tobytes(),
        expires_at=now + timedelta(seconds=settings.CHALLENGE_TTL_SECONDS),
        created_at=now,
    )
    db.add(challenge)
    db.commit()
    # Chưa qua thử thách thì chưa công bố là ai: participant vẫn null, chỉ ứng viên (họ tên + đơn vị).
    return _phan_hoi_nhan_dien(
        RECOGNIZE_CHALLENGE_PENDING,
        bat_dau,
        MSG_DANG_CHO,
        challenge=_thu_thach_gui_fe(challenge, nguoi),
        similarity_score=nhat,
    )


def _pha_2_thu_thach(
    db: Session,
    session: CheckinSession,
    challenge_id: str,
    anh: np.ndarray,
    face_engine: BaseFaceEngine,
    liveness_engine: BaseLivenessEngine,
    bat_dau: float,
) -> RecognizeResponse:
    challenge = db.query(FaceChallenge).filter(FaceChallenge.id == challenge_id).with_for_update().first()
    if (
        not challenge
        or challenge.purpose != CHALLENGE_PURPOSE_CHECKIN
        or challenge.session_id != session.id
        or challenge.used_at is not None
    ):
        raise BusinessRuleException(message="Mã thử thách không hợp lệ cho phiên này hoặc đã được dùng.")

    ung_vien = db.query(User).filter(User.id == challenge.user_id).first()
    if not ung_vien:
        raise NotFoundException(message="Không tìm thấy người tham gia của thử thách.")
    now = utcnow()

    def _truot(message: str, diem: Optional[float] = None) -> RecognizeResponse:
        _ket_thuc_thu_thach(challenge, now)
        db.commit()
        return _phan_hoi_nhan_dien(
            RECOGNIZE_LIVENESS_FAILED, bat_dau, message, liveness_passed=False, similarity_score=diem
        )

    def _van_cho(message: str = MSG_DANG_CHO, diem: Optional[float] = None) -> RecognizeResponse:
        return _phan_hoi_nhan_dien(
            RECOGNIZE_CHALLENGE_PENDING,
            bat_dau,
            message,
            challenge=_thu_thach_gui_fe(challenge, ung_vien),
            similarity_score=diem,
        )

    if now > challenge.expires_at:
        return _truot("Hết thời gian thử thách.")

    kq_do = liveness_engine.do(anh)
    if kq_do.so_mat > 1:
        return _truot("Chỉ một người trong khung thôi nhé.")
    if kq_do.so_mat == 0:
        return _van_cho("Không tìm thấy khuôn mặt trong khung hình.")

    kq_mat = face_engine.phan_tich(anh)
    if kq_mat.van_de or kq_mat.dac_trung is None:
        # Khung nhòe khi đang quay đầu / chớp mắt: bỏ qua, chờ khung sau (không kết luận là đổi người).
        return _van_cho(UPLOAD_QUALITY_ISSUE_LABELS.get(kq_mat.van_de or "", "Chất lượng ảnh không đạt yêu cầu."))

    ho_so = (
        db.query(FaceProfile)
        .options(undefer(FaceProfile.embedding))
        .filter(FaceProfile.user_id == challenge.user_id)
        .first()
    )
    # Hồ sơ có thể bị admin vô hiệu hóa / xóa TRONG 5 giây thử thách: kiểm lại ở mỗi khung, không tin pha 1.
    if not ho_so or ho_so.status not in _HO_SO_DUNG_DUOC or not ho_so.embedding:
        return _truot("Hồ sơ khuôn mặt không còn hiệu lực — gặp ban tổ chức.")

    # Kiểm lại danh tính ở MỌI khung so với hồ sơ: không có bước này, một người thật có thể chớp mắt THAY cho
    # tấm ảnh của người vừa được so khớp ở pha 1.
    diem = float(np.frombuffer(ho_so.embedding, dtype=np.float32) @ kq_mat.dac_trung)
    if diem < settings.FACE_MATCH_THRESHOLD:
        return _truot(MSG_DOI_NGUOI, diem)

    if cham_thu_thach(challenge.type, kq_do) == KQ_CHO:
        return _van_cho(diem=diem)

    # Đạt -> kết thúc thử thách, khóa bản ghi của ứng viên.
    _ket_thuc_thu_thach(challenge, now)
    ban_ghi = (
        db.query(AttendanceRecord)
        .filter(AttendanceRecord.session_id == session.id, AttendanceRecord.participant_id == challenge.user_id)
        .with_for_update()
        .first()
    )
    if not ban_ghi:
        db.commit()
        raise NotFoundException(message="Không tìm thấy bản ghi điểm danh của người tham gia.")

    # Người quản lý có thể vừa check-in thủ công cho người này: không ghi đè nguồn MANUAL.
    if ban_ghi.source is not None:
        db.commit()
        return _da_check_in(bat_dau, ban_ghi, ung_vien, diem)

    if ho_so.status == FACE_PROFILE_PENDING_VERIFICATION:
        # BR-36: qua thử thách nhưng hồ sơ chờ xác minh -> CHƯA tạo bản ghi, mở (hoặc dùng lại) lượt chờ.
        luot = (
            db.query(IdentityVerification)
            .filter(
                IdentityVerification.session_id == session.id,
                IdentityVerification.participant_id == challenge.user_id,
                IdentityVerification.status == IDENTITY_VERIFICATION_STATUS_PENDING,
            )
            .first()
        )
        if luot is None:
            luot = IdentityVerification(
                id=str(uuid.uuid4()),
                session_id=session.id,
                participant_id=challenge.user_id,
                similarity=_diem(diem),
                status=IDENTITY_VERIFICATION_STATUS_PENDING,
                created_at=now,
            )
            db.add(luot)
        db.commit()
        return _phan_hoi_nhan_dien(
            RECOGNIZE_NEEDS_VERIFICATION,
            bat_dau,
            f"Chào {ung_vien.full_name} — vui lòng xuất trình giấy tờ cho ban tổ chức",
            participant=_nguoi(ung_vien),
            similarity_score=diem,
            liveness_passed=True,
            verification_id=luot.id,
        )

    # Chỉ hồ sơ ACTIVE mới tới được đây (đã loại mọi trạng thái khác ở trên).
    _ghi_nhan_khuon_mat(ban_ghi, diem, now)
    db.commit()
    db.refresh(ban_ghi)
    return _phan_hoi_nhan_dien(
        RECOGNIZE_ACCEPTED,
        bat_dau,
        "Đã ghi nhận",
        participant=_nguoi(ung_vien),
        record=to_attendance_response(ban_ghi, ung_vien),
        similarity_score=diem,
        liveness_passed=True,
    )
