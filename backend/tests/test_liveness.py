"""Kiểm thử Chức năng 11 — Thử thách chống giả mạo, chụp trực tiếp khi gửi khuôn mặt (BR-25)."""

import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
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
    ISSUE_MULTIPLE_FACES,
    ISSUE_NO_FACE,
    KetQuaPhanTich,
    get_face_engine,
)
from app.ai.liveness import (
    BaseLivenessEngine,
    CHALLENGE_BLINK,
    CHALLENGE_TURN_LEFT,
    CHALLENGE_TURN_RIGHT,
    KQ_CHO,
    KQ_DAT,
    KetQuaDo,
    LivenessEngine,
    cham_thu_thach,
    get_liveness_engine,
)
from app.core.config import settings
from app.core.security import hash_password
from app.core.time import utcnow
from app.main import app as ung_dung
from app.models.face_profile import (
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
)
from app.models.user import ROLE_ADMIN, ROLE_PARTICIPANT, User


class FakeFaceEngine(BaseFaceEngine):
    """Fake FaceEngine phục vụ kiểm thử đơn vị và tích hợp, không cần tải mô hình ONNX."""

    def __init__(self) -> None:
        self.next_issue: Optional[str] = None
        vec = np.ones(128, dtype=np.float32)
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

    def do(self, anh: np.ndarray) -> KetQuaDo:
        return KetQuaDo(
            so_mat=self.so_mat,
            do_nham_mat=self.do_nham_mat,
            goc_quay=self.goc_quay,
        )


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    """Dọn dẹp DB trước và sau mỗi test."""
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(
                text("TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, face_verifications, face_consents, face_profiles, attendance_changes, attendance_records, checkin_sessions, registrations, events, users CASCADE")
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
) -> User:
    """Tạo người dùng mẫu phục vụ test."""
    with session_test() as s:
        user = User(
            email=email,
            hashed_password=hash_password("123456"),
            full_name=full_name,
            organization=organization,
            roles=roles or [ROLE_PARTICIPANT],
            email_verified=email_verified,
            must_change_password=False,
            is_active=True,
        )
        s.add(user)
        s.commit()
        s.refresh(user)
        return user


def dang_nhap_lay_token(client: TestClient, email: str, password: str = "123456") -> str:
    """Đăng nhập và lấy accessToken."""
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["accessToken"]


def tao_anh_hop_le_base64() -> str:
    """Tạo một chuỗi data URL base64 JPEG chuẩn 100x100."""
    img = np.full((100, 100, 3), 128, dtype=np.uint8)
    _, buf = cv2.imencode(".jpg", img)
    b64 = base64.b64encode(buf.tobytes()).decode("ascii")
    return f"data:image/jpeg;base64,{b64}"


# =========================================================================
# Các bài kiểm thử chính
# =========================================================================


