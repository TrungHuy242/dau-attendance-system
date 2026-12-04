"""Kiểm thử Chức năng 12 — Nhận diện tại sự kiện (POST /sessions/{id}/recognize, BR-12..BR-16, BR-36)."""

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
    ISSUE_BLURRY,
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
from app.models.event import AUDIENCE_PUBLIC, VENUE_TYPE_INDOOR, Event
from app.models.face_profile import (
    CHALLENGE_PURPOSE_CHECKIN,
    CHALLENGE_PURPOSE_ENROLL,
    FACE_PROFILE_ACTIVE,
    FACE_PROFILE_DISABLED,
    FACE_PROFILE_PENDING_VERIFICATION,
    FaceChallenge,
    FaceProfile,
)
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
    MANUAL_REASON_MANUAL_CHOICE,
    AttendanceRecord,
    CheckinSession,
    SESSION_STATUS_CLOSED,
    SESSION_STATUS_OPEN,
)
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User


class FakeFaceEngine(BaseFaceEngine):
    """Fake FaceEngine phục vụ kiểm thử đơn vị và tích hợp, không cần tải mô hình ONNX."""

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
    """Fake LivenessEngine phục vụ kiểm thử, mô phỏng kết quả đo từng khung hình."""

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
    """Tạo người dùng mẫu phục vụ test."""
    with session_test() as s:
        user = User(
            email=email,
            full_name=full_name,
            organization=organization,
            student_code=student_code,
            hashed_password=hash_password("123456"),
            roles=roles or [ROLE_PARTICIPANT],
            email_verified=email_verified,
            must_change_password=False,
            is_active=True,
            token_version=1,
        )
        s.add(user)
        s.commit()
        s.refresh(user)
        return user


def dang_nhap_lay_token(client: TestClient, email: str = "sv@dau.edu.vn", password: str = "123456") -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["accessToken"]


def sample_image_base64() -> str:
    img = np.zeros((100, 100, 3), dtype=np.uint8)
    _, buf = cv2.imencode(".jpg", img)
    return f"data:image/jpeg;base64,{base64.b64encode(buf).decode('ascii')}"


def tao_vector(dim_idx: int = 0) -> np.ndarray:
    vec = np.zeros(128, dtype=np.float32)
    vec[dim_idx] = 1.0
    return vec


def tao_vector_giong(goc_vec: np.ndarray, target_sim: float) -> np.ndarray:
    """Tạo vector chuẩn hóa có độ tương đồng cosine đúng bằng target_sim với goc_vec."""
    ortho = np.zeros_like(goc_vec)
    ortho[1] = 1.0
    ortho = ortho - np.dot(ortho, goc_vec) * goc_vec
    ortho = ortho / np.linalg.norm(ortho)
    sin_val = float(np.sqrt(max(0.0, 1.0 - target_sim**2)))
    vec = target_sim * goc_vec + sin_val * ortho
    return (vec / np.linalg.norm(vec)).astype(np.float32)


def gan_ho_so_khuon_mat(
    session_test: sessionmaker[Session],
    user_id: str,
    embedding: np.ndarray,
    status: str = FACE_PROFILE_ACTIVE,
) -> None:
    with session_test() as s:
        fp = FaceProfile(
            user_id=user_id,
            embedding=embedding.astype(np.float32).tobytes(),
            status=status,
            version=1,
            has_consent=True,
            updated_at=utcnow(),
        )
        s.add(fp)
        s.commit()


def setup_event_va_session(session_test: sessionmaker[Session]):
    """Helper thiết lập sự kiện và mở phiên check-in với 1 organizer và 2 participants."""
    organizer = tao_user(
        session_test,
        email="org@dau.edu.vn",
        full_name="Lê Văn Tổ Chức",
        roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER],
    )
    part_a = tao_user(
        session_test,
        email="part_a@dau.edu.vn",
        full_name="Trần Văn An",
        student_code="20T1020002",
        organization="Khoa CNTT",
    )
    part_b = tao_user(
        session_test,
        email="part_b@dau.edu.vn",
        full_name="Nguyễn Thị Bình",
        student_code="20T1020003",
        organization="Khoa Kiến Trúc",
    )

    now = utcnow()
    with session_test() as s:
        evt = Event(
            code="EVENT-TEST",
            name="Sự kiện kiểm thử nhận diện",
            description="Mô tả sự kiện",
            organizer_id=organizer.id,
            starts_at=now - timedelta(hours=1),
            ends_at=now + timedelta(hours=3),
            registration_deadline=now - timedelta(minutes=30),
            venue_name="Hội trường lớn",
            venue_type=VENUE_TYPE_INDOOR,
            capacity=100,
            audience=AUDIENCE_PUBLIC,
            published_at=now - timedelta(hours=2),
            created_at=now,
        )
        s.add(evt)
        s.flush()

        reg_a = Registration(
            event_id=evt.id,
            participant_id=part_a.id,
            registered_at=now,
        )
        reg_b = Registration(
            event_id=evt.id,
            participant_id=part_b.id,
            registered_at=now,
        )
        s.add_all([reg_a, reg_b])

        sess = CheckinSession(
            event_id=evt.id,
            status=SESSION_STATUS_OPEN,
            opened_by_id=organizer.id,
            opened_by_name=organizer.full_name,
            opened_at=now,
        )
        s.add(sess)
        s.flush()

        rec_a = AttendanceRecord(
            session_id=sess.id,
            participant_id=part_a.id,
            status=ATTENDANCE_STATUS_ABSENT,
            has_corrections=False,
            identity_verified=False,
        )
        rec_b = AttendanceRecord(
            session_id=sess.id,
            participant_id=part_b.id,
            status=ATTENDANCE_STATUS_ABSENT,
            has_corrections=False,
            identity_verified=False,
        )
        s.add_all([rec_a, rec_b])
        s.commit()

        event_id = evt.id
        session_id = sess.id

    return organizer, part_a, part_b, event_id, session_id


