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
from sqlalchemy.orm import Session, undefer

from app.ai.anh import doc_anh_base64
from app.ai.chong_gia_mao_thu_dong import BasePassiveLivenessEngine
from app.ai.face_engine import (
    ISSUE_BLURRY,
    ISSUE_MULTIPLE_FACES,
    ISSUE_NO_FACE,
    ISSUE_TOO_SMALL,
    UPLOAD_QUALITY_ISSUE_LABELS,
    BaseFaceEngine,
)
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
    InternalServerException,
    NotFoundException,
    SessionClosedException,
    ValidationException,
)
from app.core.time import utcnow
from app.models.event_member import EVENT_TEAM_OPERATIONS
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
    ATTENDANCE_STATUS_PRESENT,
    LIVENESS_MODE_ACTION,
    LIVENESS_MODE_OFF,
    LIVENESS_MODE_PASSIVE,
    MOVEMENT_DIRECTION_IN,
    MOVEMENT_DIRECTION_OUT,
    SESSION_STATUS_OPEN,
    AttendanceRecord,
    CheckinSession,
)
from app.models.station import CheckinStation
from app.models.user import User
from app.services import khung_that
from app.schemas.face_profile import ChallengeCandidateResponse, ChallengeResponse
from app.schemas.recognition import (
    RecognizedParticipantBrief,
    RecognizeRequest,
    RecognizeResponse,
)
from app.schemas.session import AttendanceRecordResponse
from app.services.attendance_writer import ep_diem, ghi_nhan_khuon_mat
from app.services.ra_vao import MSG_CHI_CHECK_IN, luot_cuoi, tram_ra_con_mo
from app.services.ra_vao_service import them_luot_khuon_mat
from app.services.station_service import cham_tin_hieu, xac_thuc_tram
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
RECOGNIZE_CHALLENGE_PENDING = "CHALLENGE_PENDING"
RECOGNIZE_MULTIPLE_FACES = "MULTIPLE_FACES"
RECOGNIZE_NEEDS_VERIFICATION = "NEEDS_VERIFICATION"
# Ra / vào (docs/09 BR-60, BR-61)
RECOGNIZE_CHECKED_OUT = "CHECKED_OUT"
RECOGNIZE_ALREADY_CHECKED_OUT = "ALREADY_CHECKED_OUT"
RECOGNIZE_NOT_CHECKED_IN = "NOT_CHECKED_IN"
RECOGNIZE_REENTERED = "REENTERED"

# Quy tắc "khi và chỉ khi" của recognizeResponseSchema
_KQ_RA_VAO = {RECOGNIZE_CHECKED_OUT, RECOGNIZE_ALREADY_CHECKED_OUT, RECOGNIZE_REENTERED}
_KQ_KEM_BAN_GHI = {RECOGNIZE_ACCEPTED, RECOGNIZE_ALREADY_RECORDED} | _KQ_RA_VAO
_KQ_KEM_NGUOI = _KQ_KEM_BAN_GHI | {RECOGNIZE_NEEDS_VERIFICATION}

MSG_CHUA_CHECK_IN_TRAM_RA = "Chưa check-in — mời gặp ban tổ chức."

# Hồ sơ dùng được để so khớp và để ghi nhận. DISABLED / NOT_ENROLLED không bao giờ được nhận ra.
_HO_SO_DUNG_DUOC = (FACE_PROFILE_ACTIVE, FACE_PROFILE_PENDING_VERIFICATION)

MSG_DOI_NGUOI = "Khuôn mặt không còn là người vừa được nhận ra."
MSG_DANG_CHO = "Đang chờ thử thách"
# BR-77 — chống giả mạo thụ động: khung bị mô hình cho là ảnh in / màn hình (không kèm danh tính).
MSG_KHONG_PHAI_NGUOI_THAT = "Chưa xác nhận được người thật — không dùng ảnh hay màn hình để điểm danh."
# BR-77 — khung đạt đầu tiên của người này: chờ thêm khung đạt nữa rồi mới ghi.
MSG_GIU_YEN = "Đang xác nhận người thật…"
# Người đã đăng ký mà máy chưa nhận ra (ngược sáng…) và người CHƯA đăng ký đều nhận câu này — B4 (01/11/2026):
# chỉ so trong danh sách đăng ký (đề cương), không so cả CSDL để báo "chưa đăng ký".
MSG_DO_TUONG_DONG_THAP = "Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức."