def test_screen_flow_direct_enroll_success(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Bắt buộc test đi đúng đường màn hình:
    GET /me/face-profile (NOT_ENROLLED)
    -> Pha 1: POST /me/face-profile/liveness -> lấy challenge.challengeId
    -> Pha 2: POST /me/face-profile/liveness (khung đầu chưa làm -> CHALLENGE_PENDING, khung sau đạt -> PASSED) -> lấy livenessToken
    -> POST /me/face-profile kèm vé -> GET /me/face-profile thấy ACTIVE.
    """
    user = tao_user(session_test, email="p1@dau.edu.vn")
    token = dang_nhap_lay_token(client, user.email)
    headers = {"Authorization": f"Bearer {token}"}
    anh_b64 = tao_anh_hop_le_base64()

    # 1. Ban đầu: NOT_ENROLLED
    res_get_init = client.get("/api/me/face-profile", headers=headers)
    assert res_get_init.status_code == 200
    assert res_get_init.json()["status"] == "NOT_ENROLLED"
    assert res_get_init.json()["version"] == 0

    # 2. Pha 1: mở thử thách
    fake_liveness_engine.so_mat = 1
    res_p1 = client.post("/api/me/face-profile/liveness", headers=headers, json={"imageBase64": anh_b64})
    assert res_p1.status_code == 200
    data_p1 = res_p1.json()
    assert data_p1["outcome"] == "CHALLENGE_PENDING"
    assert data_p1["challenge"] is not None
    assert data_p1["livenessToken"] is None
    assert data_p1["latencyMs"] >= 0

    challenge = data_p1["challenge"]
    challenge_id = challenge["challengeId"]
    c_type = challenge["type"]
    assert c_type in ("BLINK", "TURN_LEFT", "TURN_RIGHT")
    assert challenge["candidate"]["fullName"] == user.full_name
    assert challenge["candidate"]["organization"] == user.organization

    # 3. Pha 2: Khung đầu chưa làm -> CHALLENGE_PENDING
    fake_liveness_engine.do_nham_mat = 0.0
    fake_liveness_engine.goc_quay = 0.0
    res_p2_waiting = client.post(
        "/api/me/face-profile/liveness",
        headers=headers,
        json={"imageBase64": anh_b64, "challengeId": challenge_id},
    )
    assert res_p2_waiting.status_code == 200
    data_p2_w = res_p2_waiting.json()
    assert data_p2_w["outcome"] == "CHALLENGE_PENDING"
    assert data_p2_w["challenge"]["challengeId"] == challenge_id
    assert data_p2_w["livenessToken"] is None

    # Khung sau đạt động tác -> PASSED
    if c_type == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.8
    elif c_type == CHALLENGE_TURN_LEFT:
        fake_liveness_engine.goc_quay = 25.0
    else:
        fake_liveness_engine.goc_quay = -25.0

    res_p2_passed = client.post(
        "/api/me/face-profile/liveness",
        headers=headers,
        json={"imageBase64": anh_b64, "challengeId": challenge_id},
    )
    assert res_p2_passed.status_code == 200
    data_p2_p = res_p2_passed.json()
    assert data_p2_p["outcome"] == "PASSED"
    assert data_p2_p["challenge"] is None
    assert data_p2_p["livenessToken"] is not None
    liveness_token = data_p2_p["livenessToken"]

    # 4. Gửi ảnh chụp trực tiếp kèm vé -> 200
    res_submit = client.post(
        "/api/me/face-profile",
        headers=headers,
        json={
            "imageBase64": anh_b64,
            "livenessToken": liveness_token,
            "consentAccepted": True,
            "consentVersion": settings.FACE_CONSENT_VERSION,
        },
    )
    assert res_submit.status_code == 200
    data_sub = res_submit.json()
    assert data_sub["status"] == "ACTIVE"
    assert data_sub["version"] == 1
    assert data_sub["hasConsent"] is True

    # 5. Kiểm tra lại: GET /me/face-profile thấy ACTIVE
    res_get_active = client.get("/api/me/face-profile", headers=headers)
    assert res_get_active.status_code == 200
    assert res_get_active.json()["status"] == "ACTIVE"
    assert res_get_active.json()["version"] == 1


def test_phase1_detection_and_quality_errors(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Pha 1: 0 mặt -> NO_FACE, >1 mặt -> MULTIPLE_FACES, chất lượng kém -> NO_FACE kèm hướng dẫn."""
    user = tao_user(session_test, email="p_err@dau.edu.vn")
    token = dang_nhap_lay_token(client, user.email)
    headers = {"Authorization": f"Bearer {token}"}
    anh_b64 = tao_anh_hop_le_base64()

    # 0 mặt
    fake_liveness_engine.so_mat = 0
    res_no_face = client.post("/api/me/face-profile/liveness", headers=headers, json={"imageBase64": anh_b64})
    assert res_no_face.status_code == 200
    assert res_no_face.json()["outcome"] == "NO_FACE"
    assert "Không thấy khuôn mặt" in res_no_face.json()["message"]

    # 2 mặt
    fake_liveness_engine.so_mat = 2
    res_multi = client.post("/api/me/face-profile/liveness", headers=headers, json={"imageBase64": anh_b64})
    assert res_multi.status_code == 200
    assert res_multi.json()["outcome"] == "MULTIPLE_FACES"
    assert "Nhiều khuôn mặt" in res_multi.json()["message"]

    # 1 mặt nhưng ảnh mờ -> NO_FACE kèm câu hướng dẫn tiếng Việt
    fake_liveness_engine.so_mat = 1
    fake_face_engine.next_issue = ISSUE_BLURRY
    res_blurry = client.post("/api/me/face-profile/liveness", headers=headers, json={"imageBase64": anh_b64})
    assert res_blurry.status_code == 200
    assert res_blurry.json()["outcome"] == "NO_FACE"
    assert "Ảnh bị mờ" in res_blurry.json()["message"]


def test_response_shape_and_privacy_no_sensitive_fields(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Hình dạng phản hồi:
    - candidate có đúng 2 trường: fullName, organization (không có id người).
    - challenge chỉ có khi CHALLENGE_PENDING, livenessToken chỉ có khi PASSED.
    - Không có bất kỳ trường nhạy cảm nào: embedding, image, userId...
    """
    user = tao_user(session_test, email="p_shape@dau.edu.vn")
    token = dang_nhap_lay_token(client, user.email)
    headers = {"Authorization": f"Bearer {token}"}
    anh_b64 = tao_anh_hop_le_base64()

    # Pha 1: mở thử thách
    res_p1 = client.post("/api/me/face-profile/liveness", headers=headers, json={"imageBase64": anh_b64})
    data_p1 = res_p1.json()

    # Phải đủ 5 trường
    assert set(data_p1.keys()) == {"outcome", "challenge", "livenessToken", "latencyMs", "message"}
    assert data_p1["challenge"] is not None
    assert data_p1["livenessToken"] is None

    # candidate đúng 2 trường
    candidate = data_p1["challenge"]["candidate"]
    assert set(candidate.keys()) == {"fullName", "organization"}

    # challenge đúng 4 trường
    assert set(data_p1["challenge"].keys()) == {"challengeId", "type", "expiresAt", "candidate"}

    # Riêng tư: không có embedding, userId, feature trong nội dung
    str_data = str(data_p1).lower()
    assert "embedding" not in str_data
    assert "userid" not in str_data
    assert "feature" not in str_data

    # Pha 2: hoàn thành thử thách
    c_type = data_p1["challenge"]["type"]
    if c_type == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.9
    elif c_type == CHALLENGE_TURN_LEFT:
        fake_liveness_engine.goc_quay = 25.0
    else:
        fake_liveness_engine.goc_quay = -25.0
    res_p2 = client.post(
        "/api/me/face-profile/liveness",
        headers=headers,
        json={"imageBase64": anh_b64, "challengeId": data_p1["challenge"]["challengeId"]},
    )
    data_p2 = res_p2.json()
    assert data_p2["outcome"] == "PASSED"
    assert data_p2["challenge"] is None
    assert data_p2["livenessToken"] is not None


def test_phase2_errors_and_edge_cases(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Pha 2: challengeId của người khác -> 422; dùng lại -> 422; hết hạn -> LIVENESS_FAILED;
    đổi người -> LIVENESS_FAILED; khung không mặt -> CHALLENGE_PENDING; khung 2 mặt -> LIVENESS_FAILED.
    """
    user_a = tao_user(session_test, email="user_a@dau.edu.vn")
    user_b = tao_user(session_test, email="user_b@dau.edu.vn")
    token_a = dang_nhap_lay_token(client, user_a.email)
    token_b = dang_nhap_lay_token(client, user_b.email)
    anh_b64 = tao_anh_hop_le_base64()

    # User A mở thử thách
    res_a_p1 = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": anh_b64},
    )
    cid_a = res_a_p1.json()["challenge"]["challengeId"]

    # 1. User B gọi bằng challengeId của A -> 422
    res_b_call_a = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_b}"},
        json={"imageBase64": anh_b64, "challengeId": cid_a},
    )
    assert res_b_call_a.status_code == 422
    assert "Mã thử thách không hợp lệ" in res_b_call_a.json()["message"]

    # 2. Khung 0 mặt ở pha 2 -> vẫn CHALLENGE_PENDING
    fake_liveness_engine.so_mat = 0
    res_p2_no_face = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": anh_b64, "challengeId": cid_a},
    )
    assert res_p2_no_face.status_code == 200
    assert res_p2_no_face.json()["outcome"] == "CHALLENGE_PENDING"

    # 3. Khung 2 mặt ở pha 2 -> LIVENESS_FAILED
    fake_liveness_engine.so_mat = 2
    res_p2_multi = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": anh_b64, "challengeId": cid_a},
    )
    assert res_p2_multi.status_code == 200
    assert res_p2_multi.json()["outcome"] == "LIVENESS_FAILED"
    assert "Chỉ một người trong khung" in res_p2_multi.json()["message"]

    # 4. Thử thách đã kết thúc (dùng lại cid_a) -> 422
    res_reuse = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": anh_b64, "challengeId": cid_a},
    )
    assert res_reuse.status_code == 422
    assert "Mã thử thách không hợp lệ hoặc đã được dùng" in res_reuse.json()["message"]

    # 5. Hết hạn thử thách
    fake_liveness_engine.so_mat = 1
    res_a_p1_new = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": anh_b64},
    )
    cid_new = res_a_p1_new.json()["challenge"]["challengeId"]

    # Giả lập hết hạn bằng cách sửa expires_at về quá khứ trong DB
    with session_test() as s:
        s.execute(
            text("UPDATE face_challenges SET expires_at = :exp WHERE id = :id"),
            {"exp": utcnow() - timedelta(seconds=10), "id": cid_new},
        )
        s.commit()

    fake_liveness_engine.so_mat = 1
    res_expired = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": anh_b64, "challengeId": cid_new},
    )
    assert res_expired.status_code == 200
    assert res_expired.json()["outcome"] == "LIVENESS_FAILED"
    assert "Hết thời gian thử thách" in res_expired.json()["message"]

    # 6. Đổi người giữa chừng (face embedding khác hoàn toàn)
    res_a_p1_swap = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": anh_b64},
    )
    cid_swap = res_a_p1_swap.json()["challenge"]["challengeId"]

    # Giả lập người khác ngồi vào: vector đối nghịch (-vec)
    fake_face_engine.custom_embedding = -fake_face_engine.fixed_embedding
    fake_liveness_engine.so_mat = 1
    fake_liveness_engine.do_nham_mat = 0.9

    res_swapped = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": anh_b64, "challengeId": cid_swap},
    )
    assert res_swapped.status_code == 200
    assert res_swapped.json()["outcome"] == "LIVENESS_FAILED"
    assert "Khuôn mặt đã đổi giữa thử thách" in res_swapped.json()["message"]
    fake_face_engine.custom_embedding = None