def kiem_tra_khong_lo_thong_tin_nhay_cam(obj):
    """Đảm bảo participant chỉ có 3 trường, candidate chỉ có 2 trường (không email, studentCode, phone)."""
    if isinstance(obj, dict):
        p = obj.get("participant")
        if p:
            assert set(p.keys()) == {"id", "fullName", "organization"}
            for k in ("email", "studentCode", "mssv", "phone"):
                assert k not in p
        ch = obj.get("challenge")
        if ch and isinstance(ch, dict) and "candidate" in ch:
            cand = ch["candidate"]
            assert set(cand.keys()) == {"fullName", "organization"}
            for k in ("id", "email", "studentCode", "mssv", "phone"):
                assert k not in cand


# =============================================================================
# 1. Test đi đúng luồng màn hình (GET /events/{id} -> Pha 1 -> Pha 2 -> ACCEPTED -> GET attendance)
# =============================================================================
def test_flow_nhan_dien_chuan_man_hinh(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, part_b, event_id, session_id = setup_event_va_session(session_test)

    # Gán hồ sơ khuôn mặt cho part_a (vector chiều 0)
    emb_a = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a, status=FACE_PROFILE_ACTIVE)

    # Đăng nhập organizer
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Người quản lý GET /events/{id} -> lấy checkinSession.id từ phản hồi
    res_evt = client.get(f"/api/events/{event_id}", headers=headers)
    assert res_evt.status_code == 200
    evt_data = res_evt.json()
    assert evt_data["checkinSession"]["id"] == session_id

    # 2. Pha 1: camera chụp gửi lên (chưa có challengeId)
    fake_face_engine.custom_embedding = emb_a
    fake_liveness_engine.so_mat = 1
    fake_liveness_engine.do_nham_mat = 0.0
    fake_liveness_engine.goc_quay = 0.0
    fake_liveness_engine.tam_mat = (0.5, 0.5)

    img_b64 = sample_image_base64()
    res_p1 = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": img_b64},
    )
    assert res_p1.status_code == 200
    p1_data = res_p1.json()

    assert p1_data["outcome"] == "CHALLENGE_PENDING"
    assert p1_data["participant"] is None
    assert p1_data["record"] is None
    assert p1_data["verificationId"] is None
    assert p1_data["challenge"] is not None
    assert "candidate" in p1_data["challenge"]
    # Candidate chỉ có đúng 2 trường: fullName, organization
    assert set(p1_data["challenge"]["candidate"].keys()) == {"fullName", "organization"}
    assert p1_data["challenge"]["candidate"]["fullName"] == part_a.full_name

    challenge_id = p1_data["challenge"]["challengeId"]
    ch_type = p1_data["challenge"]["type"]

    # 3. Pha 2: mô phỏng vượt qua thử thách
    if ch_type == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.8
    elif ch_type == CHALLENGE_TURN_LEFT:
        fake_liveness_engine.goc_quay = 20.0
    elif ch_type == CHALLENGE_TURN_RIGHT:
        fake_liveness_engine.goc_quay = -20.0

    res_p2 = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": img_b64, "challengeId": challenge_id},
    )
    assert res_p2.status_code == 200
    p2_data = res_p2.json()

    assert p2_data["outcome"] == "ACCEPTED"
    assert p2_data["message"] == "Đã ghi nhận"
    assert p2_data["livenessPassed"] is True
    assert p2_data["challenge"] is None
    assert p2_data["verificationId"] is None
    assert p2_data["participant"] is not None
    # Participant có đúng 3 trường: id, fullName, organization
    assert set(p2_data["participant"].keys()) == {"id", "fullName", "organization"}
    assert p2_data["participant"]["id"] == part_a.id
    assert p2_data["record"] is not None
    assert p2_data["record"]["participantId"] == part_a.id
    assert p2_data["record"]["status"] == "PRESENT"
    assert p2_data["record"]["source"] == "FACE"

    kiem_tra_khong_lo_thong_tin_nhay_cam(p2_data)

    # 4. GET /sessions/{id}/attendance thấy người đó PRESENT, source = FACE
    res_att = client.get(f"/api/sessions/{session_id}/attendance", headers=headers)
    assert res_att.status_code == 200
    att_list = res_att.json()
    part_a_rec = next(r for r in att_list if r["participantId"] == part_a.id)
    assert part_a_rec["status"] == "PRESENT"
    assert part_a_rec["source"] == "FACE"
    assert part_a_rec["livenessPassed"] is True

    # 5. GET /sessions/{id} có stats.byFace = 1
    res_sess = client.get(f"/api/sessions/{session_id}", headers=headers)
    assert res_sess.status_code == 200
    sess_data = res_sess.json()
    assert sess_data["stats"]["byFace"] == 1
    assert sess_data["stats"]["present"] == 1


