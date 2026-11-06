"""Kiểm thử Chức năng 15 — Tự xóa dữ liệu khuôn mặt sau 12 tháng không tham gia (BR-29, UC-24)."""

import uuid
from datetime import datetime, timedelta, timezone
from typing import Generator

import pytest
from pydantic import ValidationError
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings
from app.core.security import hash_password
from app.core.time import lui_thang
from app.models.event import Event
from app.models.face_profile import (
    CHALLENGE_PURPOSE_CHECKIN,
    CHALLENGE_PURPOSE_ENROLL,
    CHALLENGE_TYPE_BLINK,
    FACE_PROFILE_ACTIVE,
    FACE_PROFILE_DISABLED,
    FACE_PROFILE_NOT_ENROLLED,
    FACE_PROFILE_PENDING_VERIFICATION,
    VERIFICATION_REASON_UPLOAD,
    FaceChallenge,
    FaceConsent,
    FaceProfile,
    FaceVerification,
    LivenessToken,
)
from app.models.registration import Registration
from app.services.face_profile_service import delete_face_profile_admin, self_delete_face_profile
from app.models.session import (
    ATTENDANCE_STATUS_ABSENT,
    ATTENDANCE_STATUS_PRESENT,
    AttendanceRecord,
    CheckinSession,
)
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User
from app.services.face_retention_service import don_ho_so_het_han

# Mốc thời gian cố định phục vụ kiểm thử
NOW = datetime(2026, 10, 23, 12, 0, 0, tzinfo=timezone.utc)


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session]) -> Generator[None, None, None]:
    """Dọn dẹp database test trước và sau mỗi test case."""
    def _don() -> None:
        with session_test() as s:
            s.execute(
                text(
                    "TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, "
                    "face_verifications, face_consents, face_profiles, attendance_changes, "
                    "attendance_records, checkin_sessions, registrations, events CASCADE"
                )
            )
            s.execute(text("DELETE FROM users"))
            s.commit()

    _don()
    yield
    _don()


# -------------------------------------------------------------------------
# Các hàm helper dựng dữ liệu
# -------------------------------------------------------------------------

