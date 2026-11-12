"""Kiểm thử Chức năng 13 — Xác minh giấy tờ tại sự kiện (BR-36, BR-18).

POST /api/sessions/{id}/verifications/{vid}/match
POST /api/sessions/{id}/verifications/{vid}/mismatch
"""

import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from typing import Generator, Optional

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.ai.face_engine import (
    BaseFaceEngine,
    KetQuaPhanTich,
    get_face_engine,
)
from app.ai.liveness import (
    BaseLivenessEngine,
    CHALLENGE_BLINK,
    CHALLENGE_TURN_LEFT,
    CHALLENGE_TURN_RIGHT,
    KetQuaDo,
    get_liveness_engine,
)
from app.core.config import settings
from app.core.security import hash_password
from app.core.time import utcnow
from app.main import app as ung_dung
from app.models.audit_log import (
    ACTION_FACE_VERIFY_MATCH,
    ACTION_FACE_VERIFY_MISMATCH,
    TARGET_TYPE_FACE_PROFILE,
    AuditLog,
)
from app.models.event import AUDIENCE_PUBLIC, VENUE_TYPE_INDOOR, Event
from app.models.face_profile import (
    FACE_PROFILE_ACTIVE,
    FACE_PROFILE_DISABLED,
    FACE_PROFILE_NOT_ENROLLED,
    FACE_PROFILE_PENDING_VERIFICATION,
    FaceProfile,
    FaceVerification,
)
from app.models.identity_verification import (
    IDENTITY_VERIFICATION_STATUS_MATCHED,
    IDENTITY_VERIFICATION_STATUS_MISMATCHED,
    IDENTITY_VERIFICATION_STATUS_PENDING,
    IdentityVerification,
)
from app.models.registration import Registration
from app.models.session import (
    ATTENDANCE_SOURCE_FACE,
    ATTENDANCE_SOURCE_MANUAL,
    ATTENDANCE_STATUS_ABSENT,
    ATTENDANCE_STATUS_PRESENT,
    MANUAL_REASON_MANUAL_CHOICE,
    AttendanceRecord,
    CheckinSession,
    SESSION_STATUS_CLOSED,
    SESSION_STATUS_OPEN,
)
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User


class FakeFaceEngine(BaseFaceEngine):
    """Fake FaceEngine phục vụ kiểm thử, không nạp mô hình ONNX."""

    def __init__(self) -> None:
        self.next_issue: Optional[str] = None
        vec = np.zeros(128, dtype=np.float32)
        vec[0] = 1.0
        self.fixed_embedding = vec / np.linalg.norm(vec)
        self.custom_embedding: Optional[np.ndarray] = None

    def phan_tich(self, anh: np.ndarray) -> KetQuaPhanTich:
        if self.next_issue:
            return KetQuaPhanTich(van_de=self.next_issue)
        emb = self.custom_embedding if self.custom_embedding is not None else self.fixed_embedding
        return KetQuaPhanTich(van_de=None, dac_trung=emb.copy())

    def do_giong(self, a: np.ndarray, b: np.ndarray) -> float:
        norm_a = np.linalg.norm(a)
        norm_b = np.linalg.norm(b)
        if norm_a == 0 or norm_b == 0:
            return 0.0
        return float(np.dot(a, b) / (norm_a * norm_b))


class FakeLivenessEngine(BaseLivenessEngine):
    """Fake LivenessEngine phục vụ kiểm thử."""

    def __init__(self) -> None:
        self.so_mat: int = 1
        self.do_nham_mat: float = 0.0
        self.goc_quay: float = 0.0
        self.tam_mat: Optional[tuple[float, float]] = (0.5, 0.5)

    def do(self, anh: np.ndarray) -> KetQuaDo:
        return KetQuaDo(
            so_mat=self.so_mat,
            do_nham_mat=self.do_nham_mat,
            goc_quay=self.goc_quay,
            tam_mat=self.tam_mat,
        )


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    """Dọn dẹp DB trước và sau mỗi test."""
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(
                text(
                    "TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, "
                    "face_verifications, face_consents, face_profiles, attendance_changes, "
                    "attendance_records, checkin_sessions, registrations, events, "
                    "users CASCADE"
                )
            )
            s.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


@pytest.fixture
def fake_face_engine() -> Generator[FakeFaceEngine, None, None]:
    engine = FakeFaceEngine()
    ung_dung.dependency_overrides[get_face_engine] = lambda: engine
    yield engine
    ung_dung.dependency_overrides.pop(get_face_engine, None)


@pytest.fixture
def fake_liveness_engine() -> Generator[FakeLivenessEngine, None, None]:
    engine = FakeLivenessEngine()
    ung_dung.dependency_overrides[get_liveness_engine] = lambda: engine
    yield engine
    ung_dung.dependency_overrides.pop(get_liveness_engine, None)


def tao_user(
    session_test: sessionmaker[Session],
    email: str = "sv@dau.edu.vn",
    full_name: str = "Nguyễn Văn Sinh Viên",
    organization: str = "Khoa CNTT",
    roles: Optional[list[str]] = None,
    email_verified: bool = True,
    student_code: Optional[str] = None,
) -> User:
    with session_test() as s:
        user = User(
            email=email,
            full_name=full_name,
            organization=organization,
            student_code=student_code,
            hashed_password=hash_password("123456"),
            roles=roles or [ROLE_PARTICIPANT],
            email_verified=email_verified,
        )
        s.add(user)
        s.commit()
        s.refresh(user)
        return user


def dang_nhap(client: TestClient, email: str, mat_khau: str = "123456") -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": mat_khau})
    assert res.status_code == 200, res.text
    return res.json()["accessToken"]