# Đo thực địa (04/12/2026): mã NGẮN cho biết vì sao một khung không ra kết quả, ghi vào cột `ly_do` của tệp đo. Không đổi
# hợp đồng API — suy từ câu thông báo đã trả về, nên chỉ cần các câu ở đây giữ nguyên.
_LY_DO_THEO_CAU = {
    "Không tìm thấy khuôn mặt trong khung hình.": "KHONG_THAY_MAT",
    UPLOAD_QUALITY_ISSUE_LABELS[ISSUE_NO_FACE]: "KHONG_THAY_MAT",
    UPLOAD_QUALITY_ISSUE_LABELS[ISSUE_TOO_SMALL]: "MAT_NHO",
    UPLOAD_QUALITY_ISSUE_LABELS[ISSUE_BLURRY]: "MO",
    "Đứng vào giữa khung hình.": "LECH_KHUNG",
    "Nhìn thẳng vào camera, mở mắt.": "CHUA_NHIN_THANG",
    MSG_GIU_YEN: "CHO_DU_KHUNG_THAT",
    MSG_KHONG_PHAI_NGUOI_THAT: "GIA_MAO_THU_DONG",
}


def ma_ly_do(outcome: str, message: str) -> str:
    """Mã lý do cho tệp đo: chỉ với NO_FACE / LIVENESS_FAILED; các kết quả khác tự nói đủ -> chuỗi rỗng."""
    if outcome == RECOGNIZE_NO_FACE:
        return _LY_DO_THEO_CAU.get(message, "KHAC")
    if outcome == RECOGNIZE_LIVENESS_FAILED:
        return "GIA_MAO_THU_DONG" if message == MSG_KHONG_PHAI_NGUOI_THAT else "THU_THACH_TRUOT"
    return ""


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
        similarity_score=ep_diem(similarity_score),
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
    res = _phan_hoi_nhan_dien(
        RECOGNIZE_ALREADY_RECORDED,
        bat_dau,
        f"Đã check-in lúc {gio}" if gio else "Đã check-in trước đó",
        participant=_nguoi(user),
        record=to_attendance_response(record, user),
        similarity_score=record.similarity_score if record.similarity_score is not None else diem_du_phong,
        liveness_passed=record.liveness_passed,
    )
    res.diem_khung = ep_diem(diem_du_phong)
    return res


def _gio(luc: Optional[datetime]) -> str:
    return luc.astimezone(VN_TZ).strftime("%H:%M") if luc else ""


def _dang_o_trong(record: AttendanceRecord) -> bool:
    cuoi = luot_cuoi(record, list(record.movements))
    return cuoi is not None and cuoi[0] == MOVEMENT_DIRECTION_IN


def _da_check_in_co_mat(record: AttendanceRecord) -> bool:
    return record.source is not None and record.status == ATTENDANCE_STATUS_PRESENT


def _chua_check_in_o_tram_ra(bat_dau: float, diem: Optional[float]) -> RecognizeResponse:
    """BR-61: trạm RA gặp người chưa check-in -> tông trung tính, KHÔNG kèm danh tính, không ghi gì."""
    return _phan_hoi_nhan_dien(RECOGNIZE_NOT_CHECKED_IN, bat_dau, MSG_CHUA_CHECK_IN_TRAM_RA, similarity_score=diem)