# =============================================================================
# 2. Danh tính chỉ từ máy chủ & hình dạng phản hồi
# =============================================================================
def test_danh_tinh_chi_tu_may_chu_va_hinh_dang_phan_hoi(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, part_b, event_id, session_id = setup_event_va_session(session_test)
    emb_a = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a, status=FACE_PROFILE_ACTIVE)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    fake_face_engine.custom_embedding = emb_a
    img_b64 = sample_image_base64()

    # Gửi kèm participantId của người khác trong body -> máy chủ phải bỏ qua
    res_p1 = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": img_b64, "participantId": part_b.id},
    )
    assert res_p1.status_code == 200
    p1 = res_p1.json()
    assert p1["outcome"] == "CHALLENGE_PENDING"
    # Candidate vẫn là part_a chứ không phải part_b!
    assert p1["challenge"]["candidate"]["fullName"] == part_a.full_name
    kiem_tra_khong_lo_thong_tin_nhay_cam(p1)


# =============================================================================
# 3. Pha 1: các kịch bản lỗi, biên độ, người ngoài sự kiện, đã check-in
# =============================================================================
def test_pha_1_multiple_faces(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}
    fake_liveness_engine.so_mat = 2

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["outcome"] == "MULTIPLE_FACES"
    assert data["participant"] is None
    assert data["record"] is None
    assert data["challenge"] is None


def test_pha_1_no_face_so_mat_0(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}
    fake_liveness_engine.so_mat = 0

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["outcome"] == "NO_FACE"
    assert data["message"] == "Không tìm thấy khuôn mặt trong khung hình."


def test_pha_1_tam_mat_ngoai_vung_giua(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}
    fake_liveness_engine.so_mat = 1
    fake_liveness_engine.tam_mat = (0.1, 0.1)  # Ngoài vùng 0.25..0.75

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["outcome"] == "NO_FACE"
    assert data["message"] == "Đứng vào giữa khung hình."


def test_pha_1_anh_tinh_nham_mat(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}
    fake_liveness_engine.so_mat = 1
    fake_liveness_engine.tam_mat = (0.5, 0.5)
    fake_liveness_engine.do_nham_mat = 0.5  # > 0.3

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["outcome"] == "NO_FACE"
    assert data["message"] == "Nhìn thẳng vào camera, mở mắt."


def test_pha_1_van_de_chat_luong_anh(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}
    fake_face_engine.next_issue = ISSUE_BLURRY

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["outcome"] == "NO_FACE"
    assert "bị mờ" in data["message"]