def tao_anh_mau_b64() -> str:
    img = np.full((480, 640, 3), 200, dtype=np.uint8)
    cv2.circle(img, (320, 240), 80, (100, 100, 100), -1)
    _, buf = cv2.imencode(".jpg", img)
    return f"data:image/jpeg;base64,{base64.b64encode(buf.tobytes()).decode('ascii')}"


def setup_su_kien_va_phien(
    session_test: sessionmaker[Session],
    organizer: User,
    start_offset_hours: int = -1,
    end_offset_hours: int = 2,
    session_status: str = SESSION_STATUS_OPEN,
) -> tuple[Event, CheckinSession]:
    now = utcnow()
    with session_test() as s:
        evt = Event(
            code=f"EVT-{now.strftime('%H%M%S%f')[:8]}",
            name="Hội thảo Khoa học Công nghệ",
            description="Mô tả sự kiện",
            venue_type=VENUE_TYPE_INDOOR,
            audience=AUDIENCE_PUBLIC,
            organizer_id=organizer.id,
            starts_at=now + timedelta(hours=start_offset_hours),
            ends_at=now + timedelta(hours=end_offset_hours),
            registration_deadline=now - timedelta(minutes=30),
            venue_name="Hội trường A",
            capacity=100,
            published_at=now - timedelta(days=1),
            created_at=now,
        )
        s.add(evt)
        s.flush()

        sess = CheckinSession(
            event_id=evt.id,
            status=session_status,
            opened_by_id=organizer.id,
            opened_by_name=organizer.full_name,
            opened_at=now - timedelta(minutes=30),
        )
        s.add(sess)
        s.commit()
        s.refresh(evt)
        s.refresh(sess)
        return evt, sess


def gan_ho_so(
    session_test: sessionmaker[Session],
    user_id: str,
    status: str = FACE_PROFILE_PENDING_VERIFICATION,
    embedding: Optional[np.ndarray] = None,
) -> None:
    if embedding is None:
        vec = np.zeros(128, dtype=np.float32)
        vec[0] = 1.0
        embedding = vec / np.linalg.norm(vec)

    with session_test() as s:
        fp = s.query(FaceProfile).filter(FaceProfile.user_id == user_id).first()
        if not fp:
            fp = FaceProfile(
                user_id=user_id,
                status=status,
                method="UPLOAD",
                embedding=embedding.tobytes(),
                version=1,
                has_consent=True,
                updated_at=utcnow(),
            )
            s.add(fp)
        else:
            fp.status = status
            fp.embedding = embedding.tobytes()
            fp.version += 1
            fp.has_consent = True
            fp.updated_at = utcnow()

        # Nếu là PENDING_VERIFICATION, thêm vào face_verifications
        if status == FACE_PROFILE_PENDING_VERIFICATION:
            fv = s.query(FaceVerification).filter(FaceVerification.user_id == user_id).first()
            if not fv:
                s.add(
                    FaceVerification(
                        user_id=user_id,
                        reason="UPLOAD",
                        method="UPLOAD",
                        submitted_at=utcnow(),
                    )
                )
        s.commit()


def dang_ky_nguoi_dung(
    session_test: sessionmaker[Session],
    event_id: str,
    session_id: str,
    user: User,
) -> tuple[Registration, AttendanceRecord]:
    with session_test() as s:
        reg = Registration(
            event_id=event_id,
            participant_id=user.id,
            registered_at=utcnow(),
        )
        s.add(reg)
        rec = AttendanceRecord(
            session_id=session_id,
            participant_id=user.id,
            status=ATTENDANCE_STATUS_ABSENT,
            source=None,
        )
        s.add(rec)
        s.commit()
        s.refresh(reg)
        s.refresh(rec)
        return reg, rec


# ===========================================================================
# 1. Test đi đúng luồng màn hình thực tế (Walkthrough)
# ===========================================================================