def tao_user(
    db: Session,
    full_name: str = "Người Dùng Test",
    email: str | None = None,
    roles: list[str] | None = None,
) -> User:
    if email is None:
        email = f"user_{uuid.uuid4().hex[:8]}@dau.edu.vn"
    user = User(
        full_name=full_name,
        email=email.strip().lower(),
        hashed_password=hash_password("password123"),
        roles=roles or [ROLE_PARTICIPANT],
        organization="Khoa Kiến trúc",
        email_verified=True,
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user


def tao_ho_so(
    db: Session,
    user_id: str,
    status: str = FACE_PROFILE_ACTIVE,
    embedding: bytes | None = b"sample_face_embedding_bytes",
    updated_at: datetime | None = None,
    has_consent: bool = True,
) -> FaceProfile:
    profile = FaceProfile(
        user_id=user_id,
        status=status,
        method="UPLOAD",
        embedding=embedding,
        version=1,
        has_consent=has_consent,
        updated_at=updated_at,
    )
    db.add(profile)
    db.flush()
    return profile


def tao_consent(
    db: Session,
    user_id: str,
    accepted_at: datetime,
) -> FaceConsent:
    consent = FaceConsent(
        user_id=user_id,
        version="2026-10-v1",
        method="UPLOAD",
        accepted_at=accepted_at,
    )
    db.add(consent)
    db.flush()
    return consent


def tao_su_kien_va_diem_danh(
    db: Session,
    organizer_id: str,
    participant_id: str,
    recorded_at: datetime,
    status: str = ATTENDANCE_STATUS_PRESENT,
) -> AttendanceRecord:
    event = Event(
        code=f"EV-{uuid.uuid4().hex[:6]}",
        name="Sự kiện kiểm thử",
        starts_at=recorded_at - timedelta(hours=1),
        ends_at=recorded_at + timedelta(hours=2),
        registration_deadline=recorded_at - timedelta(days=1),
        venue_name="Hội trường A",
        venue_type="INDOOR",
        audience="PUBLIC",
        published_at=recorded_at - timedelta(days=2),
        organizer_id=organizer_id,
    )
    db.add(event)
    db.flush()

    session = CheckinSession(
        event_id=event.id,
        opened_by_id=organizer_id,
        opened_by_name="Quản Lý Sự Kiện",
        status="CLOSED",
        opened_at=recorded_at - timedelta(minutes=30),
        closed_at=recorded_at + timedelta(hours=1),
    )
    db.add(session)
    db.flush()

    record = AttendanceRecord(
        session_id=session.id,
        participant_id=participant_id,
        status=status,
        recorded_at=recorded_at,
    )
    db.add(record)
    db.flush()
    return record


# -------------------------------------------------------------------------
# 16 Tình huống kiểm thử theo yêu cầu Đợt B
# -------------------------------------------------------------------------

def test_01_active_co_mat_13_thang_dong_y_14_thang_bi_xoa(session_test: sessionmaker[Session]) -> None:
    """Tình huống 1: ACTIVE, có mặt lần cuối 13 tháng trước, đồng ý 14 tháng trước -> Bị xóa."""
    with session_test() as db:
        org = tao_user(db, roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_ACTIVE)
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 14))
        tao_su_kien_va_diem_danh(db, org.id, u.id, recorded_at=lui_thang(NOW, 13))
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_ho_so == 1
        assert u.id in kq.user_ids

        db.refresh(p)
        assert p.status == FACE_PROFILE_NOT_ENROLLED
        assert p.embedding is None
        assert p.has_consent is False
        assert p.version == 0
        assert p.updated_at == NOW


def test_02_active_co_mat_11_thang_giu_nguyen(session_test: sessionmaker[Session]) -> None:
    """Tình huống 2: ACTIVE, có mặt lần cuối 11 tháng trước -> Giữ nguyên."""
    with session_test() as db:
        org = tao_user(db, roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_ACTIVE)
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 14))
        tao_su_kien_va_diem_danh(db, org.id, u.id, recorded_at=lui_thang(NOW, 11))
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_ho_so == 0
        assert u.id not in kq.user_ids

        db.refresh(p)
        assert p.status == FACE_PROFILE_ACTIVE
        assert p.embedding is not None
        assert p.has_consent is True


def test_03_chua_tham_gia_dong_y_13_thang_bi_xoa(session_test: sessionmaker[Session]) -> None:
    """Tình huống 3: Chưa từng tham gia, đồng ý 13 tháng trước -> Bị xóa."""
    with session_test() as db:
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_ACTIVE)
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 13))
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_ho_so == 1
        assert u.id in kq.user_ids

        db.refresh(p)
        assert p.status == FACE_PROFILE_NOT_ENROLLED
        assert p.embedding is None
        assert p.has_consent is False


def test_04_chua_tham_gia_dong_y_2_thang_giu(session_test: sessionmaker[Session]) -> None:
    """Tình huống 4: Chưa từng tham gia, đồng ý 2 tháng trước -> Giữ."""
    with session_test() as db:
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_ACTIVE)
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 2))
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_ho_so == 0

        db.refresh(p)
        assert p.status == FACE_PROFILE_ACTIVE
        assert p.embedding is not None


def test_05_absent_1_thang_dong_y_13_thang_bi_xoa(session_test: sessionmaker[Session]) -> None:
    """Tình huống 5: Có bản ghi ABSENT 1 tháng trước, đồng ý 13 tháng trước -> Bị xóa (ABSENT không tính)."""
    with session_test() as db:
        org = tao_user(db, roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_ACTIVE)
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 13))
        # Bản ghi điểm danh ABSENT (vắng mặt) 1 tháng trước
        tao_su_kien_va_diem_danh(db, org.id, u.id, recorded_at=lui_thang(NOW, 1), status=ATTENDANCE_STATUS_ABSENT)
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_ho_so == 1
        assert u.id in kq.user_ids

        db.refresh(p)
        assert p.status == FACE_PROFILE_NOT_ENROLLED
        assert p.embedding is None