def _da_ra(bat_dau: float, record: AttendanceRecord, user: User, diem: float) -> RecognizeResponse:
    """BR-61: đã check-out rồi -> tông trung tính "Đã check-out lúc HH:mm", không thêm lượt."""
    cuoi = luot_cuoi(record, list(record.movements))
    gio = _gio(cuoi[1]) if cuoi else ""
    return _phan_hoi_nhan_dien(
        RECOGNIZE_ALREADY_CHECKED_OUT,
        bat_dau,
        f"Đã check-out lúc {gio}" if gio else "Đã check-out trước đó",
        participant=_nguoi(user),
        record=to_attendance_response(record, user),
        similarity_score=diem,
    )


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
    passive_engine: Optional[BasePassiveLivenessEngine] = None,
) -> RecognizeResponse:
    """Quy trình nhận diện 2 pha tại sự kiện (POST /sessions/{id}/recognize - BR-12..BR-16)."""
    bat_dau = time.perf_counter()

    session = db.query(CheckinSession).filter(CheckinSession.id == session_id).first()
    if not session:
        raise NotFoundException(message="Không tìm thấy phiên check-in.")
    # Chỉ ORGANIZER chủ sự kiện hoặc thành viên nhóm OPERATIONS (GUESTS không được nhận diện)
    lay_su_kien_trong_pham_vi(
        db, session.event_id, organizer, for_update=False, nhom_duoc_phep=(EVENT_TEAM_OPERATIONS,)
    )
    return _nhan_dien(db, session, data.direction, data, face_engine, liveness_engine, bat_dau, None, passive_engine)


def recognize_by_station(
    db: Session,
    station_token: Optional[str],
    data: RecognizeRequest,
    face_engine: BaseFaceEngine,
    liveness_engine: BaseLivenessEngine,
    passive_engine: Optional[BasePassiveLivenessEngine] = None,
) -> Tuple[RecognizeResponse, CheckinStation]:
    """Nhận diện từ TRẠM ghép bằng QR (POST /stations/recognize, docs/09 BR-71).

    Trả kèm trạm để endpoint ghi cột `nguon` / `huong` của file đo (N7) mà không phải tra mã trạm lần nữa.

    Danh tính của thiết bị là mã trạm (header X-Station-Token), không phải tài khoản. Phiên và HƯỚNG lấy từ trạm —
    `direction` trong body bị bỏ qua: điện thoại ở cửa ra không tự đổi thành cửa vào được. Phần nhận diện dùng chung
    đúng một đường với màn của người quản lý.
    """
    bat_dau = time.perf_counter()
    tram = xac_thuc_tram(db, station_token)
    res = _nhan_dien(
        db, tram.session, tram.direction, data, face_engine, liveness_engine, bat_dau, tram.id, passive_engine
    )
    cham_tin_hieu(db, tram)
    return res, tram


def _nhan_dien(
    db: Session,
    session: CheckinSession,
    huong_tram: str,
    data: RecognizeRequest,
    face_engine: BaseFaceEngine,
    liveness_engine: BaseLivenessEngine,
    bat_dau: float,
    station_id: Optional[str],
    passive_engine: Optional[BasePassiveLivenessEngine] = None,
) -> RecognizeResponse:
    """Lõi nhận diện, SAU khi nơi gọi đã xác định được phiên và quyền (tài khoản hoặc mã trạm)."""
    tu_dong_dong_phien(db, session)

    # Hướng: pha 1 theo trạm; pha 2 theo hướng đã lưu trong thử thách (không đổi được giữa chừng).
    huong = huong_tram
    if data.challenge_id:
        huong_luu = db.query(FaceChallenge.direction).filter(FaceChallenge.id == data.challenge_id).scalar()
        huong = huong_luu or MOVEMENT_DIRECTION_IN

    if huong == MOVEMENT_DIRECTION_OUT:
        # BR-79: phiên chỉ check-in thì không có cửa RA (máy chủ chặn, không dựa vào việc màn hình ẩn công tắc).
        if not session.checkout_enabled:
            raise BusinessRuleException(message=MSG_CHI_CHECK_IN)
        # Trạm RA còn chạy thêm CHECKOUT_GRACE_MINUTES sau giờ kết thúc, kể cả khi phiên đã tự đóng.
        if not tram_ra_con_mo(session.status, session.event, utcnow()):
            raise SessionClosedException(message="Phiên check-in đã đóng, không ghi nhận check-out được nữa.")
    elif session.status != SESSION_STATUS_OPEN:
        raise SessionClosedException(message="Phiên check-in đã đóng, không ghi nhận thêm được.")

    if not data.image_base64 or not data.image_base64.strip():
        raise ValidationException(details={"imageBase64": "Thiếu ảnh khuôn mặt"})
    anh = doc_anh_base64(data.image_base64)

    if not data.challenge_id:
        # BR-74 / BR-77: chế độ chống giả mạo của CỬA này quyết định pha 1 (thụ động / có động tác / tắt).
        che_do = session.liveness_mode_out if huong == MOVEMENT_DIRECTION_OUT else session.liveness_mode_in
        return _pha_1_tim_nguoi(
            db, session, huong, anh, face_engine, liveness_engine, bat_dau, station_id, che_do, passive_engine
        )
    return _pha_2_thu_thach(
        db, session, data.challenge_id, huong, anh, face_engine, liveness_engine, bat_dau, station_id
    )