def test_pha_1_nguoi_ngoai_su_kien(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    # Người ngoài sự kiện có FaceProfile ACTIVE
    outsider = tao_user(session_test, email="outsider@dau.edu.vn", full_name="Người Ngoài")
    emb_outsider = tao_vector(10)
    gan_ho_so_khuon_mat(session_test, outsider.id, emb_outsider, status=FACE_PROFILE_ACTIVE)

    fake_face_engine.custom_embedding = emb_outsider

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200
    data = res.json()
    # B4 (01/11/2026): chỉ so trong danh sách đăng ký — người ngoài sự kiện, dù có hồ sơ ACTIVE giống hệt, chỉ
    # nhận câu chung "chưa nhận ra"; không có kết quả "chưa đăng ký", không lộ danh tính.
    assert data["outcome"] == "LOW_CONFIDENCE"
    assert data["message"] == "Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức."
    assert data["participant"] is None and data["record"] is None
    kiem_tra_khong_lo_thong_tin_nhay_cam(data)
    # Điểm tương đồng chỉ tính trong danh sách: KHÔNG phải độ giống ~1.0 với người ngoài.
    assert data["similarityScore"] is None or data["similarityScore"] < 0.9


def test_pha_1_nguoi_la_hoan_toan(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    # Vector chiều 50, không ai có vector gần với vector này
    emb_stranger = tao_vector(50)
    fake_face_engine.custom_embedding = emb_stranger

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["outcome"] == "LOW_CONFIDENCE"
    assert data["message"] == "Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức."
    assert data["participant"] is None


def test_pha_1_hai_nguoi_giong_nhau_duoi_margin(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, part_b, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    # Query vector là vector 0
    query_emb = tao_vector(0)
    # Ứng viên 1 có độ giống 0.85
    emb_a = tao_vector_giong(query_emb, 0.85)
    # Ứng viên 2 có độ giống 0.83 (cách nhau 0.02 < FACE_MATCH_MARGIN = 0.05)
    emb_b = tao_vector_giong(query_emb, 0.83)

    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a, status=FACE_PROFILE_ACTIVE)
    gan_ho_so_khuon_mat(session_test, part_b.id, emb_b, status=FACE_PROFILE_ACTIVE)

    fake_face_engine.custom_embedding = query_emb

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["outcome"] == "LOW_CONFIDENCE"
    assert data["message"] == "Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức."


def test_pha_1_nguoi_disabled_khong_bao_gio_nhan_ra(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    # Hồ sơ DISABLED
    emb_a = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a, status=FACE_PROFILE_DISABLED)
    fake_face_engine.custom_embedding = emb_a

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200
    data = res.json()
    # Bị bỏ qua hoàn toàn, trở thành LOW_CONFIDENCE
    assert data["outcome"] == "LOW_CONFIDENCE"


def test_pha_1_nguoi_da_checkin_already_recorded(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    emb_a = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a, status=FACE_PROFILE_ACTIVE)

    # Đánh dấu người này đã check-in thủ công
    with session_test() as s:
        rec = s.query(AttendanceRecord).filter(
            AttendanceRecord.session_id == session_id,
            AttendanceRecord.participant_id == part_a.id,
        ).first()
        rec.status = ATTENDANCE_STATUS_PRESENT
        rec.source = ATTENDANCE_SOURCE_MANUAL
        rec.recorded_at = utcnow()
        s.commit()

    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}
    fake_face_engine.custom_embedding = emb_a

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["outcome"] == "ALREADY_RECORDED"
    assert "Đã check-in lúc" in data["message"]
    assert data["participant"] is not None
    assert data["participant"]["id"] == part_a.id
    assert data["record"] is not None
    assert data["challenge"] is None

    # Không sinh dòng face_challenges mới
    with session_test() as s:
        challenges_count = s.query(FaceChallenge).count()
        assert challenges_count == 0


def test_pha_1_khong_bao_gio_tao_ban_ghi(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    emb_a = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a, status=FACE_PROFILE_ACTIVE)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    fake_face_engine.custom_embedding = emb_a
    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200
    assert res.json()["outcome"] == "CHALLENGE_PENDING"

    # Kiểm tra database: bản ghi vẫn ABSENT, source là null
    with session_test() as s:
        rec = s.query(AttendanceRecord).filter(
            AttendanceRecord.session_id == session_id,
            AttendanceRecord.participant_id == part_a.id,
        ).first()
        assert rec.status == ATTENDANCE_STATUS_ABSENT
        assert rec.source is None


# =============================================================================
# 4. Pha 2: Thử thách (422, hết hạn, đổi người, khung nhòe, check-in thủ công)
# =============================================================================
def test_pha_2_thu_thach_phien_khac_422(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    # Tạo challenge thuộc session_id khác
    with session_test() as s:
        evt2 = Event(
            code="EVENT-TEST-2",
            name="Sự kiện khác",
            description="",
            organizer_id=organizer.id,
            starts_at=utcnow() - timedelta(hours=1),
            ends_at=utcnow() + timedelta(hours=3),
            registration_deadline=utcnow() - timedelta(minutes=30),
            venue_name="Hội trường 2",
            venue_type=VENUE_TYPE_INDOOR,
            capacity=50,
            audience=AUDIENCE_PUBLIC,
            published_at=utcnow() - timedelta(hours=2),
            created_at=utcnow(),
        )
        s.add(evt2)
        s.flush()
        other_sess = CheckinSession(
            event_id=evt2.id,
            status=SESSION_STATUS_OPEN,
            opened_by_id=organizer.id,
            opened_by_name=organizer.full_name,
            opened_at=utcnow(),
        )
        s.add(other_sess)
        s.flush()
        fc = FaceChallenge(
            purpose=CHALLENGE_PURPOSE_CHECKIN,
            session_id=other_sess.id,
            user_id=part_a.id,
            type=CHALLENGE_BLINK,
            expires_at=utcnow() + timedelta(seconds=10),
        )
        s.add(fc)
        s.commit()
        ch_id = fc.id

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64(), "challengeId": ch_id},
    )
    assert res.status_code == 422


def test_pha_2_thu_thach_enroll_422(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    with session_test() as s:
        fc = FaceChallenge(
            purpose=CHALLENGE_PURPOSE_ENROLL,
            session_id=session_id,
            user_id=part_a.id,
            type=CHALLENGE_BLINK,
            expires_at=utcnow() + timedelta(seconds=10),
        )
        s.add(fc)
        s.commit()
        ch_id = fc.id

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64(), "challengeId": ch_id},
    )
    assert res.status_code == 422