def test_cham_thu_thach_unit_tests() -> None:
    """Test đơn vị riêng cho hàm cham_thu_thach với các loại BLINK, TURN_LEFT, TURN_RIGHT."""
    # 1. BLINK
    assert cham_thu_thach(CHALLENGE_BLINK, KetQuaDo(so_mat=1, do_nham_mat=0.5)) == KQ_DAT
    assert cham_thu_thach(CHALLENGE_BLINK, KetQuaDo(so_mat=1, do_nham_mat=0.8)) == KQ_DAT
    assert cham_thu_thach(CHALLENGE_BLINK, KetQuaDo(so_mat=1, do_nham_mat=0.49)) == KQ_CHO

    # 2. TURN_LEFT: góc dương >= 20
    assert cham_thu_thach(CHALLENGE_TURN_LEFT, KetQuaDo(so_mat=1, goc_quay=20.0)) == KQ_DAT
    assert cham_thu_thach(CHALLENGE_TURN_LEFT, KetQuaDo(so_mat=1, goc_quay=30.0)) == KQ_DAT
    assert cham_thu_thach(CHALLENGE_TURN_LEFT, KetQuaDo(so_mat=1, goc_quay=19.9)) == KQ_CHO
    # Quay ngược hướng (quay sang phải: góc âm) -> CHO
    assert cham_thu_thach(CHALLENGE_TURN_LEFT, KetQuaDo(so_mat=1, goc_quay=-25.0)) == KQ_CHO

    # 3. TURN_RIGHT: góc âm <= -20
    assert cham_thu_thach(CHALLENGE_TURN_RIGHT, KetQuaDo(so_mat=1, goc_quay=-20.0)) == KQ_DAT
    assert cham_thu_thach(CHALLENGE_TURN_RIGHT, KetQuaDo(so_mat=1, goc_quay=-35.0)) == KQ_DAT
    assert cham_thu_thach(CHALLENGE_TURN_RIGHT, KetQuaDo(so_mat=1, goc_quay=-19.9)) == KQ_CHO
    # Quay ngược hướng (quay sang trái: góc dương) -> CHO
    assert cham_thu_thach(CHALLENGE_TURN_RIGHT, KetQuaDo(so_mat=1, goc_quay=25.0)) == KQ_CHO