def test_06_co_mat_2_nam_gui_lai_1_thang_giu(session_test: sessionmaker[Session]) -> None:
    """Tình huống 6: Có mặt 2 năm trước nhưng gửi lại khuôn mặt 1 tháng trước -> Giữ."""
    with session_test() as db:
        org = tao_user(db, roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_ACTIVE)
        tao_su_kien_va_diem_danh(db, org.id, u.id, recorded_at=lui_thang(NOW, 24))
        # Đồng ý lại 1 tháng trước
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 1))
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_ho_so == 0

        db.refresh(p)
        assert p.status == FACE_PROFILE_ACTIVE
        assert p.embedding is not None


def test_07_disabled_qua_han_xoa_embedding_giu_disabled(session_test: sessionmaker[Session]) -> None:
    """Tình huống 7: DISABLED, quá hạn -> embedding bị xóa, trạng thái vẫn DISABLED."""
    with session_test() as db:
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_DISABLED)
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 13))
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_ho_so == 1
        assert u.id in kq.user_ids

        db.refresh(p)
        assert p.status == FACE_PROFILE_DISABLED
        assert p.embedding is None
        assert p.has_consent is False
        assert p.version == 0


def test_08_pending_verification_qua_han_co_verification_bi_xoa(session_test: sessionmaker[Session]) -> None:
    """Tình huống 8: PENDING_VERIFICATION, quá hạn, có dòng face_verifications -> Bị xóa, dòng verification mất."""
    with session_test() as db:
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_PENDING_VERIFICATION)
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 13))

        verif = FaceVerification(
            user_id=u.id,
            reason=VERIFICATION_REASON_UPLOAD,
            method="UPLOAD",
            submitted_at=lui_thang(NOW, 13),
        )
        db.add(verif)
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_ho_so == 1
        assert u.id in kq.user_ids

        db.refresh(p)
        assert p.status == FACE_PROFILE_NOT_ENROLLED
        assert p.embedding is None

        verif_con_lai = db.query(FaceVerification).filter(FaceVerification.user_id == u.id).first()
        assert verif_con_lai is None


def test_09_qua_han_nhung_dang_ky_su_kien_published_giu(session_test: sessionmaker[Session]) -> None:
    """Tình huống 9: Quá hạn nhưng đã đăng ký một sự kiện PUBLISHED -> Giữ."""
    with session_test() as db:
        org = tao_user(db, roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_ACTIVE)
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 13))

        # Sự kiện sắp diễn ra trong tương lai (PUBLISHED)
        future_event = Event(
            code=f"EV-{uuid.uuid4().hex[:6]}",
            name="Sự kiện sắp tới",
            starts_at=NOW + timedelta(days=5),
            ends_at=NOW + timedelta(days=6),
            registration_deadline=NOW + timedelta(days=4),
            venue_name="Hội trường B",
            venue_type="INDOOR",
            audience="PUBLIC",
            published_at=NOW - timedelta(days=1),
            organizer_id=org.id,
        )
        db.add(future_event)
        db.flush()

        reg = Registration(event_id=future_event.id, participant_id=u.id)
        db.add(reg)
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_ho_so == 0

        db.refresh(p)
        assert p.status == FACE_PROFILE_ACTIVE
        assert p.embedding is not None