def test_pha_2_dung_lai_thu_thach_422(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    with session_test() as s:
        fc = FaceChallenge(
            purpose=CHALLENGE_PURPOSE_CHECKIN,
            session_id=session_id,
            user_id=part_a.id,
            type=CHALLENGE_BLINK,
            used_at=utcnow(),  # Đã dùng
            expires_at=utcnow() + timedelta(seconds=10),
        )
        s.add(fc)
        s.commit()
        ch_id = fc.id

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64(), "challengeId": ch_id},
    )
    assert res.status_code == 422


def test_pha_2_het_han_liveness_failed(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    with session_test() as s:
        fc = FaceChallenge(
            purpose=CHALLENGE_PURPOSE_CHECKIN,
            session_id=session_id,
            user_id=part_a.id,
            type=CHALLENGE_BLINK,
            expires_at=utcnow() - timedelta(seconds=1),  # Quá hạn
        )
        s.add(fc)
        s.commit()
        ch_id = fc.id

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64(), "challengeId": ch_id},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["outcome"] == "LIVENESS_FAILED"
    assert data["message"] == "Hết thời gian thử thách."
    assert data["livenessPassed"] is False


def test_pha_2_doi_nguoi_giua_chung_liveness_failed(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    emb_a = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a, status=FACE_PROFILE_ACTIVE)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    with session_test() as s:
        fc = FaceChallenge(
            purpose=CHALLENGE_PURPOSE_CHECKIN,
            session_id=session_id,
            user_id=part_a.id,
            type=CHALLENGE_BLINK,
            expires_at=utcnow() + timedelta(seconds=10),
        )
        s.add(fc)
        s.commit()
        ch_id = fc.id

    # Đổi người: vector khác hoàn toàn
    fake_face_engine.custom_embedding = tao_vector(10)
    fake_liveness_engine.do_nham_mat = 0.8

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64(), "challengeId": ch_id},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["outcome"] == "LIVENESS_FAILED"
    assert data["message"] == "Khuôn mặt không còn là người vừa được nhận ra."


def test_pha_2_khung_nhoe_van_challenge_pending(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    emb_a = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a, status=FACE_PROFILE_ACTIVE)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    with session_test() as s:
        fc = FaceChallenge(
            purpose=CHALLENGE_PURPOSE_CHECKIN,
            session_id=session_id,
            user_id=part_a.id,
            type=CHALLENGE_BLINK,
            expires_at=utcnow() + timedelta(seconds=10),
        )
        s.add(fc)
        s.commit()
        ch_id = fc.id

    # Khung bị nhòe
    fake_face_engine.custom_embedding = emb_a
    fake_face_engine.next_issue = ISSUE_BLURRY

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64(), "challengeId": ch_id},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["outcome"] == "CHALLENGE_PENDING"
    assert data["challenge"]["challengeId"] == ch_id

    # Khung tiếp theo rõ nét và đạt thử thách -> ACCEPTED
    fake_face_engine.next_issue = None
    fake_liveness_engine.do_nham_mat = 0.8

    res2 = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64(), "challengeId": ch_id},
    )
    assert res2.status_code == 200
    assert res2.json()["outcome"] == "ACCEPTED"


def test_pha_2_dat_khi_quan_ly_vua_checkin_thu_cong(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    emb_a = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a, status=FACE_PROFILE_ACTIVE)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    with session_test() as s:
        fc = FaceChallenge(
            purpose=CHALLENGE_PURPOSE_CHECKIN,
            session_id=session_id,
            user_id=part_a.id,
            type=CHALLENGE_BLINK,
            expires_at=utcnow() + timedelta(seconds=10),
        )
        s.add(fc)
        # Giữa lúc đang thử thách, người quản lý điểm danh thủ công cho part_a
        rec = s.query(AttendanceRecord).filter(
            AttendanceRecord.session_id == session_id,
            AttendanceRecord.participant_id == part_a.id,
        ).first()
        rec.status = ATTENDANCE_STATUS_PRESENT
        rec.source = ATTENDANCE_SOURCE_MANUAL
        rec.manual_reason = MANUAL_REASON_MANUAL_CHOICE
        rec.reason_note = "Quản lý check-in trước"
        rec.recorded_at = utcnow()
        s.commit()
        ch_id = fc.id

    fake_face_engine.custom_embedding = emb_a
    fake_liveness_engine.do_nham_mat = 0.8

    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64(), "challengeId": ch_id},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["outcome"] == "ALREADY_RECORDED"
    assert data["record"]["source"] == ATTENDANCE_SOURCE_MANUAL  # Không bị ghi đè thành FACE!