def test_challenge_sample_embedding_nulled_on_completion(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Sau khi thử thách kết thúc (dù PASSED, LIVENESS_FAILED hay hết hạn), sample_embedding trong DB là null."""
    user = tao_user(session_test, email="p_null@dau.edu.vn")
    token = dang_nhap_lay_token(client, user.email)
    headers = {"Authorization": f"Bearer {token}"}
    anh_b64 = tao_anh_hop_le_base64()

    # Mở thử thách -> lúc này sample_embedding có dữ liệu
    res_p1 = client.post("/api/me/face-profile/liveness", headers=headers, json={"imageBase64": anh_b64})
    cid = res_p1.json()["challenge"]["challengeId"]

    with session_test() as s:
        ch = s.query(FaceChallenge).filter(FaceChallenge.id == cid).first()
        assert ch is not None
        assert ch.sample_embedding is not None

    # Hoàn thành thử thách đạt
    c_type = res_p1.json()["challenge"]["type"]
    if c_type == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.8
    elif c_type == CHALLENGE_TURN_LEFT:
        fake_liveness_engine.goc_quay = 25.0
    else:
        fake_liveness_engine.goc_quay = -25.0

    res_p2 = client.post(
        "/api/me/face-profile/liveness",
        headers=headers,
        json={"imageBase64": anh_b64, "challengeId": cid},
    )
    assert res_p2.json()["outcome"] == "PASSED"

    # Kiểm tra lại DB: sample_embedding đã thành None
    with session_test() as s:
        ch = s.query(FaceChallenge).filter(FaceChallenge.id == cid).first()
        assert ch.sample_embedding is None
        assert ch.used_at is not None


def test_submit_face_token_validation_and_matching(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Vé: không có vé, vé rác, vé hết hạn, vé người khác -> 422;
    Dùng một vé 2 lần -> lần hai 422;
    Ảnh không khớp người của vé -> 422;
    Trong database không lưu vé gốc (chỉ lưu token_hash).
    """
    user_a = tao_user(session_test, email="sub_a@dau.edu.vn")
    user_b = tao_user(session_test, email="sub_b@dau.edu.vn")
    token_a = dang_nhap_lay_token(client, user_a.email)
    token_b = dang_nhap_lay_token(client, user_b.email)
    anh_b64 = tao_anh_hop_le_base64()

    # 1. Gửi vé rác không tồn tại -> 422
    res_bad_token = client.post(
        "/api/me/face-profile",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "imageBase64": anh_b64,
            "livenessToken": "fake-token-xyz",
            "consentAccepted": True,
            "consentVersion": settings.FACE_CONSENT_VERSION,
        },
    )
    assert res_bad_token.status_code == 422
    assert "Thử thách đã hết hạn" in res_bad_token.json()["message"]
    assert res_bad_token.json()["details"].get("livenessToken") == "Làm lại thử thách"

    # 2. Tạo vé hợp lệ cho User A
    res_p1 = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": anh_b64},
    )
    cid_a = res_p1.json()["challenge"]["challengeId"]
    c_type = res_p1.json()["challenge"]["type"]
    if c_type == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.8
    elif c_type == CHALLENGE_TURN_LEFT:
        fake_liveness_engine.goc_quay = 25.0
    else:
        fake_liveness_engine.goc_quay = -25.0

    res_p2 = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": anh_b64, "challengeId": cid_a},
    )
    ve_a = res_p2.json()["livenessToken"]

    # 3. Kiểm tra bảo mật DB: vé gốc không nằm trong database
    with session_test() as s:
        raw_tokens = s.execute(text("SELECT token_hash FROM liveness_tokens")).scalars().all()
        for th in raw_tokens:
            assert th != ve_a
            assert len(th) == 64  # SHA-256 hex string

    # 4. User B lấy vé của User A gửi lên -> 422
    res_b_use_a = client.post(
        "/api/me/face-profile",
        headers={"Authorization": f"Bearer {token_b}"},
        json={
            "imageBase64": anh_b64,
            "livenessToken": ve_a,
            "consentAccepted": True,
            "consentVersion": settings.FACE_CONSENT_VERSION,
        },
    )
    assert res_b_use_a.status_code == 422

    # 5. Ảnh chụp không khớp người của vé (ví dụ người khác chụp thay) -> 422
    fake_face_engine.custom_embedding = -fake_face_engine.fixed_embedding
    res_mismatch = client.post(
        "/api/me/face-profile",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "imageBase64": anh_b64,
            "livenessToken": ve_a,
            "consentAccepted": True,
            "consentVersion": settings.FACE_CONSENT_VERSION,
        },
    )
    assert res_mismatch.status_code == 422
    assert "Ảnh chụp không khớp" in res_mismatch.json()["message"]
    fake_face_engine.custom_embedding = None

    # 6. Gửi thành công lần 1 -> 200
    res_ok = client.post(
        "/api/me/face-profile",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "imageBase64": anh_b64,
            "livenessToken": ve_a,
            "consentAccepted": True,
            "consentVersion": settings.FACE_CONSENT_VERSION,
        },
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["status"] == "ACTIVE"

    # 7. Dùng lại vé đã dùng lần 2 -> 422
    res_reuse_token = client.post(
        "/api/me/face-profile",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "imageBase64": anh_b64,
            "livenessToken": ve_a,
            "consentAccepted": True,
            "consentVersion": settings.FACE_CONSENT_VERSION,
        },
    )
    assert res_reuse_token.status_code == 422