def test_10_qua_han_dang_ky_su_kien_ended_bi_xoa(session_test: sessionmaker[Session]) -> None:
    """Tình huống 10: Quá hạn, đăng ký một sự kiện đã ENDED -> Bị xóa."""
    with session_test() as db:
        org = tao_user(db, roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_ACTIVE)
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 13))

        # Sự kiện trong quá khứ đã kết thúc (ENDED)
        past_event = Event(
            code=f"EV-{uuid.uuid4().hex[:6]}",
            name="Sự kiện năm ngoái",
            starts_at=NOW - timedelta(days=100),
            ends_at=NOW - timedelta(days=99),
            registration_deadline=NOW - timedelta(days=105),
            venue_name="Hội trường C",
            venue_type="INDOOR",
            audience="PUBLIC",
            published_at=NOW - timedelta(days=120),
            organizer_id=org.id,
        )
        db.add(past_event)
        db.flush()

        reg = Registration(event_id=past_event.id, participant_id=u.id)
        db.add(reg)
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_ho_so == 1
        assert u.id in kq.user_ids

        db.refresh(p)
        assert p.status == FACE_PROFILE_NOT_ENROLLED
        assert p.embedding is None


def test_11_moc_hoat_dong_cuoi_dung_bang_moc_cat_giu(session_test: sessionmaker[Session]) -> None:
    """Tình huống 11: Mốc hoạt động cuối đúng bằng mốc cắt -> Giữ."""
    with session_test() as db:
        org = tao_user(db, roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_ACTIVE)
        moc_cat = lui_thang(NOW, 12)
        tao_su_kien_va_diem_danh(db, org.id, u.id, recorded_at=moc_cat)
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_ho_so == 0

        db.refresh(p)
        assert p.status == FACE_PROFILE_ACTIVE
        assert p.embedding is not None


def test_12_dry_run_tra_ve_dung_csdl_khong_doi(session_test: sessionmaker[Session]) -> None:
    """Tình huống 12: dry_run = True -> Trả về đúng danh sách như chạy thật, CSDL không đổi gì."""
    with session_test() as db:
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_ACTIVE)
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 13))

        # Tạo thêm 1 challenge và 1 token hết hạn
        c = FaceChallenge(
            purpose=CHALLENGE_PURPOSE_ENROLL,
            user_id=u.id,
            type=CHALLENGE_TYPE_BLINK,
            expires_at=NOW - timedelta(days=2),
        )
        db.add(c)
        tok = LivenessToken(
            token_hash="fake_hash_12345",
            user_id=u.id,
            expires_at=NOW - timedelta(days=2),
        )
        db.add(tok)
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=True)
        assert kq.dry_run is True
        assert kq.so_ho_so == 1
        assert kq.user_ids == [u.id]
        assert kq.so_thu_thach == 1
        assert kq.so_ve == 1

        # CSDL hoàn toàn không đổi
        db.refresh(p)
        assert p.status == FACE_PROFILE_ACTIVE
        assert p.embedding is not None
        assert p.has_consent is True

        assert db.query(FaceChallenge).filter(FaceChallenge.id == c.id).first() is not None
        assert db.query(LivenessToken).filter(LivenessToken.token_hash == tok.token_hash).first() is not None


def test_13_chay_that_2_lan_lien_tiep(session_test: sessionmaker[Session]) -> None:
    """Tình huống 13: Chạy thật 2 lần liên tiếp -> Lần 2 trả về 0 hồ sơ."""
    with session_test() as db:
        u = tao_user(db)
        tao_ho_so(db, u.id, status=FACE_PROFILE_ACTIVE)
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 13))
        db.commit()

        kq1 = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq1.so_ho_so == 1

        kq2 = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq2.so_ho_so == 0
        assert kq2.user_ids == []