def _pha_1_tim_nguoi(
    db: Session,
    session: CheckinSession,
    huong: str,
    anh: np.ndarray,
    face_engine: BaseFaceEngine,
    liveness_engine: BaseLivenessEngine,
    bat_dau: float,
    station_id: Optional[str] = None,
    che_do: str = LIVENESS_MODE_ACTION,
    passive_engine: Optional[BasePassiveLivenessEngine] = None,
) -> RecognizeResponse:
    if che_do == LIVENESS_MODE_ACTION:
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
    else:
        # BR-74 / BR-75 / BR-77: không có thử thách động tác nên không cần đứng giữa khung hay nhìn thẳng — người đang
        # ĐI qua cửa vẫn nhận được. Nhiều mặt thì lấy mặt to hẳn (người sát camera), gần bằng nhau thì vẫn từ chối.
        kq_mat = face_engine.phan_tich_mat_lon_nhat(anh)
        if kq_mat.van_de == ISSUE_MULTIPLE_FACES:
            return _phan_hoi_nhan_dien(RECOGNIZE_MULTIPLE_FACES, bat_dau, "Nhiều khuôn mặt trong khung hình.")

    if kq_mat.van_de or kq_mat.dac_trung is None:
        msg = UPLOAD_QUALITY_ISSUE_LABELS.get(kq_mat.van_de or "", "Chất lượng ảnh không đạt yêu cầu.")
        return _phan_hoi_nhan_dien(RECOGNIZE_NO_FACE, bat_dau, msg)
    dac_trung = kq_mat.dac_trung

    if che_do == LIVENESS_MODE_PASSIVE:
        # BR-77: chấm khung này TRƯỚC khi so khớp — ảnh in / màn hình bị chặn mà không lộ là giống ai.
        if passive_engine is None:
            raise InternalServerException(message="Chưa nạp mô hình chống giả mạo.")
        if passive_engine.diem_that(anh, kq_mat.khung) < settings.PASSIVE_LIVENESS_THRESHOLD:
            return _phan_hoi_nhan_dien(RECOGNIZE_LIVENESS_FAILED, bat_dau, MSG_KHONG_PHAI_NGUOI_THAT, liveness_passed=False)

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
            # M7: hồ sơ do mô hình khác tạo ra không so được (khác không gian vector) — coi như chưa có khuôn mặt.
            FaceProfile.embedding_model == face_engine.ten_mo_hinh,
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

    if nhat < settings.nguong_khop:
        # BR-12 / BR-15 (sửa 01/11/2026): CHỈ so trong danh sách đã đăng ký của đúng sự kiện này — không so với hồ sơ
        # ngoài danh sách. So cả CSDL làm người đã đăng ký đứng ngược sáng bị báo nhầm "chưa đăng ký" chỉ vì giống
        # một người khác; trường càng đông hồ sơ càng dễ "giống ai đó" ở ngưỡng 1:1.
        return _phan_hoi_nhan_dien(
            RECOGNIZE_LOW_CONFIDENCE,
            bat_dau,
            MSG_DO_TUONG_DONG_THAP,
            similarity_score=nhat if nhat >= 0 else None,
        )

    # Hai người quá giống nhau: không đoán bừa — nhận nhầm người nặng hơn nhiều so với check-in thủ công.
    if nhi >= settings.nguong_khop and (nhat - nhi) < settings.FACE_MATCH_MARGIN:
        return _phan_hoi_nhan_dien(RECOGNIZE_LOW_CONFIDENCE, bat_dau, MSG_DO_TUONG_DONG_THAP, similarity_score=nhat)

    ban_ghi, nguoi, ho_so = ung_vien[chi_so]
    if huong == MOVEMENT_DIRECTION_OUT:
        # BR-61: chưa check-in / đã ra rồi thì báo ngay, không mở thử thách.
        if not _da_check_in_co_mat(ban_ghi):
            return _chua_check_in_o_tram_ra(bat_dau, nhat)
        if not _dang_o_trong(ban_ghi):
            return _da_ra(bat_dau, ban_ghi, nguoi, nhat)
    elif ban_ghi.source is not None and _dang_o_trong(ban_ghi):
        return _da_check_in(bat_dau, ban_ghi, nguoi, nhat)
    # Còn lại đều mở thử thách: check-in lần đầu, VÀO LẠI sau khi đã ra (BR-60), RA khi đang trong (BR-62).
    # Trừ khi cửa không dùng thử thách động tác:
    # - OFF (BR-74): ghi ngay, đánh dấu KHÔNG qua chống giả mạo.
    # - PASSIVE (BR-77): khung này đã đạt mô hình thụ động; cần đủ PASSIVE_LIVENESS_FRAMES khung đạt của CÙNG người
    #   trong cửa sổ thời gian rồi mới ghi — một khung may mắn của tấm ảnh không đủ.
    if che_do == LIVENESS_MODE_OFF:
        return _ghi_khi_dat(
            db, session, nguoi.id, nguoi, ho_so.status, huong, utcnow(), nhat, station_id, bat_dau, co_thu_thach=False
        )
    if che_do == LIVENESS_MODE_PASSIVE:
        if not khung_that.ghi_va_du(session.id, nguoi.id, huong, utcnow()):
            return _phan_hoi_nhan_dien(RECOGNIZE_NO_FACE, bat_dau, MSG_GIU_YEN, similarity_score=nhat)
        return _ghi_khi_dat(
            db, session, nguoi.id, nguoi, ho_so.status, huong, utcnow(), nhat, station_id, bat_dau, co_thu_thach=True
        )

    now = utcnow()
    challenge = FaceChallenge(
        id=str(uuid.uuid4()),
        purpose=CHALLENGE_PURPOSE_CHECKIN,
        session_id=session.id,
        user_id=nguoi.id,
        direction=huong,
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
    huong: str,
    anh: np.ndarray,
    face_engine: BaseFaceEngine,
    liveness_engine: BaseLivenessEngine,
    bat_dau: float,
    station_id: Optional[str] = None,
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
    if (
        not ho_so
        or ho_so.status not in _HO_SO_DUNG_DUOC
        or not ho_so.embedding
        or ho_so.embedding_model != face_engine.ten_mo_hinh
    ):
        return _truot("Hồ sơ khuôn mặt không còn hiệu lực — gặp ban tổ chức.")

    # Kiểm lại danh tính ở MỌI khung so với hồ sơ: không có bước này, một người thật có thể chớp mắt THAY cho
    # tấm ảnh của người vừa được so khớp ở pha 1.
    diem = float(np.frombuffer(ho_so.embedding, dtype=np.float32) @ kq_mat.dac_trung)
    if diem < settings.nguong_khop:
        return _truot(MSG_DOI_NGUOI, diem)

    if cham_thu_thach(challenge.type, kq_do) == KQ_CHO:
        return _van_cho(diem=diem)

    # Đạt -> kết thúc thử thách, rồi ghi kết quả (dùng chung với cửa tắt chống giả mạo).
    _ket_thuc_thu_thach(challenge, now)
    return _ghi_khi_dat(
        db, session, challenge.user_id, ung_vien, ho_so.status, huong, now, diem, station_id, bat_dau, co_thu_thach=True
    )


def _ghi_khi_dat(
    db: Session,
    session: CheckinSession,
    user_id: str,
    nguoi: User,
    trang_thai_ho_so: str,
    huong: str,
    now: datetime,
    diem: float,
    station_id: Optional[str],
    bat_dau: float,
    co_thu_thach: bool,
) -> RecognizeResponse:
    """Ghi kết quả SAU khi đã chắc là ai: qua thử thách (pha 2), hoặc cửa đang tắt chống giả mạo (pha 1, BR-74).

    `co_thu_thach` đi vào `liveness_passed` của phản hồi và của bản ghi — báo cáo phân biệt lượt không qua thử thách.
    """
    ban_ghi = (
        db.query(AttendanceRecord)
        .filter(AttendanceRecord.session_id == session.id, AttendanceRecord.participant_id == user_id)
        .with_for_update()
        .first()
    )
    if not ban_ghi:
        db.commit()
        raise NotFoundException(message="Không tìm thấy bản ghi điểm danh của người tham gia.")

    if huong == MOVEMENT_DIRECTION_OUT:
        # Kiểm lại SAU khi khóa: người quản lý có thể vừa check-out thủ công trong 5 giây thử thách.
        if not _da_check_in_co_mat(ban_ghi):
            db.commit()
            return _chua_check_in_o_tram_ra(bat_dau, diem)
        if not _dang_o_trong(ban_ghi):
            db.commit()
            return _da_ra(bat_dau, ban_ghi, nguoi, diem)
        # BR-62: hồ sơ chờ xác minh mà đã được ghi có mặt (thủ công / đã xác minh) vẫn check-out được — giờ ra không
        # quyết định danh tính, danh tính đã được người quản lý xác nhận lúc vào.
        them_luot_khuon_mat(db, ban_ghi, MOVEMENT_DIRECTION_OUT, now, diem, station_id)
        db.commit()
        db.refresh(ban_ghi)
        return _phan_hoi_nhan_dien(
            RECOGNIZE_CHECKED_OUT,
            bat_dau,
            f"Tạm biệt {nguoi.full_name} — ra lúc {_gio(now)}",
            participant=_nguoi(nguoi),
            record=to_attendance_response(ban_ghi, nguoi),
            similarity_score=diem,
            liveness_passed=co_thu_thach,
        )

    # Người quản lý có thể vừa check-in thủ công cho người này: không ghi đè nguồn MANUAL.
    if ban_ghi.source is not None:
        if _dang_o_trong(ban_ghi):
            db.commit()
            return _da_check_in(bat_dau, ban_ghi, nguoi, diem)
        # BR-60: đã ra rồi, quay lại cửa VÀO -> thêm lượt VÀO LẠI (không đụng bản ghi gốc).
        them_luot_khuon_mat(db, ban_ghi, MOVEMENT_DIRECTION_IN, now, diem, station_id)
        db.commit()
        db.refresh(ban_ghi)
        return _phan_hoi_nhan_dien(
            RECOGNIZE_REENTERED,
            bat_dau,
            f"Chào mừng {nguoi.full_name} quay lại",
            participant=_nguoi(nguoi),
            record=to_attendance_response(ban_ghi, nguoi),
            similarity_score=diem,
            liveness_passed=co_thu_thach,
        )

    if trang_thai_ho_so == FACE_PROFILE_PENDING_VERIFICATION:
        # BR-36: qua thử thách nhưng hồ sơ chờ xác minh -> CHƯA tạo bản ghi, mở (hoặc dùng lại) lượt chờ.
        luot = (
            db.query(IdentityVerification)
            .filter(
                IdentityVerification.session_id == session.id,
                IdentityVerification.participant_id == user_id,
                IdentityVerification.status == IDENTITY_VERIFICATION_STATUS_PENDING,
            )
            .first()
        )
        if luot is None:
            luot = IdentityVerification(
                id=str(uuid.uuid4()),
                session_id=session.id,
                participant_id=user_id,
                similarity=ep_diem(diem),
                status=IDENTITY_VERIFICATION_STATUS_PENDING,
                created_at=now,
            )
            db.add(luot)
        db.commit()
        return _phan_hoi_nhan_dien(
            RECOGNIZE_NEEDS_VERIFICATION,
            bat_dau,
            f"Chào {nguoi.full_name} — mời gặp ban tổ chức để xác nhận",
            participant=_nguoi(nguoi),
            similarity_score=diem,
            liveness_passed=co_thu_thach,
            verification_id=luot.id,
        )

    # Chỉ hồ sơ ACTIVE mới tới được đây (đã loại mọi trạng thái khác ở trên).
    ghi_nhan_khuon_mat(ban_ghi, diem, now, liveness_passed=co_thu_thach)
    db.commit()
    db.refresh(ban_ghi)
    return _phan_hoi_nhan_dien(
        RECOGNIZE_ACCEPTED,
        bat_dau,
        "Đã ghi nhận",
        participant=_nguoi(nguoi),
        record=to_attendance_response(ban_ghi, nguoi),
        similarity_score=diem,
        liveness_passed=co_thu_thach,
    )