def test_live_duplicate_and_upload_overwrite(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Kiểm tra:
    1. LIVE trùng hồ sơ ACTIVE của người khác -> PENDING_VERIFICATION (reason DUPLICATE, method LIVE).
    2. Hồ sơ UPLOAD đang chờ xác minh, chụp trực tiếp lại đạt -> ACTIVE, dòng chờ xác minh biến mất.
    """
    user_a = tao_user(session_test, email="active_a@dau.edu.vn")
    user_b = tao_user(session_test, email="live_b@dau.edu.vn")
    admin = tao_user(session_test, email="adm@dau.edu.vn", roles=[ROLE_ADMIN])
    token_a = dang_nhap_lay_token(client, user_a.email)
    token_b = dang_nhap_lay_token(client, user_b.email)
    token_adm = dang_nhap_lay_token(client, admin.email)
    anh_b64 = tao_anh_hop_le_base64()

    # User A đăng ký LIVE thành ACTIVE
    # Pha 1 + Pha 2 của A
    res_a_p1 = client.post("/api/me/face-profile/liveness", headers={"Authorization": f"Bearer {token_a}"}, json={"imageBase64": anh_b64})
    cid_a = res_a_p1.json()["challenge"]["challengeId"]
    c_type_a = res_a_p1.json()["challenge"]["type"]
    if c_type_a == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.8
    elif c_type_a == CHALLENGE_TURN_LEFT:
        fake_liveness_engine.goc_quay = 25.0
    else:
        fake_liveness_engine.goc_quay = -25.0
    res_a_p2 = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": anh_b64, "challengeId": cid_a},
    )
    ve_a = res_a_p2.json()["livenessToken"]
    res_a_sub = client.post(
        "/api/me/face-profile",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": anh_b64, "livenessToken": ve_a, "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res_a_sub.json()["status"] == "ACTIVE"

    # User B đăng ký LIVE nhưng khuôn mặt giống A (cùng trả fixed_embedding)
    # Pha 1 cần tư thế ban đầu "mở mắt, nhìn thẳng": đưa bộ giả lập về tư thế đó sau lượt trước.
    fake_liveness_engine.do_nham_mat = 0.0
    fake_liveness_engine.goc_quay = 0.0
    res_b_p1 = client.post("/api/me/face-profile/liveness", headers={"Authorization": f"Bearer {token_b}"}, json={"imageBase64": anh_b64})
    cid_b = res_b_p1.json()["challenge"]["challengeId"]
    c_type_b = res_b_p1.json()["challenge"]["type"]
    if c_type_b == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.8
    elif c_type_b == CHALLENGE_TURN_LEFT:
        fake_liveness_engine.goc_quay = 25.0
    else:
        fake_liveness_engine.goc_quay = -25.0
    res_b_p2 = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_b}"},
        json={"imageBase64": anh_b64, "challengeId": cid_b},
    )
    ve_b = res_b_p2.json()["livenessToken"]

    res_b_sub = client.post(
        "/api/me/face-profile",
        headers={"Authorization": f"Bearer {token_b}"},
        json={"imageBase64": anh_b64, "livenessToken": ve_b, "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    # Vì trùng hồ sơ ACTIVE của A -> B thành PENDING_VERIFICATION
    assert res_b_sub.json()["status"] == "PENDING_VERIFICATION"

    # Admin thấy B trong danh sách chờ xác minh với method = LIVE, reason = DUPLICATE
    res_verifs = client.get("/api/admin/face-verifications", headers={"Authorization": f"Bearer {token_adm}"})
    verifs = res_verifs.json()
    b_verif = next((v for v in verifs if v["userId"] == user_b.id), None)
    assert b_verif is not None
    assert b_verif["method"] == "LIVE"
    assert b_verif["reason"] == "DUPLICATE"
    assert b_verif["matched"]["email"] == user_a.email

    # 2. Hồ sơ UPLOAD đang PENDING_VERIFICATION, chụp trực tiếp lại đạt chuẩn -> thành ACTIVE và mất dòng chờ xác minh
    user_c = tao_user(session_test, email="upload_c@dau.edu.vn")
    token_c = dang_nhap_lay_token(client, user_c.email)

    # Đặt vector của C khác hẳn để không trùng ai
    vec_c = np.zeros(128, dtype=np.float32)
    vec_c[10] = 1.0
    fake_face_engine.custom_embedding = vec_c

    # C upload ảnh -> PENDING_VERIFICATION
    res_c_up = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_c}"},
        json={"imageBase64": anh_b64, "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res_c_up.json()["status"] == "PENDING_VERIFICATION"

    # Kiểm tra Admin thấy C trong hàng chờ
    verifs_c1 = client.get("/api/admin/face-verifications", headers={"Authorization": f"Bearer {token_adm}"}).json()
    assert any(v["userId"] == user_c.id for v in verifs_c1)

    # C chụp trực tiếp LIVE
    # Pha 1 cần tư thế ban đầu "mở mắt, nhìn thẳng": đưa bộ giả lập về tư thế đó sau lượt trước.
    fake_liveness_engine.do_nham_mat = 0.0
    fake_liveness_engine.goc_quay = 0.0
    res_c_p1 = client.post("/api/me/face-profile/liveness", headers={"Authorization": f"Bearer {token_c}"}, json={"imageBase64": anh_b64})
    cid_c = res_c_p1.json()["challenge"]["challengeId"]
    c_type_c = res_c_p1.json()["challenge"]["type"]
    if c_type_c == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.8
    elif c_type_c == CHALLENGE_TURN_LEFT:
        fake_liveness_engine.goc_quay = 25.0
    else:
        fake_liveness_engine.goc_quay = -25.0
    res_c_p2 = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token_c}"},
        json={"imageBase64": anh_b64, "challengeId": cid_c},
    )
    ve_c = res_c_p2.json()["livenessToken"]
    res_c_live = client.post(
        "/api/me/face-profile",
        headers={"Authorization": f"Bearer {token_c}"},
        json={"imageBase64": anh_b64, "livenessToken": ve_c, "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res_c_live.json()["status"] == "ACTIVE"

    # Kiểm tra Admin hàng chờ: C đã biến mất
    verifs_c2 = client.get("/api/admin/face-verifications", headers={"Authorization": f"Bearer {token_adm}"}).json()
    assert not any(v["userId"] == user_c.id for v in verifs_c2)


def test_real_model_liveness_blank_and_multi_thread() -> None:
    """Mô hình thật:
    - Ảnh đen -> 0 mặt.
    - 8 luồng x 300 lần gọi đồng thời không lỗi (kiểm tra an toàn đa luồng của threading.Lock).
    """
    model_path = Path(settings.FACE_MODEL_DIR) / settings.LIVENESS_MODEL_FILENAME
    if not model_path.exists():
        pytest.skip("Chưa tải mô hình face_landmarker.task, bỏ qua test mô hình thật.")

    engine = LivenessEngine(str(model_path))

    # 1. Ảnh đen
    blank = np.zeros((480, 640, 3), dtype=np.uint8)
    res_blank = engine.do(blank)
    assert res_blank.so_mat == 0
    assert res_blank.do_nham_mat == 0.0

    # 2. 8 luồng x 300 lần gọi
    def _call() -> KetQuaDo:
        return engine.do(blank)

    with ThreadPoolExecutor(max_workers=8) as ex:
        futures = [ex.submit(_call) for _ in range(300)]
        for f in futures:
            res = f.result()
            assert res.so_mat == 0



# =========================================================================
# HỒI QUY sau đánh giá chức năng 11
# =========================================================================
URL_THU_THACH = "/api/me/face-profile/liveness"


def _mo_cho_toi_khi_gap(client: TestClient, headers: dict, loai: str, so_lan: int = 60) -> Optional[str]:
    """Pha 1 lặp lại cho tới khi máy chủ chọn đúng loại thử thách cần kiểm (loại được chọn ngẫu nhiên)."""
    for _ in range(so_lan):
        r = client.post(URL_THU_THACH, headers=headers, json={"imageBase64": tao_anh_hop_le_base64()}).json()
        if r["outcome"] == "CHALLENGE_PENDING" and r["challenge"]["type"] == loai:
            return r["challenge"]["challengeId"]
    return None


def test_dat_tu_the_ban_dau_unit() -> None:
    from app.ai.liveness import dat_tu_the_ban_dau

    assert dat_tu_the_ban_dau(KetQuaDo(so_mat=1, do_nham_mat=0.1, goc_quay=3.0)) is True
    assert dat_tu_the_ban_dau(KetQuaDo(so_mat=1, do_nham_mat=0.9, goc_quay=0.0)) is False  # đang nhắm mắt
    assert dat_tu_the_ban_dau(KetQuaDo(so_mat=1, do_nham_mat=0.0, goc_quay=35.0)) is False  # đang quay trái
    assert dat_tu_the_ban_dau(KetQuaDo(so_mat=1, do_nham_mat=0.0, goc_quay=-35.0)) is False  # đang quay phải


def test_anh_tinh_nham_mat_hoac_quay_dau_bi_chan_o_pha_1(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Một tấm ảnh in chụp lúc đang nhắm mắt / đang quay đầu không được mở thử thách — nếu mở được thì
    nó qua ngay BLINK / TURN ở khung đầu tiên của pha 2 (đã tái hiện trước khi sửa)."""
    tao_user(session_test, email="anhtinh@dau.edu.vn")
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, 'anhtinh@dau.edu.vn')}"}

    for do_nham, goc in ((0.9, 0.0), (0.0, 35.0), (0.0, -35.0)):
        fake_liveness_engine.do_nham_mat = do_nham
        fake_liveness_engine.goc_quay = goc
        r = client.post(URL_THU_THACH, headers=h, json={"imageBase64": tao_anh_hop_le_base64()}).json()
        assert r["outcome"] == "NO_FACE"
        assert r["challenge"] is None
        assert "Nhìn thẳng vào camera, mở mắt" in r["message"]
    with session_test() as s:
        assert s.execute(text("SELECT count(*) FROM face_challenges")).scalar() == 0