def test_14_ban_ghi_diem_danh_van_con_nguyen(session_test: sessionmaker[Session]) -> None:
    """Tình huống 14: Bản ghi điểm danh của người bị xóa -> Vẫn còn nguyên."""
    with session_test() as db:
        org = tao_user(db, roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
        u = tao_user(db)
        p = tao_ho_so(db, u.id, status=FACE_PROFILE_ACTIVE)
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 14))
        rec = tao_su_kien_va_diem_danh(db, org.id, u.id, recorded_at=lui_thang(NOW, 13))
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_ho_so == 1

        db.refresh(p)
        assert p.embedding is None

        # Bản ghi điểm danh không bị xóa và không bị đổi thông tin
        rec_after = db.query(AttendanceRecord).filter(AttendanceRecord.id == rec.id).first()
        assert rec_after is not None
        assert rec_after.participant_id == u.id
        assert rec_after.status == ATTENDANCE_STATUS_PRESENT


def test_15_thu_thach_het_han_2_ngay_truoc_va_1_gio_truoc(session_test: sessionmaker[Session]) -> None:
    """Tình huống 15: Thử thách hết hạn 2 ngày trước / hết hạn 1 giờ trước -> Cái đầu bị xóa, cái sau còn."""
    with session_test() as db:
        u = tao_user(db)
        c_cu = FaceChallenge(
            purpose=CHALLENGE_PURPOSE_ENROLL,
            user_id=u.id,
            type=CHALLENGE_TYPE_BLINK,
            expires_at=NOW - timedelta(days=2),
        )
        c_moi = FaceChallenge(
            purpose=CHALLENGE_PURPOSE_ENROLL,
            user_id=u.id,
            type=CHALLENGE_TYPE_BLINK,
            expires_at=NOW - timedelta(hours=1),
        )
        db.add_all([c_cu, c_moi])
        db.commit()

        c_cu_id = c_cu.id
        c_moi_id = c_moi.id

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)
        assert kq.so_thu_thach == 1

        # Challenge 2 ngày trước bị xóa, 1 giờ trước còn
        assert db.query(FaceChallenge).filter(FaceChallenge.id == c_cu_id).first() is None
        assert db.query(FaceChallenge).filter(FaceChallenge.id == c_moi_id).first() is not None


def test_16_lui_thang_chinh_xac() -> None:
    """Tình huống 16: Kiểm tra các mốc lùi tháng đặc biệt:
    - 29/02/2028 - 12 tháng -> 28/02/2027
    - 31/10/2026 - 1 tháng -> 30/09/2026
    - 15/01/2027 - 1 tháng -> 15/12/2026
    """
    d1 = datetime(2028, 2, 29, 10, 30, tzinfo=timezone.utc)
    res1 = lui_thang(d1, 12)
    assert res1 == datetime(2027, 2, 28, 10, 30, tzinfo=timezone.utc)

    d2 = datetime(2026, 10, 31, 8, 15, tzinfo=timezone.utc)
    res2 = lui_thang(d2, 1)
    assert res2 == datetime(2026, 9, 30, 8, 15, tzinfo=timezone.utc)

    d3 = datetime(2027, 1, 15, 14, 0, tzinfo=timezone.utc)
    res3 = lui_thang(d3, 1)
    assert res3 == datetime(2026, 12, 15, 14, 0, tzinfo=timezone.utc)


def test_17_validator_face_retention_months_lon_hon_bang_1() -> None:
    """Test validator cấu hình: FACE_RETENTION_MONTHS < 1 thì báo lỗi."""
    # Dựng Settings thật (không gọi thẳng hàm validator) để chứng minh validator đã gắn vào đúng trường.
    for sai in (0, -5):
        with pytest.raises(ValidationError, match="FACE_RETENTION_MONTHS phải lớn hơn hoặc bằng 1"):
            Settings(FACE_RETENTION_MONTHS=sai)

    assert Settings(FACE_RETENTION_MONTHS=1).FACE_RETENTION_MONTHS == 1
    assert Settings(FACE_RETENTION_MONTHS=12).FACE_RETENTION_MONTHS == 12