# =============================================================================
# 5. NEEDS_VERIFICATION: hồ sơ PENDING_VERIFICATION & GET /verifications
# =============================================================================
def test_needs_verification_va_dung_lai_luot_cho(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    # Hồ sơ của part_a là PENDING_VERIFICATION (BR-36)
    emb_a = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a, status=FACE_PROFILE_PENDING_VERIFICATION)
    fake_face_engine.custom_embedding = emb_a

    # Pha 1
    res_p1 = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res_p1.status_code == 200
    ch_id = res_p1.json()["challenge"]["challengeId"]
    ch_type = res_p1.json()["challenge"]["type"]

    # Pha 2: đạt thử thách
    if ch_type == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.8
    elif ch_type == CHALLENGE_TURN_LEFT:
        fake_liveness_engine.goc_quay = 20.0
    elif ch_type == CHALLENGE_TURN_RIGHT:
        fake_liveness_engine.goc_quay = -20.0

    res_p2 = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64(), "challengeId": ch_id},
    )
    assert res_p2.status_code == 200
    p2 = res_p2.json()
    assert p2["outcome"] == "NEEDS_VERIFICATION"
    assert p2["message"] == f"Chào {part_a.full_name} — mời gặp ban tổ chức để xác nhận"
    assert p2["livenessPassed"] is True
    assert p2["record"] is None  # Không tạo bản ghi điểm danh
    assert p2["verificationId"] is not None
    v_id = p2["verificationId"]

    # Kiểm tra database: attendance_records vẫn là ABSENT và source là None
    with session_test() as s:
        rec = s.query(AttendanceRecord).filter(
            AttendanceRecord.session_id == session_id,
            AttendanceRecord.participant_id == part_a.id,
        ).first()
        assert rec.status == ATTENDANCE_STATUS_ABSENT
        assert rec.source is None

        # Có đúng 1 dòng identity_verifications
        iv_count = s.query(IdentityVerification).filter(
            IdentityVerification.session_id == session_id,
            IdentityVerification.participant_id == part_a.id,
        ).count()
        assert iv_count == 1

    # Người đó đứng lại trước camera lần 2 -> qua pha 1, pha 2
    fake_liveness_engine.do_nham_mat = 0.0
    fake_liveness_engine.goc_quay = 0.0
    res_again_p1 = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64()},
    )
    assert res_again_p1.status_code == 200
    ch2_id = res_again_p1.json()["challenge"]["challengeId"]
    ch2_type = res_again_p1.json()["challenge"]["type"]

    if ch2_type == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.8
    elif ch2_type == CHALLENGE_TURN_LEFT:
        fake_liveness_engine.goc_quay = 20.0
    elif ch2_type == CHALLENGE_TURN_RIGHT:
        fake_liveness_engine.goc_quay = -20.0

    res_again_p2 = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64(), "challengeId": ch2_id},
    )
    assert res_again_p2.status_code == 200
    # DÙNG LẠI CÙNG verificationId, không sinh thêm dòng mới
    assert res_again_p2.json()["verificationId"] == v_id
    with session_test() as s:
        assert s.query(IdentityVerification).count() == 1

    # Kiểm tra GET /api/sessions/{id}/verifications có đúng 6 trường strict
    res_veri = client.get(f"/api/sessions/{session_id}/verifications", headers=headers)
    assert res_veri.status_code == 200
    veri_list = res_veri.json()
    assert len(veri_list) == 1
    veri_item = veri_list[0]
    assert set(veri_item.keys()) == {"id", "sessionId", "fullName", "organization", "createdAt", "status"}
    assert veri_item["id"] == v_id
    assert veri_item["fullName"] == part_a.full_name
    kiem_tra_khong_lo_thong_tin_nhay_cam(veri_list)


# =============================================================================
# 6. Kiểm tra xử lý song song (Concurrency)
# =============================================================================
def test_concurrency_4_khung_song_song(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    emb_a = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a, status=FACE_PROFILE_ACTIVE)
    token = dang_nhap_lay_token(client, email=organizer.email)
    headers = {"Authorization": f"Bearer {token}"}

    with session_test() as s:
        fc = FaceChallenge(
            purpose=CHALLENGE_PURPOSE_CHECKIN,
            session_id=session_id,
            user_id=part_a.id,
            type=CHALLENGE_BLINK,
            expires_at=utcnow() + timedelta(seconds=10),
        )
        s.add(fc)
        s.commit()
        ch_id = fc.id

    fake_face_engine.custom_embedding = emb_a
    fake_liveness_engine.do_nham_mat = 0.8
    img_b64 = sample_image_base64()

    def _gui():
        c = TestClient(ung_dung)
        return c.post(
            f"/api/sessions/{session_id}/recognize",
            headers=headers,
            json={"imageBase64": img_b64, "challengeId": ch_id},
        )

    with ThreadPoolExecutor(max_workers=4) as executor:
        futures = [executor.submit(_gui) for _ in range(4)]
        responses = [f.result() for f in futures]

    accepted_count = sum(1 for r in responses if r.status_code == 200 and r.json().get("outcome") == "ACCEPTED")
    assert accepted_count == 1, f"Kỳ vọng đúng 1 ACCEPTED, nhận được {accepted_count}!"

    # Đúng 1 bản ghi trong DB
    with session_test() as s:
        rec = s.query(AttendanceRecord).filter(
            AttendanceRecord.session_id == session_id,
            AttendanceRecord.participant_id == part_a.id,
        ).first()
        assert rec.status == ATTENDANCE_STATUS_PRESENT
        assert rec.source == ATTENDANCE_SOURCE_FACE