def test_identity_verification_full_screen_flow(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Hồ sơ PENDING_VERIFICATION -> recognize pha 1 -> pha 2 đạt -> NEEDS_VERIFICATION
    -> GET /sessions/{id}/verifications -> lấy id lượt
    -> POST .../match -> GET /sessions/{id}/attendance thấy PRESENT, source FACE, identityVerified True
    -> GET /me/face-profile thấy ACTIVE
    -> GET /admin/face-verifications không còn người đó.
    """
    organizer = tao_user(session_test, "org@dau.edu.vn", "Nguyễn Văn Quản Lý", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    participant = tao_user(session_test, "sv@dau.edu.vn", "Trần Sinh Viên", student_code="2010201001")
    admin = tao_user(session_test, "admin@dau.edu.vn", "Trần Admin", roles=[ROLE_ADMIN])

    evt, sess = setup_su_kien_va_phien(session_test, organizer)
    gan_ho_so(session_test, participant.id, status=FACE_PROFILE_PENDING_VERIFICATION)
    dang_ky_nguoi_dung(session_test, evt.id, sess.id, participant)

    token_org = dang_nhap(client, organizer.email)
    anh_b64 = tao_anh_mau_b64()

    # 1. Pha 1 -> CHALLENGE_PENDING
    fake_liveness_engine.tam_mat = (0.5, 0.5)
    fake_liveness_engine.so_mat = 1
    fake_liveness_engine.do_nham_mat = 0.0
    res_p1 = client.post(
        f"/api/sessions/{sess.id}/recognize",
        headers={"Authorization": f"Bearer {token_org}"},
        json={"imageBase64": anh_b64},
    )
    assert res_p1.status_code == 200, res_p1.text
    d1 = res_p1.json()
    assert d1["outcome"] == "CHALLENGE_PENDING"
    cid = d1["challenge"]["challengeId"]
    c_type = d1["challenge"]["type"]

    # 2. Pha 2 đạt -> NEEDS_VERIFICATION
    if c_type == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.8
    elif c_type == CHALLENGE_TURN_LEFT:
        fake_liveness_engine.goc_quay = 25.0
    else:
        fake_liveness_engine.goc_quay = -25.0

    res_p2 = client.post(
        f"/api/sessions/{sess.id}/recognize",
        headers={"Authorization": f"Bearer {token_org}"},
        json={"imageBase64": anh_b64, "challengeId": cid},
    )
    assert res_p2.status_code == 200, res_p2.text
    d2 = res_p2.json()
    assert d2["outcome"] == "NEEDS_VERIFICATION"
    vid_from_rec = d2["verificationId"]
    assert vid_from_rec is not None

    # 3. GET /sessions/{id}/verifications -> lấy id lượt
    res_verifs = client.get(
        f"/api/sessions/{sess.id}/verifications",
        headers={"Authorization": f"Bearer {token_org}"},
    )
    assert res_verifs.status_code == 200
    verif_list = res_verifs.json()
    assert len(verif_list) == 1
    assert verif_list[0]["id"] == vid_from_rec
    assert verif_list[0]["fullName"] == participant.full_name
    assert verif_list[0]["organization"] == participant.organization
    assert verif_list[0]["status"] == "PENDING"

    # 4. POST .../{vid}/match
    res_match = client.post(
        f"/api/sessions/{sess.id}/verifications/{vid_from_rec}/match",
        headers={"Authorization": f"Bearer {token_org}"},
        json={},
    )
    assert res_match.status_code == 200, res_match.text
    d_match = res_match.json()
    assert set(d_match.keys()) == {"verification", "record"}
    assert d_match["verification"]["status"] == "MATCHED"
    assert d_match["record"]["status"] == "PRESENT"
    assert d_match["record"]["source"] == "FACE"
    assert d_match["record"]["identityVerified"] is True

    # 5. GET /sessions/{id}/attendance -> PRESENT, source = FACE, identityVerified = True
    res_att = client.get(
        f"/api/sessions/{sess.id}/attendance",
        headers={"Authorization": f"Bearer {token_org}"},
    )
    assert res_att.status_code == 200
    rows = res_att.json()
    matched_row = next(r for r in rows if r["participantId"] == participant.id)
    assert matched_row["status"] == "PRESENT"
    assert matched_row["source"] == "FACE"
    assert matched_row["identityVerified"] is True

    # 6. GET /api/me/face-profile (Participant đăng nhập) -> status = ACTIVE
    token_part = dang_nhap(client, participant.student_code)  # sinh viên đăng nhập bằng MSSV (BR-47)
    res_prof = client.get("/api/me/face-profile", headers={"Authorization": f"Bearer {token_part}"})
    assert res_prof.status_code == 200
    assert res_prof.json()["status"] == "ACTIVE"

    # 7. GET /api/admin/face-verifications (Admin đăng nhập) -> Không còn người đó
    token_adm = dang_nhap(client, admin.email)
    res_admin_verifs = client.get("/api/admin/face-verifications", headers={"Authorization": f"Bearer {token_adm}"})
    assert res_admin_verifs.status_code == 200
    assert not any(v["userId"] == participant.id for v in res_admin_verifs.json())


# ===========================================================================
# 2. Test hình dạng phản hồi: /match đúng 2 khóa, /mismatch đúng 1 khóa, strict 6 trường
# ===========================================================================

def test_response_shape_and_strict_fields(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Kiểm tra:
    - /match trả đúng 2 khóa {"verification", "record"}
    - /mismatch trả đúng 1 khóa {"verification"}
    - verification có đúng 6 trường (không email, MSSV, lý do)
    """
    organizer = tao_user(session_test, "org@dau.edu.vn", "Nguyễn Văn Quản Lý", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, "sv1@dau.edu.vn", "Sinh Viên Một")
    p2 = tao_user(session_test, "sv2@dau.edu.vn", "Sinh Viên Hai")

    evt, sess = setup_su_kien_va_phien(session_test, organizer)
    gan_ho_so(session_test, p1.id, status=FACE_PROFILE_PENDING_VERIFICATION)
    gan_ho_so(session_test, p2.id, status=FACE_PROFILE_PENDING_VERIFICATION)
    dang_ky_nguoi_dung(session_test, evt.id, sess.id, p1)
    dang_ky_nguoi_dung(session_test, evt.id, sess.id, p2)

    now = utcnow()
    with session_test() as s:
        iv1 = IdentityVerification(
            session_id=sess.id,
            participant_id=p1.id,
            similarity=0.88,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=now,
        )
        iv2 = IdentityVerification(
            session_id=sess.id,
            participant_id=p2.id,
            similarity=0.85,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=now,
        )
        s.add_all([iv1, iv2])
        s.commit()
        vid1, vid2 = iv1.id, iv2.id

    token_org = dang_nhap(client, organizer.email)

    # Test /match
    res_m = client.post(f"/api/sessions/{sess.id}/verifications/{vid1}/match", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res_m.status_code == 200
    data_m = res_m.json()
    assert set(data_m.keys()) == {"verification", "record"}
    v_m = data_m["verification"]
    assert set(v_m.keys()) == {"id", "sessionId", "fullName", "organization", "createdAt", "status"}
    assert "email" not in v_m
    assert "studentCode" not in v_m
    assert "reason" not in v_m

    # Test /mismatch
    res_mm = client.post(
        f"/api/sessions/{sess.id}/verifications/{vid2}/mismatch",
        headers={"Authorization": f"Bearer {token_org}"},
        json={"reason": "Ảnh thẻ CCCD không khớp người thật"},
    )
    assert res_mm.status_code == 200
    data_mm = res_mm.json()
    assert set(data_mm.keys()) == {"verification"}
    v_mm = data_mm["verification"]
    assert set(v_mm.keys()) == {"id", "sessionId", "fullName", "organization", "createdAt", "status"}
    assert "email" not in v_mm
    assert "studentCode" not in v_mm
    assert "reason" not in v_mm


# ===========================================================================
# 3. Từng nhánh lỗi theo đúng thứ tự
# ===========================================================================

def test_error_branches_in_order(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Kiểm tra tuần tự các nhánh lỗi:
    1. Admin -> 403
    2. Người quản lý khác -> 403 / 404
    3. vid không có -> 404
    4. vid của phiên khác -> 404
    5. Phiên CLOSED -> 409 SESSION_CLOSED
    6. Quyết định lần hai -> 409
    7. Tự xác minh cho mình -> 403
    8. Hồ sơ đã bị vô hiệu hóa -> 409
    9. Thao tác không phải match / mismatch -> 404
    """
    organizer = tao_user(session_test, "org@dau.edu.vn", "Nguyễn Quản Lý", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    other_org = tao_user(session_test, "other@dau.edu.vn", "Quản Lý Khác", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    admin = tao_user(session_test, "admin@dau.edu.vn", "Quản Trị Viên", roles=[ROLE_ADMIN])
    participant = tao_user(session_test, "sv@dau.edu.vn", "Sinh Viên")

    evt, sess = setup_su_kien_va_phien(session_test, organizer)
    gan_ho_so(session_test, participant.id, status=FACE_PROFILE_PENDING_VERIFICATION)
    dang_ky_nguoi_dung(session_test, evt.id, sess.id, participant)

    now = utcnow()
    with session_test() as s:
        iv = IdentityVerification(
            session_id=sess.id,
            participant_id=participant.id,
            similarity=0.9,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=now,
        )
        s.add(iv)
        s.commit()
        vid = iv.id

    token_org = dang_nhap(client, organizer.email)
    token_other = dang_nhap(client, other_org.email)
    token_adm = dang_nhap(client, admin.email)

    # 1. Admin -> 403
    res = client.post(f"/api/sessions/{sess.id}/verifications/{vid}/match", headers={"Authorization": f"Bearer {token_adm}"}, json={})
    assert res.status_code == 403

    # 2. Người quản lý khác -> 403
    res = client.post(f"/api/sessions/{sess.id}/verifications/{vid}/match", headers={"Authorization": f"Bearer {token_other}"}, json={})
    assert res.status_code == 403

    # 3. vid không có -> 404
    fake_vid = "00000000-0000-0000-0000-000000000000"
    res = client.post(f"/api/sessions/{sess.id}/verifications/{fake_vid}/match", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res.status_code == 404
    assert res.json()["message"] == "Không tìm thấy lượt chờ xác minh."

    # 4. vid của phiên khác -> 404
    evt2, sess2 = setup_su_kien_va_phien(session_test, organizer)
    dang_ky_nguoi_dung(session_test, evt2.id, sess2.id, participant)
    with session_test() as s:
        iv2 = IdentityVerification(
            session_id=sess2.id,
            participant_id=participant.id,
            similarity=0.9,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=now,
        )
        s.add(iv2)
        s.commit()
        vid_sess2 = iv2.id

    # Gọi phiên 1 với vid của phiên 2 -> 404
    res = client.post(f"/api/sessions/{sess.id}/verifications/{vid_sess2}/match", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res.status_code == 404
    assert res.json()["message"] == "Không tìm thấy lượt chờ xác minh."

    # 5. Phiên CLOSED -> 409 SESSION_CLOSED
    with session_test() as s:
        s_obj = s.query(CheckinSession).filter(CheckinSession.id == sess.id).first()
        s_obj.status = SESSION_STATUS_CLOSED
        s.commit()

    res = client.post(f"/api/sessions/{sess.id}/verifications/{vid}/match", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res.status_code == 409
    assert res.json()["code"] == "SESSION_CLOSED"
    assert "Phiên check-in đã đóng" in res.json()["message"]

    # Mở lại phiên cho các test sau
    with session_test() as s:
        s_obj = s.query(CheckinSession).filter(CheckinSession.id == sess.id).first()
        s_obj.status = SESSION_STATUS_OPEN
        s.commit()

    # 7. Tự xác minh cho mình (BR-18) -> 403
    # Tạo lượt chờ xác minh cho chính organizer
    gan_ho_so(session_test, organizer.id, status=FACE_PROFILE_PENDING_VERIFICATION)
    dang_ky_nguoi_dung(session_test, evt.id, sess.id, organizer)
    with session_test() as s:
        iv_self = IdentityVerification(
            session_id=sess.id,
            participant_id=organizer.id,
            similarity=0.95,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=now,
        )
        s.add(iv_self)
        s.commit()
        vid_self = iv_self.id

    res = client.post(f"/api/sessions/{sess.id}/verifications/{vid_self}/match", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res.status_code == 403
    assert "Bạn không tự xác minh cho chính mình ở sự kiện mình quản lý." in res.json()["message"]

    # 8. Hồ sơ đã bị vô hiệu hóa -> 409
    gan_ho_so(session_test, participant.id, status=FACE_PROFILE_DISABLED)
    res = client.post(f"/api/sessions/{sess.id}/verifications/{vid}/match", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res.status_code == 409
    assert "Hồ sơ khuôn mặt không còn ở trạng thái chờ xác minh." in res.json()["message"]

    # Khôi phục hồ sơ PENDING_VERIFICATION
    gan_ho_so(session_test, participant.id, status=FACE_PROFILE_PENDING_VERIFICATION)

    # Quyết định lần đầu -> thành công
    res = client.post(f"/api/sessions/{sess.id}/verifications/{vid}/match", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res.status_code == 200

    # 6. Quyết định lần hai -> 409 "Lượt này đã được xác minh."
    res = client.post(f"/api/sessions/{sess.id}/verifications/{vid}/match", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res.status_code == 409
    assert "Lượt này đã được xác minh." in res.json()["message"]

    # 9. Thao tác không phải match / mismatch -> 404
    res = client.post(f"/api/sessions/{sess.id}/verifications/{vid}/approve", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res.status_code == 404


# ===========================================================================
# 4. /match khi đã check-in thủ công trong lúc chờ -> 409, không ghi đè MANUAL
# ===========================================================================

def test_match_when_manual_attendance_already_recorded(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    organizer = tao_user(session_test, "org@dau.edu.vn", "Nguyễn Quản Lý", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    participant = tao_user(session_test, "sv@dau.edu.vn", "Sinh Viên")

    evt, sess = setup_su_kien_va_phien(session_test, organizer)
    gan_ho_so(session_test, participant.id, status=FACE_PROFILE_PENDING_VERIFICATION)
    _, rec = dang_ky_nguoi_dung(session_test, evt.id, sess.id, participant)

    now = utcnow()
    with session_test() as s:
        iv = IdentityVerification(
            session_id=sess.id,
            participant_id=participant.id,
            similarity=0.9,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=now,
        )
        s.add(iv)
        s.commit()
        vid = iv.id

    token_org = dang_nhap(client, organizer.email)

    # Organizer điểm danh thủ công trước
    with session_test() as s:
        r = s.query(AttendanceRecord).filter(AttendanceRecord.id == rec.id).first()
        r.status = ATTENDANCE_STATUS_PRESENT
        r.source = ATTENDANCE_SOURCE_MANUAL
        r.manual_reason = MANUAL_REASON_MANUAL_CHOICE
        r.reason_note = "Xác nhận mặt trực tiếp"
        r.recorded_at = now
        s.commit()

    # Bấm /match -> 409 "Người này đã có bản ghi check-in."
    res = client.post(f"/api/sessions/{sess.id}/verifications/{vid}/match", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res.status_code == 409
    assert res.json()["message"] == "Người này đã có bản ghi check-in."

    # Bản ghi vẫn giữ nguyên MANUAL, lượt vẫn PENDING
    with session_test() as s:
        r = s.query(AttendanceRecord).filter(AttendanceRecord.id == rec.id).first()
        assert r.source == ATTENDANCE_SOURCE_MANUAL
        assert r.identity_verified is False

        v = s.query(IdentityVerification).filter(IdentityVerification.id == vid).first()
        assert v.status == IDENTITY_VERIFICATION_STATUS_PENDING


# ===========================================================================
# 5. /mismatch kiểm tra lý do và các tác động hệ thống
# ===========================================================================

def test_mismatch_validation_and_effects(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    organizer = tao_user(session_test, "org@dau.edu.vn", "Nguyễn Quản Lý", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    participant = tao_user(session_test, "sv@dau.edu.vn", "Sinh Viên")

    evt, sess = setup_su_kien_va_phien(session_test, organizer)
    gan_ho_so(session_test, participant.id, status=FACE_PROFILE_PENDING_VERIFICATION)
    dang_ky_nguoi_dung(session_test, evt.id, sess.id, participant)

    now = utcnow()
    with session_test() as s:
        iv = IdentityVerification(
            session_id=sess.id,
            participant_id=participant.id,
            similarity=0.88,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=now,
        )
        s.add(iv)
        s.commit()
        vid = iv.id

    token_org = dang_nhap(client, organizer.email)

    # 1. Thiếu lý do (< 5 ký tự) -> 400 và KHÔNG thay đổi gì
    res_err = client.post(
        f"/api/sessions/{sess.id}/verifications/{vid}/mismatch",
        headers={"Authorization": f"Bearer {token_org}"},
        json={"reason": "123"},
    )
    assert res_err.status_code == 400
    assert res_err.json()["details"]["reason"] == "Nhập lý do, tối thiểu 5 ký tự"

    # Lý do dài quá 300 ký tự -> 400 với câu riêng, cũng KHÔNG thay đổi gì
    res_dai = client.post(
        f"/api/sessions/{sess.id}/verifications/{vid}/mismatch",
        headers={"Authorization": f"Bearer {token_org}"},
        json={"reason": "x" * 301},
    )
    assert res_dai.status_code == 400
    assert res_dai.json()["details"]["reason"] == "Lý do tối đa 300 ký tự"

    with session_test() as s:
        fp = s.query(FaceProfile).filter(FaceProfile.user_id == participant.id).first()
        assert fp.status == FACE_PROFILE_PENDING_VERIFICATION
        assert fp.embedding is not None

        v = s.query(IdentityVerification).filter(IdentityVerification.id == vid).first()
        assert v.status == IDENTITY_VERIFICATION_STATUS_PENDING

    # 2. Đủ lý do (>= 5 ký tự) -> 200
    reason_txt = "Ảnh thẻ sinh viên không khớp người thật"
    res_ok = client.post(
        f"/api/sessions/{sess.id}/verifications/{vid}/mismatch",
        headers={"Authorization": f"Bearer {token_org}"},
        json={"reason": reason_txt},
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["verification"]["status"] == "MISMATCHED"

    # Kiểm tra DB:
    with session_test() as s:
        # Hồ sơ NOT_ENROLLED, embedding = None, version = 0, has_consent = False
        fp = s.query(FaceProfile).filter(FaceProfile.user_id == participant.id).first()
        assert fp.status == FACE_PROFILE_NOT_ENROLLED
        assert fp.embedding is None
        assert fp.version == 0
        assert fp.has_consent is False

        # Không tạo bản ghi FACE
        rec = s.query(AttendanceRecord).filter(AttendanceRecord.participant_id == participant.id).first()
        assert rec.status == ATTENDANCE_STATUS_ABSENT
        assert rec.source is None

        # face_verifications của người đó đã bị xóa
        fv = s.query(FaceVerification).filter(FaceVerification.user_id == participant.id).first()
        assert fv is None

        # Lượt -> MISMATCHED có reason
        v = s.query(IdentityVerification).filter(IdentityVerification.id == vid).first()
        assert v.status == IDENTITY_VERIFICATION_STATUS_MISMATCHED
        assert v.reason == reason_txt

        # Nhật ký FACE_VERIFY_MISMATCH có reason
        log = (
            s.query(AuditLog)
            .filter(AuditLog.action == ACTION_FACE_VERIFY_MISMATCH, AuditLog.target_id == participant.id)
            .first()
        )
        assert log is not None
        assert log.reason == reason_txt
        assert log.target_type == TARGET_TYPE_FACE_PROFILE


# ===========================================================================
# 6. Sau /match, người đó đứng lại trước camera -> ALREADY_RECORDED
# ===========================================================================

def test_after_match_standing_in_front_of_camera_returns_already_recorded(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    organizer = tao_user(session_test, "org@dau.edu.vn", "Nguyễn Quản Lý", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    participant = tao_user(session_test, "sv@dau.edu.vn", "Trần Sinh Viên")

    evt, sess = setup_su_kien_va_phien(session_test, organizer)
    gan_ho_so(session_test, participant.id, status=FACE_PROFILE_PENDING_VERIFICATION)
    dang_ky_nguoi_dung(session_test, evt.id, sess.id, participant)

    now = utcnow()
    with session_test() as s:
        iv = IdentityVerification(
            session_id=sess.id,
            participant_id=participant.id,
            similarity=0.9,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=now,
        )
        s.add(iv)
        s.commit()
        vid = iv.id

    token_org = dang_nhap(client, organizer.email)

    # Xác minh khớp
    res_m = client.post(f"/api/sessions/{sess.id}/verifications/{vid}/match", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res_m.status_code == 200

    # Đứng lại trước camera ở Pha 1
    fake_liveness_engine.tam_mat = (0.5, 0.5)
    fake_liveness_engine.so_mat = 1
    fake_liveness_engine.do_nham_mat = 0.0
    res_camera = client.post(
        f"/api/sessions/{sess.id}/recognize",
        headers={"Authorization": f"Bearer {token_org}"},
        json={"imageBase64": tao_anh_mau_b64()},
    )
    assert res_camera.status_code == 200
    d = res_camera.json()
    assert d["outcome"] == "ALREADY_RECORDED"
    assert d["challenge"] is None
    assert d["participant"]["id"] == participant.id
    assert d["record"]["source"] == "FACE"


# ===========================================================================
# 7. Lượt PENDING ở phiên khác tự động được đóng
# ===========================================================================

def test_other_pending_verifications_in_other_sessions_closed(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    organizer = tao_user(session_test, "org@dau.edu.vn", "Nguyễn Quản Lý", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    participant = tao_user(session_test, "sv@dau.edu.vn", "Trần Sinh Viên")

    evt1, sess1 = setup_su_kien_va_phien(session_test, organizer)
    evt2, sess2 = setup_su_kien_va_phien(session_test, organizer)

    gan_ho_so(session_test, participant.id, status=FACE_PROFILE_PENDING_VERIFICATION)
    dang_ky_nguoi_dung(session_test, evt1.id, sess1.id, participant)
    dang_ky_nguoi_dung(session_test, evt2.id, sess2.id, participant)

    now = utcnow()
    with session_test() as s:
        iv1 = IdentityVerification(
            session_id=sess1.id,
            participant_id=participant.id,
            similarity=0.9,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=now,
        )
        iv2 = IdentityVerification(
            session_id=sess2.id,
            participant_id=participant.id,
            similarity=0.88,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=now,
        )
        s.add_all([iv1, iv2])
        s.commit()
        vid1, vid2 = iv1.id, iv2.id

    token_org = dang_nhap(client, organizer.email)

    # Khớp tại phiên 1
    res = client.post(f"/api/sessions/{sess1.id}/verifications/{vid1}/match", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res.status_code == 200

    # Kiểm tra DB lượt ở phiên 2: đã chuyển MATCHED với reason = "Đã xác minh ở phiên khác"
    with session_test() as s:
        other_iv = s.query(IdentityVerification).filter(IdentityVerification.id == vid2).first()
        assert other_iv.status == IDENTITY_VERIFICATION_STATUS_MATCHED
        assert other_iv.reason == "Đã xác minh ở phiên khác"

    # GET /sessions/{id}/verifications ở phiên 2 không còn lượt nào
    res_sess2_verifs = client.get(f"/api/sessions/{sess2.id}/verifications", headers={"Authorization": f"Bearer {token_org}"})
    assert res_sess2_verifs.status_code == 200
    assert len(res_sess2_verifs.json()) == 0


# ===========================================================================
# 8. Song song: 2 yêu cầu /match cùng lúc cho một lượt -> đúng 1 lần 200, 1 lần 409
# ===========================================================================

def test_concurrent_match_requests_single_success(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    organizer = tao_user(session_test, "org@dau.edu.vn", "Nguyễn Quản Lý", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    participant = tao_user(session_test, "sv@dau.edu.vn", "Trần Sinh Viên")

    evt, sess = setup_su_kien_va_phien(session_test, organizer)
    gan_ho_so(session_test, participant.id, status=FACE_PROFILE_PENDING_VERIFICATION)
    dang_ky_nguoi_dung(session_test, evt.id, sess.id, participant)

    now = utcnow()
    with session_test() as s:
        iv = IdentityVerification(
            session_id=sess.id,
            participant_id=participant.id,
            similarity=0.9,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=now,
        )
        s.add(iv)
        s.commit()
        vid = iv.id

    token_org = dang_nhap(client, organizer.email)

    def _call_match() -> int:
        r = client.post(
            f"/api/sessions/{sess.id}/verifications/{vid}/match",
            headers={"Authorization": f"Bearer {token_org}"},
            json={},
        )
        return r.status_code

    with ThreadPoolExecutor(max_workers=2) as ex:
        f1 = ex.submit(_call_match)
        f2 = ex.submit(_call_match)
        codes = [f1.result(), f2.result()]

    assert 200 in codes
    assert 409 in codes
    assert sorted(codes) == [200, 409]

    # Đúng 1 bản ghi điểm danh FACE
    with session_test() as s:
        rec = s.query(AttendanceRecord).filter(AttendanceRecord.participant_id == participant.id).first()
        assert rec.status == ATTENDANCE_STATUS_PRESENT
        assert rec.source == ATTENDANCE_SOURCE_FACE
        assert rec.identity_verified is True


# ===========================================================================
# 9. Kiểm tra dòng nhật ký AuditLog không chứa ảnh hay đặc trưng
# ===========================================================================

def test_audit_log_fields_and_no_biometrics(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    organizer = tao_user(session_test, "org@dau.edu.vn", "Nguyễn Quản Lý", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    participant = tao_user(session_test, "sv@dau.edu.vn", "Trần Sinh Viên")

    evt, sess = setup_su_kien_va_phien(session_test, organizer)
    gan_ho_so(session_test, participant.id, status=FACE_PROFILE_PENDING_VERIFICATION)
    dang_ky_nguoi_dung(session_test, evt.id, sess.id, participant)

    now = utcnow()
    with session_test() as s:
        iv = IdentityVerification(
            session_id=sess.id,
            participant_id=participant.id,
            similarity=0.9,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=now,
        )
        s.add(iv)
        s.commit()
        vid = iv.id

    token_org = dang_nhap(client, organizer.email)

    # 1. Match log
    res = client.post(f"/api/sessions/{sess.id}/verifications/{vid}/match", headers={"Authorization": f"Bearer {token_org}"}, json={})
    assert res.status_code == 200

    with session_test() as s:
        log = (
            s.query(AuditLog)
            .filter(AuditLog.action == ACTION_FACE_VERIFY_MATCH, AuditLog.target_id == participant.id)
            .first()
        )
        assert log is not None
        assert log.actor_id == organizer.id
        assert log.target_type == TARGET_TYPE_FACE_PROFILE
        ma_su_kien = s.query(Event.code).join(CheckinSession, CheckinSession.event_id == Event.id).filter(CheckinSession.id == sess.id).scalar()
        assert log.target_label == f"{ma_su_kien} · {participant.full_name} · {participant.email}"
        assert log.reason is None
        # Không chứa ảnh base64 hay vector embedding
        assert "base64" not in log.target_label.lower()
        assert len(log.target_label) < 200


# ===========================================================================
# Sửa lỗi 31/10/2026 (rà soát logic B2, B3)
# ===========================================================================

def test_xac_nhan_dung_nguoi_ca_trung_dua_ho_so_ben_kia_ve_cho_xac_minh(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """B2: Y trùng khuôn mặt với hồ sơ ACTIVE của X. Xác nhận Y đúng người -> hồ sơ X về "Chờ xác minh" (lý do
    DUPLICATE, trỏ sang Y) và có dòng nhật ký — một khuôn mặt không được ACTIVE ở hai tài khoản, không mất dấu."""
    organizer = tao_user(session_test, "org.b2@dau.edu.vn", "Quản Lý B2", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    x = tao_user(session_test, "x.b2@dau.edu.vn", "Người X")
    y = tao_user(session_test, "y.b2@dau.edu.vn", "Người Y")
    evt, sess = setup_su_kien_va_phien(session_test, organizer)
    gan_ho_so(session_test, x.id, status=FACE_PROFILE_ACTIVE)
    gan_ho_so(session_test, y.id, status=FACE_PROFILE_PENDING_VERIFICATION)
    dang_ky_nguoi_dung(session_test, evt.id, sess.id, y)
    with session_test() as s:
        fv = s.query(FaceVerification).filter(FaceVerification.user_id == y.id).first()
        fv.reason = "DUPLICATE"
        fv.method = "LIVE"
        fv.matched_user_id = x.id
        fv.similarity = 0.95
        iv = IdentityVerification(session_id=sess.id, participant_id=y.id, similarity=0.9,
                                  status=IDENTITY_VERIFICATION_STATUS_PENDING, created_at=utcnow())
        s.add(iv)
        s.commit()
        vid = iv.id

    h = {"Authorization": f"Bearer {dang_nhap(client, organizer.email)}"}
    assert client.post(f"/api/sessions/{sess.id}/verifications/{vid}/match", headers=h, json={}).status_code == 200

    with session_test() as s:
        assert s.query(FaceProfile).filter(FaceProfile.user_id == y.id).one().status == FACE_PROFILE_ACTIVE
        assert s.query(FaceProfile).filter(FaceProfile.user_id == x.id).one().status == FACE_PROFILE_PENDING_VERIFICATION
        dong_x = s.query(FaceVerification).filter(FaceVerification.user_id == x.id).one()
        assert dong_x.reason == "DUPLICATE" and dong_x.matched_user_id == y.id
        assert s.query(FaceVerification).filter(FaceVerification.user_id == y.id).first() is None
        assert s.query(AuditLog).filter(AuditLog.action == "FACE_DUPLICATE_FLAG", AuditLog.target_id == x.id).count() == 1


def test_khong_huy_dang_ky_sau_khi_da_check_in_hoac_dang_cho_xac_minh(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """B3: đã check-in (có nguồn) hoặc đang chờ xác minh -> 409, đăng ký và bản ghi giữ nguyên.
    Chưa check-in (bản ghi chưa có nguồn) -> hủy được như cũ."""
    organizer = tao_user(session_test, "org.b3@dau.edu.vn", "Quản Lý B3", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    da_vao = tao_user(session_test, "davao.b3@dau.edu.vn", "Đã Vào")
    dang_cho = tao_user(session_test, "dangcho.b3@dau.edu.vn", "Đang Chờ")
    chua_vao = tao_user(session_test, "chuavao.b3@dau.edu.vn", "Chưa Vào")
    evt, sess = setup_su_kien_va_phien(session_test, organizer)
    with session_test() as s:  # hạn đăng ký = giờ kết thúc (nhận người đến muộn) -> còn được hủy theo hạn
        e = s.get(Event, evt.id)
        e.registration_deadline = e.ends_at
        s.commit()
    _, rec = dang_ky_nguoi_dung(session_test, evt.id, sess.id, da_vao)
    dang_ky_nguoi_dung(session_test, evt.id, sess.id, dang_cho)
    dang_ky_nguoi_dung(session_test, evt.id, sess.id, chua_vao)
    with session_test() as s:
        r = s.get(AttendanceRecord, rec.id)
        r.status = ATTENDANCE_STATUS_PRESENT
        r.source = ATTENDANCE_SOURCE_FACE
        r.recorded_at = utcnow()
        s.add(IdentityVerification(session_id=sess.id, participant_id=dang_cho.id, similarity=0.9,
                                   status=IDENTITY_VERIFICATION_STATUS_PENDING, created_at=utcnow()))
        s.commit()

    for nguoi in (da_vao, dang_cho):
        res = client.delete(f"/api/events/{evt.id}/registrations/me", headers={"Authorization": f"Bearer {dang_nhap(client, nguoi.email)}"})
        assert res.status_code == 409 and "đã check-in" in res.json()["message"], nguoi.email
        client.cookies.clear()
    res = client.delete(f"/api/events/{evt.id}/registrations/me", headers={"Authorization": f"Bearer {dang_nhap(client, chua_vao.email)}"})
    assert res.status_code == 204, res.text

    with session_test() as s:
        con = {r.participant_id for r in s.query(Registration).filter(Registration.event_id == evt.id)}
        assert con == {da_vao.id, dang_cho.id}
        assert s.get(AttendanceRecord, rec.id).source == ATTENDANCE_SOURCE_FACE


# ===========================================================================
# Sửa lỗi 01/11/2026 (B10): lượt chờ xác minh bị kẹt, sửa giờ khi đã có phiên
# ===========================================================================

def test_check_in_thu_cong_nguoi_dang_cho_xac_minh_thi_roi_khung_cho(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Đường màn hình MH-23: GET khung "Chờ xác minh" -> check-in thủ công người đang chờ -> GET lại: người đó rời
    khung (không treo tên), người chờ khác vẫn còn."""
    organizer = tao_user(session_test, "org.b10@dau.edu.vn", "Quản Lý B10", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    a = tao_user(session_test, "a.b10@dau.edu.vn", "Người A")
    b = tao_user(session_test, "b.b10@dau.edu.vn", "Người B")
    evt, sess = setup_su_kien_va_phien(session_test, organizer)
    for nguoi in (a, b):
        gan_ho_so(session_test, nguoi.id, status=FACE_PROFILE_PENDING_VERIFICATION)
        dang_ky_nguoi_dung(session_test, evt.id, sess.id, nguoi)
        with session_test() as s:
            s.add(IdentityVerification(session_id=sess.id, participant_id=nguoi.id, similarity=0.9,
                                       status=IDENTITY_VERIFICATION_STATUS_PENDING, created_at=utcnow()))
            s.commit()
    h = {"Authorization": f"Bearer {dang_nhap(client, organizer.email)}"}

    truoc = client.get(f"/api/sessions/{sess.id}/verifications", headers=h).json()
    assert {v["fullName"] for v in truoc} == {"Người A", "Người B"}
    res = client.post(
        f"/api/sessions/{sess.id}/attendance/manual", headers=h,
        json={"participantId": a.id, "manualReason": MANUAL_REASON_MANUAL_CHOICE, "reasonNote": "Nhận mặt tại bàn"},
    )
    assert res.status_code in (200, 201), res.text
    sau = client.get(f"/api/sessions/{sess.id}/verifications", headers=h).json()
    assert [v["fullName"] for v in sau] == ["Người B"]


def test_da_co_phien_khoa_gio_bat_dau_gio_ket_thuc_chi_keo_dai(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """B10: sự kiện đã mở phiên — đổi giờ bắt đầu hoặc kéo giờ kết thúc sớm hơn -> 400 gắn đúng ô; kéo dài -> 200."""
    organizer = tao_user(session_test, "org.b10b@dau.edu.vn", "Quản Lý B10b", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    evt, _ = setup_su_kien_va_phien(session_test, organizer)
    h = {"Authorization": f"Bearer {dang_nhap(client, organizer.email)}"}
    ct = client.get(f"/api/events/{evt.id}", headers=h).json()
    goc = {
        "name": ct["name"], "description": ct["description"], "startsAt": ct["startsAt"], "endsAt": ct["endsAt"],
        "venueName": ct["venueName"], "venueType": ct["venueType"], "capacity": ct["capacity"],
        "registrationDeadline": ct["registrationDeadline"], "audience": ct["audience"],
    }
    ket_thuc = utcnow() + timedelta(hours=2)
    sua = lambda **v: client.patch(  # noqa: E731
        f"/api/events/{evt.id}", headers=h, json={"values": {**goc, **v}, "reason": "Sự kiện trễ giờ"}
    )
    doi_bat_dau = sua(startsAt=(utcnow() - timedelta(hours=2)).isoformat())
    assert doi_bat_dau.status_code == 400 and "startsAt" in doi_bat_dau.json()["details"]
    som_hon = sua(endsAt=(ket_thuc - timedelta(minutes=30)).isoformat())
    assert som_hon.status_code == 400 and "endsAt" in som_hon.json()["details"]
    keo_dai = sua(endsAt=(ket_thuc + timedelta(minutes=30)).isoformat())
    assert keo_dai.status_code == 200, keo_dai.text