# -------------------------------------------------------------------------
# Xóa hồ sơ phải xóa luôn mẫu tạm (BR-27, BR-28, BR-29)
# -------------------------------------------------------------------------

MAU_TAM = b"\x01" * 512


def tao_mau_tam(db: Session, user_id: str) -> None:
    """Một thử thách gửi khuôn mặt, một thử thách check-in và một vé, đều bỏ dở, chưa hết hạn."""
    het_han = NOW + timedelta(hours=1)
    for muc_dich in (CHALLENGE_PURPOSE_ENROLL, CHALLENGE_PURPOSE_CHECKIN):
        db.add(
            FaceChallenge(
                purpose=muc_dich,
                user_id=user_id,
                type=CHALLENGE_TYPE_BLINK,
                sample_embedding=MAU_TAM,
                expires_at=het_han,
            )
        )
    db.add(
        LivenessToken(
            token_hash=uuid.uuid4().hex,
            user_id=user_id,
            sample_embedding=MAU_TAM,
            expires_at=het_han,
        )
    )
    db.flush()


def doc_mau_tam(db: Session, user_id: str) -> list[bytes | None]:
    thu_thach = db.query(FaceChallenge.sample_embedding).filter(FaceChallenge.user_id == user_id).all()
    ve = db.query(LivenessToken.sample_embedding).filter(LivenessToken.user_id == user_id).all()
    return [r[0] for r in thu_thach + ve]


@pytest.mark.parametrize("cach_xoa", ["tu_xoa", "quan_tri_xoa"])
def test_18_xoa_ho_so_xoa_luon_mau_tam_cua_dung_nguoi(session_test: sessionmaker[Session], cach_xoa: str) -> None:
    """Xóa hồ sơ xóa mẫu tạm của chính người đó, không đụng mẫu của người khác, không đánh dấu đã dùng."""
    with session_test() as db:
        admin = tao_user(db, roles=[ROLE_ADMIN])
        chu = tao_user(db)
        nguoi_khac = tao_user(db)
        tao_ho_so(db, chu.id)
        tao_mau_tam(db, chu.id)
        tao_mau_tam(db, nguoi_khac.id)
        db.commit()

        if cach_xoa == "tu_xoa":
            self_delete_face_profile(db, chu)
        else:
            delete_face_profile_admin(db, admin, chu.id, "Xóa theo yêu cầu")

        assert doc_mau_tam(db, chu.id) == [None, None, None]
        assert doc_mau_tam(db, nguoi_khac.id) == [MAU_TAM, MAU_TAM, MAU_TAM]
        assert db.query(FaceChallenge).filter(FaceChallenge.used_at.isnot(None)).count() == 0


def test_19_lenh_don_dinh_ky_xoa_luon_mau_tam(session_test: sessionmaker[Session]) -> None:
    """Hồ sơ quá hạn bị lệnh dọn xóa thì mẫu tạm chưa hết hạn của người đó cũng mất theo."""
    with session_test() as db:
        u = tao_user(db)
        tao_ho_so(db, u.id, updated_at=lui_thang(NOW, 14))
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 14))
        tao_mau_tam(db, u.id)
        db.commit()

        kq = don_ho_so_het_han(db, now=NOW, dry_run=False)

        assert kq.so_ho_so == 1
        assert doc_mau_tam(db, u.id) == [None, None, None]


def test_20_dry_run_khong_xoa_mau_tam(session_test: sessionmaker[Session]) -> None:
    """Chạy thử không được xóa mẫu tạm."""
    with session_test() as db:
        u = tao_user(db)
        tao_ho_so(db, u.id, updated_at=lui_thang(NOW, 14))
        tao_consent(db, u.id, accepted_at=lui_thang(NOW, 14))
        tao_mau_tam(db, u.id)
        db.commit()

        don_ho_so_het_han(db, now=NOW, dry_run=True)

        assert doc_mau_tam(db, u.id) == [MAU_TAM, MAU_TAM, MAU_TAM]