# =============================================================================
# 7. Phiên CLOSED & Kiểm tra quyền hạn
# =============================================================================
def test_quyen_va_phien_closed(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
):
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)

    # 1. Admin gọi -> 403
    admin = tao_user(session_test, email="admin@dau.edu.vn", full_name="Admin", roles=[ROLE_ADMIN])
    token_admin = dang_nhap_lay_token(client, email=admin.email)
    res_admin = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers={"Authorization": f"Bearer {token_admin}"},
        json={"imageBase64": sample_image_base64()},
    )
    assert res_admin.status_code == 403

    # 2. Organizer khác gọi -> 403
    other_org = tao_user(
        session_test,
        email="other_org@dau.edu.vn",
        full_name="Quản lý khác",
        roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER],
    )
    token_other = dang_nhap_lay_token(client, email=other_org.email)
    res_other = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers={"Authorization": f"Bearer {token_other}"},
        json={"imageBase64": sample_image_base64()},
    )
    assert res_other.status_code == 403

    # 3. Organizer chủ sự kiện gọi khi phiên CLOSED -> 409 SESSION_CLOSED
    token_org = dang_nhap_lay_token(client, email=organizer.email)
    with session_test() as s:
        sess = s.query(CheckinSession).filter(CheckinSession.id == session_id).first()
        sess.status = SESSION_STATUS_CLOSED
        s.commit()

    res_closed = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers={"Authorization": f"Bearer {token_org}"},
        json={"imageBase64": sample_image_base64()},
    )
    assert res_closed.status_code == 409
    assert res_closed.json()["code"] == "SESSION_CLOSED"
    assert res_closed.json()["message"] == "Phiên check-in đã đóng, không ghi nhận thêm được."


# =========================================================================
# HỒI QUY sau đánh giá chức năng 12
# =========================================================================
def _mo_thu_thach_nhan_dien(client: TestClient, headers: dict, session_id: str) -> dict:
    return client.post(
        f"/api/sessions/{session_id}/recognize", headers=headers, json={"imageBase64": sample_image_base64()}
    ).json()


def _lam_dung_dong_tac(fake_liveness_engine: "FakeLivenessEngine", loai: str) -> None:
    if loai == "BLINK":
        fake_liveness_engine.do_nham_mat = 0.9
    elif loai == "TURN_LEFT":
        fake_liveness_engine.goc_quay = 30.0
    else:
        fake_liveness_engine.goc_quay = -30.0


def test_diem_tuong_dong_khong_bao_gio_am(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Người khác hẳn đứng vào giữa thử thách cho cosine âm; phản hồi vẫn phải có similarityScore trong [0, 1]
    (frontend kiểm 0..1 — điểm âm làm phản hồi LIVENESS_FAILED bị coi là sai định dạng)."""
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    gan_ho_so_khuon_mat(session_test, part_a.id, tao_vector(0))
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, organizer.email)}"}

    fake_face_engine.custom_embedding = tao_vector(0)
    p1 = _mo_thu_thach_nhan_dien(client, h, session_id)
    fake_face_engine.custom_embedding = -tao_vector(0)
    p2 = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=h,
        json={"imageBase64": sample_image_base64(), "challengeId": p1["challenge"]["challengeId"]},
    ).json()
    assert p2["outcome"] == "LIVENESS_FAILED"
    assert p2["similarityScore"] is None or 0.0 <= p2["similarityScore"] <= 1.0


def test_so_cau_truy_van_khong_tang_theo_so_ho_so(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Đặc trưng khai báo deferred(): không undefer thì mỗi hồ sơ tốn thêm một câu (N+1) ở 3 khung/giây.
    Số câu truy vấn của một khung phải như nhau khi người ngoài sự kiện có hồ sơ tăng từ 2 lên 20."""
    from sqlalchemy import event
    from sqlalchemy.engine import Engine

    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    gan_ho_so_khuon_mat(session_test, part_a.id, tao_vector(0))
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, organizer.email)}"}
    fake_face_engine.custom_embedding = tao_vector(120)  # người lạ -> đi cả nhánh so với người ngoài sự kiện

    def them_nguoi_ngoai(tu: int, den: int) -> None:
        for i in range(tu, den):
            u = tao_user(session_test, email=f"ngoai{i}@vi-du.test", full_name=f"Người Ngoài {i}")
            gan_ho_so_khuon_mat(session_test, u.id, tao_vector(10 + i))

    def dem_mot_khung() -> int:
        dem = {"n": 0}

        def _dem(*_a: object, **_k: object) -> None:
            dem["n"] += 1

        event.listen(Engine, "before_cursor_execute", _dem)
        try:
            assert _mo_thu_thach_nhan_dien(client, h, session_id)["outcome"] == "LOW_CONFIDENCE"
        finally:
            event.remove(Engine, "before_cursor_execute", _dem)
        return dem["n"]

    them_nguoi_ngoai(0, 2)
    it = dem_mot_khung()
    them_nguoi_ngoai(2, 20)
    nhieu = dem_mot_khung()
    assert nhieu == it, f"2 hồ sơ: {it} câu, 20 hồ sơ: {nhieu} câu"