def test_khung_nhoe_giua_thu_thach_khong_bi_coi_la_doi_nguoi(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Người thật đang quay đầu / chớp mắt hay bị nhòe khung: phải chờ khung sau, không đánh trượt oan."""
    tao_user(session_test, email="nhoe@dau.edu.vn")
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, 'nhoe@dau.edu.vn')}"}
    cid = _mo_cho_toi_khi_gap(client, h, CHALLENGE_BLINK)
    assert cid is not None

    fake_face_engine.next_issue = "BLURRY"
    r = client.post(URL_THU_THACH, headers=h, json={"imageBase64": tao_anh_hop_le_base64(), "challengeId": cid}).json()
    assert r["outcome"] == "CHALLENGE_PENDING"
    assert r["challenge"]["challengeId"] == cid

    # Khung sau rõ nét và đã chớp mắt -> qua
    fake_face_engine.next_issue = None
    fake_liveness_engine.do_nham_mat = 0.9
    r = client.post(URL_THU_THACH, headers=h, json={"imageBase64": tao_anh_hop_le_base64(), "challengeId": cid}).json()
    assert r["outcome"] == "PASSED"
    assert r["livenessToken"]


def test_mot_thu_thach_chi_cap_mot_ve_khi_gui_song_song(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """4 khung gửi cùng lúc cho CÙNG một thử thách đã đạt: đúng 1 PASSED, đúng 1 vé trong database."""
    from concurrent.futures import ThreadPoolExecutor

    tao_user(session_test, email="songsong.tt@dau.edu.vn")
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, 'songsong.tt@dau.edu.vn')}"}
    cid = _mo_cho_toi_khi_gap(client, h, CHALLENGE_BLINK)
    assert cid is not None
    fake_liveness_engine.do_nham_mat = 0.9
    body = {"imageBase64": tao_anh_hop_le_base64(), "challengeId": cid}

    def gui(_: int) -> str:
        res = client.post(URL_THU_THACH, headers=h, json=body)
        return res.json()["outcome"] if res.status_code == 200 else str(res.status_code)

    with ThreadPoolExecutor(max_workers=4) as ex:
        ket_qua = list(ex.map(gui, range(4)))
    assert ket_qua.count("PASSED") == 1
    assert sorted(k for k in ket_qua if k != "PASSED") == ["422", "422", "422"]
    with session_test() as s:
        assert s.execute(text("SELECT count(*) FROM liveness_tokens")).scalar() == 1


def _chup_truc_tiep(client: TestClient, token: str, liveness: FakeLivenessEngine, anh_b64: str) -> dict:
    """Đi đủ đường màn hình chụp trực tiếp: pha 1 -> làm đúng động tác ở pha 2 -> gửi kèm vé."""
    h = {"Authorization": f"Bearer {token}"}
    liveness.do_nham_mat, liveness.goc_quay = 0.0, 0.0
    p1 = client.post("/api/me/face-profile/liveness", headers=h, json={"imageBase64": anh_b64}).json()
    loai = p1["challenge"]["type"]
    if loai == CHALLENGE_BLINK:
        liveness.do_nham_mat = 0.8
    elif loai == CHALLENGE_TURN_LEFT:
        liveness.goc_quay = 25.0
    else:
        liveness.goc_quay = -25.0
    p2 = client.post(
        "/api/me/face-profile/liveness", headers=h,
        json={"imageBase64": anh_b64, "challengeId": p1["challenge"]["challengeId"]},
    ).json()
    res = client.post(
        "/api/me/face-profile", headers=h,
        json={"imageBase64": anh_b64, "livenessToken": p2["livenessToken"], "consentAccepted": True,
              "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res.status_code == 200, res.text
    return res.json()


def test_khoa_doi_mat_ho_so_hop_le_gui_mat_khac_han_thi_cho_xac_minh(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """B1 (31/10/2026): hồ sơ ACTIVE gửi lại CÙNG khuôn mặt -> vẫn ACTIVE; gửi một khuôn mặt KHÁC HẲN -> PENDING,
    lý do FACE_CHANGED (chặn "cho mượn tài khoản rồi đổi mặt"). Lần đầu đăng ký thì không bị khóa."""
    sv = tao_user(session_test, email="khoa.doimat@dau.edu.vn")
    admin = tao_user(session_test, email="adm.doimat@dau.edu.vn", roles=[ROLE_ADMIN])
    token = dang_nhap_lay_token(client, sv.email)
    anh = tao_anh_hop_le_base64()

    assert _chup_truc_tiep(client, token, fake_liveness_engine, anh)["status"] == "ACTIVE"  # lần đầu
    assert _chup_truc_tiep(client, token, fake_liveness_engine, anh)["status"] == "ACTIVE"  # cùng mặt chụp lại

    khac = np.array([1.0 if i % 2 == 0 else -1.0 for i in range(128)], dtype=np.float32)
    fake_face_engine.custom_embedding = khac / np.linalg.norm(khac)  # vuông góc với mặt cũ: độ giống 0
    assert _chup_truc_tiep(client, token, fake_liveness_engine, anh)["status"] == "PENDING_VERIFICATION"

    ds = client.get("/api/admin/face-verifications", headers={"Authorization": f"Bearer {dang_nhap_lay_token(client, admin.email)}"}).json()
    dong = next(v for v in ds if v["userId"] == sv.id)
    assert dong["reason"] == "FACE_CHANGED" and dong["matched"] is None


def test_xoa_ho_so_thi_ve_va_thu_thach_dang_do_khong_dung_tiep_duoc(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    """Xóa hồ sơ xóa mẫu tạm (xoa_dac_trung): vé và thử thách đang dở phải bị từ chối, không ghi lại được hồ sơ."""
    user = tao_user(session_test, email="xoa_do@dau.edu.vn")
    with session_test() as s:
        s.add(
            FaceProfile(
                user_id=user.id,
                status=FACE_PROFILE_ACTIVE,
                method="LIVE",
                embedding=fake_face_engine.fixed_embedding.astype(np.float32).tobytes(),
                version=1,
                has_consent=True,
            )
        )
        s.commit()
    token = dang_nhap_lay_token(client, user.email)
    headers = {"Authorization": f"Bearer {token}"}
    anh_b64 = tao_anh_hop_le_base64()

    # Lấy một vé hợp lệ
    p1 = client.post("/api/me/face-profile/liveness", headers=headers, json={"imageBase64": anh_b64}).json()
    loai = p1["challenge"]["type"]
    if loai == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.8
    else:
        fake_liveness_engine.goc_quay = 25.0 if loai == CHALLENGE_TURN_LEFT else -25.0
    ve = client.post(
        "/api/me/face-profile/liveness",
        headers=headers,
        json={"imageBase64": anh_b64, "challengeId": p1["challenge"]["challengeId"]},
    ).json()["livenessToken"]

    # Mở thêm một thử thách rồi bỏ dở
    fake_liveness_engine.do_nham_mat = 0.0
    fake_liveness_engine.goc_quay = 0.0
    dang_do = client.post("/api/me/face-profile/liveness", headers=headers, json={"imageBase64": anh_b64}).json()

    assert client.delete("/api/me/face-profile", headers=headers).status_code == 200

    res_ve = client.post(
        "/api/me/face-profile",
        headers=headers,
        json={
            "imageBase64": anh_b64,
            "livenessToken": ve,
            "consentAccepted": True,
            "consentVersion": settings.FACE_CONSENT_VERSION,
        },
    )
    assert res_ve.status_code == 422
    assert res_ve.json()["details"].get("livenessToken") == "Làm lại thử thách"

    res_thu_thach = client.post(
        "/api/me/face-profile/liveness",
        headers=headers,
        json={"imageBase64": anh_b64, "challengeId": dang_do["challenge"]["challengeId"]},
    )
    assert res_thu_thach.status_code == 200
    assert res_thu_thach.json()["outcome"] == "LIVENESS_FAILED"

    with session_test() as s:
        ho_so = s.query(FaceProfile).filter(FaceProfile.user_id == user.id).first()
        assert ho_so is not None
        assert ho_so.status == FACE_PROFILE_NOT_ENROLLED