def test_ho_so_bi_vo_hieu_hoa_giua_thu_thach_khong_duoc_ghi_nhan(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Admin vô hiệu hóa hồ sơ trong 5 giây thử thách: pha 2 phải trượt, không có bản ghi FACE."""
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    gan_ho_so_khuon_mat(session_test, part_a.id, tao_vector(0))
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, organizer.email)}"}

    fake_face_engine.custom_embedding = tao_vector(0)
    p1 = _mo_thu_thach_nhan_dien(client, h, session_id)
    with session_test() as s:
        s.execute(text("UPDATE face_profiles SET status = 'DISABLED' WHERE user_id = :u"), {"u": part_a.id})
        s.commit()
    _lam_dung_dong_tac(fake_liveness_engine, p1["challenge"]["type"])
    p2 = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=h,
        json={"imageBase64": sample_image_base64(), "challengeId": p1["challenge"]["challengeId"]},
    ).json()
    assert p2["outcome"] == "LIVENESS_FAILED"
    assert "không còn hiệu lực" in p2["message"]
    with session_test() as s:
        nguon = s.execute(
            text("SELECT source FROM attendance_records WHERE session_id = :s AND participant_id = :u"),
            {"s": session_id, "u": part_a.id},
        ).scalar()
    assert nguon is None


def test_m7_chi_so_ho_so_cung_mo_hinh(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
    monkeypatch: pytest.MonkeyPatch,
):
    """M7: hồ sơ do MobileFaceNet tạo không được so khi máy chủ chạy SFace (khác không gian vector) -> LOW_CONFIDENCE,
    dù vector trùng khít. Máy chủ chuyển sang MobileFaceNet thì chính hồ sơ đó nhận ra được, với ngưỡng riêng."""
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    headers = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=organizer.email)}"}
    emb_a = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a)
    with session_test() as s:
        s.query(FaceProfile).filter(FaceProfile.user_id == part_a.id).update({"embedding_model": "MOBILEFACENET"})
        s.commit()
    fake_face_engine.custom_embedding = emb_a
    fake_liveness_engine.so_mat = 1
    fake_liveness_engine.tam_mat = (0.5, 0.5)

    def gui() -> dict:
        res = client.post(f"/api/sessions/{session_id}/recognize", headers=headers, json={"imageBase64": sample_image_base64()})
        assert res.status_code == 200
        return res.json()

    assert gui()["outcome"] == "LOW_CONFIDENCE"

    fake_face_engine.ten_mo_hinh = "MOBILEFACENET"
    monkeypatch.setattr(settings, "FACE_RECOGNIZER", "MOBILEFACENET")
    # Độ giống 0,33: dưới ngưỡng SFace 0,363 nhưng trên ngưỡng MobileFaceNet 0,315 -> chỉ qua nếu dùng ngưỡng riêng.
    fake_face_engine.custom_embedding = tao_vector_giong(emb_a, 0.33)
    assert gui()["outcome"] == "CHALLENGE_PENDING"


def test_tep_do_ghi_diem_cua_chinh_khung_khi_da_check_in(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path,
):
    """ALREADY_RECORDED: JSON vẫn trả điểm của lần check-in đầu (0,9) và KHÔNG có trường diemKhung; tệp đo ghi điểm của
    chính khung này (0,5) để bảng ngưỡng không lặp lại một con số."""
    import csv as _csv

    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(tmp_path))
    organizer, part_a, _, _, session_id = setup_event_va_session(session_test)
    emb_a = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb_a)
    with session_test() as s:
        rec = s.query(AttendanceRecord).filter(
            AttendanceRecord.session_id == session_id, AttendanceRecord.participant_id == part_a.id
        ).one()
        rec.status = ATTENDANCE_STATUS_PRESENT
        rec.source = ATTENDANCE_SOURCE_MANUAL
        rec.recorded_at = utcnow()
        rec.similarity_score = 0.9
        s.commit()
    fake_face_engine.custom_embedding = tao_vector_giong(emb_a, 0.5)
    headers = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=organizer.email)}"}
    data = client.post(f"/api/sessions/{session_id}/recognize", headers=headers,
                       json={"imageBase64": sample_image_base64()}).json()
    assert data["outcome"] == "ALREADY_RECORDED"
    assert data["similarityScore"] == pytest.approx(0.9)
    assert "diemKhung" not in data and "diem_khung" not in data
    (tep,) = list(tmp_path.glob("do_*.csv"))
    with open(tep, encoding="utf-8", newline="") as f:
        dong = list(_csv.reader(f))
    assert float(dong[1][8]) == pytest.approx(0.5, abs=1e-3)
