"""Kiểm thử Chức năng 10 — Hồ sơ khuôn mặt (tải ảnh lên, tự xóa, admin quản lý trạng thái)."""

import base64
import hashlib
import secrets
from datetime import timedelta
from pathlib import Path
from typing import Generator, Optional

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker, undefer

from app.ai.face_engine import (
    BaseFaceEngine,
    FaceEngine,
    ISSUE_BLURRY,
    ISSUE_MULTIPLE_FACES,
    ISSUE_NO_FACE,
    ISSUE_TOO_SMALL,
    KetQuaPhanTich,
    get_face_engine,
)
from app.core.config import Settings, settings
from app.core.security import hash_password
from app.core.time import utcnow
from app.main import app as ung_dung
from app.models.event import AUDIENCE_PUBLIC, VENUE_TYPE_INDOOR
from app.models.face_profile import (
    FACE_PROFILE_ACTIVE,
    FACE_PROFILE_DISABLED,
    FACE_PROFILE_NOT_ENROLLED,
    FACE_PROFILE_PENDING_VERIFICATION,
    FaceConsent,
    FaceProfile,
    FaceVerification,
    LivenessToken,
)
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User
from app.services.face_profile_service import _luu_ho_so

TRUONG_FACE_PROFILE = {
    "userId",
    "fullName",
    "email",
    "organization",
    "status",
    "version",
    "updatedAt",
    "hasConsent",
}

CHINH_TRUONG_VERIFICATION = {
    "userId",
    "fullName",
    "email",
    "organization",
    "reason",
    "method",
    "submittedAt",
    "similarity",
    "matched",
}


class FakeFaceEngine(BaseFaceEngine):
    """Fake FaceEngine phục vụ kiểm thử đơn vị và tích hợp, không cần tải mô hình ONNX."""

    def __init__(self) -> None:
        self.next_issue: Optional[str] = None
        # Vector ngẫu nhiên 128 số float32 đã chuẩn hóa L2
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


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    """Dọn dẹp DB trước và sau mỗi test."""
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(
                text("TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, face_verifications, face_consents, face_profiles, attendance_changes, attendance_records, checkin_sessions, registrations, events CASCADE")
            )
            s.execute(text("DELETE FROM users"))
            s.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


@pytest.fixture
def fake_engine() -> Generator[FakeFaceEngine, None, None]:
    """Ghi đè get_face_engine bằng FakeFaceEngine."""
    engine = FakeFaceEngine()
    ung_dung.dependency_overrides[get_face_engine] = lambda: engine
    yield engine
    ung_dung.dependency_overrides.pop(get_face_engine, None)


def tao_user(
    session_test: sessionmaker[Session],
    full_name: str = "Người Dùng Test",
    email: str = "user@dau.edu.vn",
    password: str = "password123",
    roles: list[str] | None = None,
    is_active: bool = True,
    email_verified: bool = True,
    organization: str = "Khoa Kiến trúc",
    student_code: str | None = None,
) -> User:
    """Tạo người dùng mẫu trong database test."""
    with session_test() as s:
        user = User(
            full_name=full_name,
            email=email.strip().lower(),
            hashed_password=hash_password(password),
            roles=roles or [ROLE_PARTICIPANT],
            organization=organization,
            student_code=student_code,
            phone=None,
            email_verified=email_verified,
            is_active=is_active,
            must_change_password=False,
            token_version=1,
        )
        s.add(user)
        s.commit()
        s.refresh(user)
        return user


def dang_nhap_lay_token(client: TestClient, email: str, password: str = "password123") -> str:
    """Đăng nhập và lấy accessToken."""
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["accessToken"]


def tao_anh_hop_le_base64() -> str:
    """Tạo chuỗi data:image/png;base64 hợp lệ từ ảnh 100x100 pixel."""
    img = np.zeros((100, 100, 3), dtype=np.uint8)
    _, buf = cv2.imencode(".png", img)
    b64 = base64.b64encode(buf.tobytes()).decode("utf-8")
    return f"data:image/png;base64,{b64}"


def test_screen_flow_participant_and_admin(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine
) -> None:
    """Test đúng đường màn hình đi (Mục 6):
    (a) Người tham gia GET /me/face-profile (NOT_ENROLLED) -> upload ->
        GET /me/face-profile thấy PENDING_VERIFICATION, version = 1.
    (b) Admin GET /admin/face-verifications -> lấy userId từ phản hồi ->
        POST /face-profiles/{userId}/disable -> GET /face-profiles?status=DISABLED thấy người đó.
    (c) Người quản lý GET /events/{id}/registrations thấy đúng faceProfileStatus của người đã upload.
    """
    admin = tao_user(session_test, full_name="Admin DAU", email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="Nguyễn Văn An", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_admin = dang_nhap_lay_token(client, admin.email)
    token_org = dang_nhap_lay_token(client, org.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)

    h_admin = {"Authorization": f"Bearer {token_admin}"}
    h_org = {"Authorization": f"Bearer {token_org}"}
    h_p1 = {"Authorization": f"Bearer {token_p1}"}

    # (a) Người tham gia: GET /me/face-profile (NOT_ENROLLED)
    res_get_init = client.get("/api/me/face-profile", headers=h_p1)
    assert res_get_init.status_code == 200
    init_data = res_get_init.json()
    assert set(init_data.keys()) == TRUONG_FACE_PROFILE
    assert init_data["status"] == "NOT_ENROLLED"
    assert init_data["version"] == 0
    assert init_data["updatedAt"] is None
    assert init_data["hasConsent"] is False

    # Upload ảnh hợp lệ
    upload_payload = {
        "imageBase64": tao_anh_hop_le_base64(),
        "consentAccepted": True,
        "consentVersion": settings.FACE_CONSENT_VERSION,
    }
    res_upload = client.post("/api/me/face-profile/upload", headers=h_p1, json=upload_payload)
    assert res_upload.status_code == 200, res_upload.text
    up_data = res_upload.json()
    assert up_data["status"] == "PENDING_VERIFICATION"
    assert up_data["version"] == 1
    assert up_data["hasConsent"] is True
    assert up_data["updatedAt"] is not None

    # GET /me/face-profile lại thấy PENDING_VERIFICATION, version = 1
    res_get_after = client.get("/api/me/face-profile", headers=h_p1)
    assert res_get_after.status_code == 200
    assert res_get_after.json()["status"] == "PENDING_VERIFICATION"
    assert res_get_after.json()["version"] == 1

    # (b) Admin GET /admin/face-verifications -> lấy userId
    res_verifs = client.get("/api/admin/face-verifications", headers=h_admin)
    assert res_verifs.status_code == 200
    verif_list = res_verifs.json()
    assert len(verif_list) >= 1
    v_item = next(v for v in verif_list if v["userId"] == p1.id)
    assert set(v_item.keys()) == CHINH_TRUONG_VERIFICATION
    assert v_item["reason"] == "UPLOAD"
    assert v_item["matched"] is None

    # Admin POST /face-profiles/{userId}/disable
    res_disable = client.post(
        f"/api/face-profiles/{p1.id}/disable",
        headers=h_admin,
        json={"reason": "Ảnh không hợp lệ theo quy chế"},
    )
    assert res_disable.status_code == 200
    assert res_disable.json()["status"] == "DISABLED"

    # GET /face-profiles?status=DISABLED thấy người đó
    res_disabled_list = client.get("/api/face-profiles?status=DISABLED", headers=h_admin)
    assert res_disabled_list.status_code == 200
    items = res_disabled_list.json()["items"]
    assert any(it["userId"] == p1.id for it in items)

    # (c) Người quản lý GET /events/{id}/registrations thấy đúng faceProfileStatus
    now = utcnow()
    starts_at = now + timedelta(days=1)
    ends_at = starts_at + timedelta(hours=2)
    ev_res = client.post(
        "/api/events",
        headers=h_org,
        json={
            "name": "Hội thảo Kiến trúc",
            "startsAt": starts_at.isoformat(),
            "endsAt": ends_at.isoformat(),
            "registrationDeadline": (starts_at - timedelta(hours=1)).isoformat(),
            "venueName": "Hội trường A",
            "venueType": VENUE_TYPE_INDOOR,
            "audience": AUDIENCE_PUBLIC,
        },
    )
    event_id = ev_res.json()["id"]
    client.post(f"/api/events/{event_id}/publish", headers=h_org)

    # p1 đăng ký sự kiện
    client.post(f"/api/events/{event_id}/registrations", headers=h_p1)

    # Org xem danh sách đăng ký
    res_regs = client.get(f"/api/events/{event_id}/registrations", headers=h_org)
    assert res_regs.status_code == 200
    row_p1 = next(r for r in res_regs.json() if r["participantId"] == p1.id)
    assert row_p1["faceProfileStatus"] == "DISABLED"


def test_upload_error_branches_in_order(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine
) -> None:
    """Từng nhánh lỗi theo đúng thứ tự kiểm tra:
    1. Email chưa xác nhận -> 422
    2. Hồ sơ DISABLED -> 422
    3. Chưa đồng ý -> 422 details.consentAccepted
    4. Sai phiên bản đồng ý -> 422
    5. Sai tiền tố ảnh -> 400 details.imageBase64
    6. Byte đầu không phải ảnh (PDF đổi tiền tố) -> 400 details.imageBase64
    7. Quá 5 MB -> 400 details.imageBase64
    8. 4 mã chất lượng khuôn mặt -> 422 details.imageBase64
    """
    user_unverified = tao_user(session_test, email="unverified@dau.edu.vn", email_verified=False)
    p1 = tao_user(session_test, email="p1@dau.edu.vn", email_verified=True)

    token_unverified = dang_nhap_lay_token(client, user_unverified.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)

    valid_image = tao_anh_hop_le_base64()

    # 1. Email chưa xác nhận -> 422
    res_1 = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_unverified}"},
        json={"imageBase64": valid_image, "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res_1.status_code == 422
    assert "Cần xác nhận email trước khi gửi khuôn mặt" in res_1.json()["message"]

    # 2. Hồ sơ DISABLED -> 422
    with session_test() as s:
        s.add(FaceProfile(user_id=p1.id, status=FACE_PROFILE_DISABLED))
        s.commit()

    res_2 = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": valid_image, "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res_2.status_code == 422
    assert "Hồ sơ khuôn mặt đang bị vô hiệu hóa" in res_2.json()["message"]

    # Reset profile p1 về NOT_ENROLLED để kiểm các bước tiếp theo
    with session_test() as s:
        s.query(FaceProfile).filter(FaceProfile.user_id == p1.id).delete()
        s.commit()

    # 3. Chưa đồng ý -> 422 details.consentAccepted
    res_3 = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": valid_image, "consentAccepted": False, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res_3.status_code == 422
    assert res_3.json()["details"]["consentAccepted"] == "Đánh dấu ô đồng ý"

    # 4. Sai phiên bản đồng ý -> 422
    res_4 = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": valid_image, "consentAccepted": True, "consentVersion": "2020-01-v0"},
    )
    assert res_4.status_code == 422
    assert "Nội dung đồng ý đã thay đổi" in res_4.json()["message"]

    # 5. Sai tiền tố ảnh -> 400 details.imageBase64
    res_5 = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": "data:text/plain;base64,SGVsbG8=", "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res_5.status_code == 400
    assert "Chỉ nhận ảnh JPG hoặc PNG" in res_5.json()["details"]["imageBase64"]

    # 6. Byte đầu không phải ảnh (file PDF đổi tiền tố data:image/png) -> 400 details.imageBase64
    pdf_bytes = b"%PDF-1.4 header not an image"
    fake_pdf_b64 = f"data:image/png;base64,{base64.b64encode(pdf_bytes).decode()}"
    res_6 = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": fake_pdf_b64, "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res_6.status_code == 400
    assert "Chỉ nhận ảnh JPG hoặc PNG" in res_6.json()["details"]["imageBase64"]

    # 7. Quá 5 MB -> 400 details.imageBase64
    big_raw = b"\xff\xd8\xff" + b"0" * (5 * 1024 * 1024 + 100)
    big_b64 = f"data:image/jpeg;base64,{base64.b64encode(big_raw).decode()}"
    res_7 = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": big_b64, "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res_7.status_code == 400
    assert "Tối đa 5 MB" in res_7.json()["details"]["imageBase64"]

    # 8. 4 mã chất lượng khuôn mặt (NO_FACE, MULTIPLE_FACES, TOO_SMALL, BLURRY)
    issues = [
        (ISSUE_NO_FACE, "Không thấy khuôn mặt nào trong ảnh. Chọn ảnh chụp rõ mặt, nhìn thẳng."),
        (ISSUE_MULTIPLE_FACES, "Ảnh có nhiều hơn một khuôn mặt. Chọn ảnh chỉ có mình bạn."),
        (ISSUE_TOO_SMALL, "Khuôn mặt trong ảnh quá nhỏ. Chọn ảnh chụp gần hơn, mặt chiếm phần lớn khung hình."),
        (ISSUE_BLURRY, "Ảnh bị mờ. Chọn ảnh rõ nét, đủ sáng."),
    ]

    for issue_code, expected_label in issues:
        fake_engine.next_issue = issue_code
        res_issue = client.post(
            "/api/me/face-profile/upload",
            headers={"Authorization": f"Bearer {token_p1}"},
            json={"imageBase64": valid_image, "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
        )
        assert res_issue.status_code == 422
        assert res_issue.json()["message"] == expected_label
        assert res_issue.json()["details"]["imageBase64"] == issue_code

    fake_engine.next_issue = None


def test_quality_error_saves_nothing(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine
) -> None:
    """Lỗi chất lượng ảnh thì không lưu gì: số dòng face_consents, face_profiles, face_verifications không đổi."""
    p1 = tao_user(session_test, email="p1@dau.edu.vn")
    token_p1 = dang_nhap_lay_token(client, p1.email)

    fake_engine.next_issue = ISSUE_BLURRY

    res = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": tao_anh_hop_le_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res.status_code == 422

    with session_test() as s:
        assert s.query(FaceConsent).count() == 0
        assert s.query(FaceProfile).count() == 0
        assert s.query(FaceVerification).count() == 0


def test_duplicate_profile_detection(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine
) -> None:
    """Kiểm trùng hồ sơ:
    - B upload ảnh giống hồ sơ ACTIVE của A (cùng vector) -> B là PENDING_VERIFICATION.
    - Phản hồi của B KHÔNG chứa tên, email hay id của A (BR-26).
    - Admin thấy reason = DUPLICATE kèm matched là A.
    - Giống hồ sơ của chính mình thì không tính là trùng.
    """
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    user_a = tao_user(session_test, full_name="Nguyễn Văn A", email="a@dau.edu.vn")
    user_b = tao_user(session_test, full_name="Lê Thị B", email="b@dau.edu.vn")

    token_admin = dang_nhap_lay_token(client, admin.email)
    token_a = dang_nhap_lay_token(client, user_a.email)
    token_b = dang_nhap_lay_token(client, user_b.email)

    # 1. Tạo hồ sơ ACTIVE cho user_a với vector v1
    v1 = np.ones(128, dtype=np.float32)
    v1 = v1 / np.linalg.norm(v1)

    with session_test() as s:
        s.add(
            FaceProfile(
                user_id=user_a.id,
                status=FACE_PROFILE_ACTIVE,
                method="UPLOAD",
                embedding=v1.tobytes(),
                version=1,
                has_consent=True,
                updated_at=utcnow(),
            )
        )
        s.commit()

    # 2. User B tải ảnh lên, fake_engine trả cùng vector v1
    fake_engine.custom_embedding = v1.copy()

    res_b = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_b}"},
        json={"imageBase64": tao_anh_hop_le_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res_b.status_code == 200
    b_data = res_b.json()
    assert b_data["status"] == "PENDING_VERIFICATION"
    # Phản hồi không được chứa bất kỳ thông tin nào của A
    assert user_a.id not in str(b_data)
    assert user_a.email not in str(b_data)
    assert user_a.full_name not in str(b_data)

    # 3. Admin kiểm tra danh sách chờ xác minh
    res_verifs = client.get("/api/admin/face-verifications", headers={"Authorization": f"Bearer {token_admin}"})
    assert res_verifs.status_code == 200
    v_item = next(v for v in res_verifs.json() if v["userId"] == user_b.id)
    assert v_item["reason"] == "DUPLICATE"
    assert v_item["similarity"] is not None
    assert v_item["similarity"] >= 0.99
    assert v_item["matched"] is not None
    assert v_item["matched"]["email"] == user_a.email
    assert v_item["matched"]["fullName"] == user_a.full_name

    # 4. A upload lại ảnh giống chính mình -> không tính là trùng với chính mình
    res_a_again = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"imageBase64": tao_anh_hop_le_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res_a_again.status_code == 200
    # Không trùng với CHÍNH MÌNH, nhưng trùng hồ sơ "Chờ xác minh" của B (cùng khuôn mặt): từ 31/10/2026 kiểm trùng
    # so cả hồ sơ PENDING_VERIFICATION — trước đó hai hồ sơ cùng một mặt đều đang chờ thì không bị phát hiện.
    res_verifs_2 = client.get("/api/admin/face-verifications", headers={"Authorization": f"Bearer {token_admin}"})
    v_item_a = next(v for v in res_verifs_2.json() if v["userId"] == user_a.id)
    assert v_item_a["reason"] == "DUPLICATE"
    assert v_item_a["matched"]["email"] == user_b.email  # trùng B, không phải chính A


def test_upload_never_becomes_active(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine
) -> None:
    """Ảnh tải lên không bao giờ thành ACTIVE, kể cả khi không trùng ai."""
    p1 = tao_user(session_test, email="p1@dau.edu.vn")
    token_p1 = dang_nhap_lay_token(client, p1.email)

    res = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": tao_anh_hop_le_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "PENDING_VERIFICATION"


def test_privacy_no_sensitive_fields_or_base64_in_logs(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine
) -> None:
    """Quy tắc riêng tư:
    - Không phản hồi nào có khóa chứa embedding, image, feature.
    - Nhật ký audit_logs không chứa chuỗi base64.
    """
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    p1 = tao_user(session_test, email="p1@dau.edu.vn")

    token_admin = dang_nhap_lay_token(client, admin.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)

    img_b64 = tao_anh_hop_le_base64()
    client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": img_b64, "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )

    # Kiểm tra các response
    resp_get = client.get("/api/me/face-profile", headers={"Authorization": f"Bearer {token_p1}"}).json()
    resp_admin_list = client.get("/api/face-profiles", headers={"Authorization": f"Bearer {token_admin}"}).json()
    resp_verifs = client.get("/api/admin/face-verifications", headers={"Authorization": f"Bearer {token_admin}"}).json()

    for r_data in [resp_get, resp_admin_list, resp_verifs]:
        text_content = str(r_data).lower()
        assert "embedding" not in text_content
        assert "imagebase64" not in text_content
        assert "feature" not in text_content

    # Tự xóa hồ sơ để sinh nhật ký
    client.delete("/api/me/face-profile", headers={"Authorization": f"Bearer {token_p1}"})

    # Vô hiệu hóa và xóa bằng admin
    # Tạo lại trước
    client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": img_b64, "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    client.post(
        f"/api/face-profiles/{p1.id}/disable",
        headers={"Authorization": f"Bearer {token_admin}"},
        json={"reason": "Vô hiệu hóa thử nghiệm"},
    )
    client.request(
        "DELETE",
        f"/api/face-profiles/{p1.id}",
        headers={"Authorization": f"Bearer {token_admin}"},
        json={"reason": "Xóa thử nghiệm"},
    )

    # Kiểm tra toàn bộ bảng audit_logs: không chứa chuỗi base64
    with session_test() as s:
        logs = s.execute(text("SELECT reason, target_label FROM audit_logs")).all()
        for l_reason, l_label in logs:
            assert "data:image" not in str(l_reason)
            assert "data:image" not in str(l_label)


def test_self_delete_flow_and_repeat_conflict(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine
) -> None:
    """Tự xóa:
    - Xong thì embedding trong database là null, hasConsent = false, version = 0.
    - Xóa lần hai -> 409 "Chưa có dữ liệu khuôn mặt để xóa."
    - Hồ sơ DISABLED: xóa đặc trưng nhưng giữ nguyên status DISABLED.
    """
    p1 = tao_user(session_test, email="p1@dau.edu.vn")
    token_p1 = dang_nhap_lay_token(client, p1.email)

    # 1. Chưa có dữ liệu tự xóa -> 409
    res_del_empty = client.delete("/api/me/face-profile", headers={"Authorization": f"Bearer {token_p1}"})
    assert res_del_empty.status_code == 409

    # 2. Upload thành công
    client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": tao_anh_hop_le_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )

    # 3. Tự xóa lần 1 -> 200
    res_del_1 = client.delete("/api/me/face-profile", headers={"Authorization": f"Bearer {token_p1}"})
    assert res_del_1.status_code == 200
    assert res_del_1.json()["status"] == "NOT_ENROLLED"
    assert res_del_1.json()["version"] == 0
    assert res_del_1.json()["hasConsent"] is False

    with session_test() as s:
        p = s.query(FaceProfile).filter(FaceProfile.user_id == p1.id).first()
        assert p.embedding is None
        assert p.has_consent is False

    # 4. Tự xóa lần 2 -> 409
    res_del_2 = client.delete("/api/me/face-profile", headers={"Authorization": f"Bearer {token_p1}"})
    assert res_del_2.status_code == 409

    # 5. Trường hợp hồ sơ DISABLED: upload -> admin disable -> user tự xóa
    client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": tao_anh_hop_le_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    with session_test() as s:
        p = s.query(FaceProfile).filter(FaceProfile.user_id == p1.id).first()
        p.status = FACE_PROFILE_DISABLED
        s.commit()

    # User tự xóa khi đang DISABLED -> status vẫn là DISABLED
    res_del_disabled = client.delete("/api/me/face-profile", headers={"Authorization": f"Bearer {token_p1}"})
    assert res_del_disabled.status_code == 200
    assert res_del_disabled.json()["status"] == "DISABLED"
    assert res_del_disabled.json()["hasConsent"] is False

    with session_test() as s:
        p = s.query(FaceProfile).filter(FaceProfile.user_id == p1.id).first()
        assert p.embedding is None
        assert p.status == FACE_PROFILE_DISABLED


def test_admin_permissions_validation_and_search(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine
) -> None:
    """Admin endpoints:
    - Thiếu lý do -> 400 details.reason
    - Người quản lý hoặc người tham gia gọi -> 403
    - Phân trang không trùng không sót
    - search=% không trả về tất cả
    """
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    org = tao_user(session_test, email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="Trần Văn Nam", email="nam@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Lê Thị Hoa", email="hoa@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_admin = dang_nhap_lay_token(client, admin.email)
    token_org = dang_nhap_lay_token(client, org.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)

    h_admin = {"Authorization": f"Bearer {token_admin}"}
    h_org = {"Authorization": f"Bearer {token_org}"}
    h_p1 = {"Authorization": f"Bearer {token_p1}"}

    # 1. Quyền: Người quản lý hoặc người tham gia gọi -> 403
    assert client.get("/api/face-profiles", headers=h_org).status_code == 403
    assert client.get("/api/face-profiles", headers=h_p1).status_code == 403
    assert client.get("/api/admin/face-verifications", headers=h_org).status_code == 403
    assert client.post(f"/api/face-profiles/{p1.id}/disable", headers=h_org, json={"reason": "Lý do hợp lệ"}).status_code == 403

    # 2. Thiếu lý do -> 400 details.reason
    res_short = client.post(f"/api/face-profiles/{p1.id}/disable", headers=h_admin, json={"reason": "abc"})
    assert res_short.status_code == 400
    assert "reason" in res_short.json().get("details", {})

    # 3. Phân trang
    res_page_1 = client.get("/api/face-profiles?page=1&pageSize=1", headers=h_admin).json()
    res_page_2 = client.get("/api/face-profiles?page=2&pageSize=1", headers=h_admin).json()
    assert res_page_1["total"] >= 2
    assert res_page_1["items"][0]["userId"] != res_page_2["items"][0]["userId"]

    # 4. Tìm kiếm search=% không trả về tất cả
    res_search_wildcard = client.get("/api/face-profiles?search=%", headers=h_admin).json()
    assert res_search_wildcard["total"] == 0

    # Tìm kiếm chính xác tên
    res_search_nam = client.get("/api/face-profiles?search=Trần Văn Nam", headers=h_admin).json()
    assert res_search_nam["total"] == 1
    assert res_search_nam["items"][0]["email"] == "nam@dau.edu.vn"


def test_overview_metrics_accurate_counts(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine
) -> None:
    """Tổng quan đếm đúng:
    - faceProfileActiveCount
    - faceProfileActivePercent
    - faceProfilePendingVerificationCount
    """
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    p1 = tao_user(session_test, email="p1@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, email="p2@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_admin = dang_nhap_lay_token(client, admin.email)
    h_admin = {"Authorization": f"Bearer {token_admin}"}

    # Ban đầu: cả 2 NOT_ENROLLED -> active=0, pending=0, percent=0
    ov_init = client.get("/api/admin/overview", headers=h_admin).json()
    assert ov_init["faceProfileActiveCount"] == 0
    assert ov_init["faceProfilePendingVerificationCount"] == 0
    assert ov_init["faceProfileActivePercent"] == 0.0

    # p1 upload -> pending=1, active=0
    token_p1 = dang_nhap_lay_token(client, p1.email)
    client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_p1}"},
        json={"imageBase64": tao_anh_hop_le_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )

    ov_1 = client.get("/api/admin/overview", headers=h_admin).json()
    assert ov_1["faceProfileActiveCount"] == 0
    assert ov_1["faceProfilePendingVerificationCount"] == 1
    assert ov_1["faceProfileActivePercent"] == 0.0

    # Set p2 thành ACTIVE trực tiếp trong DB -> active=1/2 = 50.0%
    with session_test() as s:
        s.add(
            FaceProfile(
                user_id=p2.id,
                status=FACE_PROFILE_ACTIVE,
                method="UPLOAD",
                embedding=b"1" * 512,
                version=1,
                has_consent=True,
                updated_at=utcnow(),
            )
        )
        s.commit()

    ov_2 = client.get("/api/admin/overview", headers=h_admin).json()
    assert ov_2["faceProfileActiveCount"] == 1
    assert ov_2["faceProfilePendingVerificationCount"] == 1
    assert ov_2["faceProfileActivePercent"] == 50.0


def test_real_model_detection_with_synthetic_blank_image() -> None:
    """Một test chạy mô hình thật (Mục 6):
    Ảnh xám tổng hợp bằng numpy (không phải ảnh mặt người) -> NO_FACE.
    Gọi pytest.skip nếu thiếu file mô hình.
    """
    m_dir = Path(settings.FACE_MODEL_DIR)
    yunet_path = m_dir / "face_detection_yunet_2023mar.onnx"
    sface_path = m_dir / "face_recognition_sface_2021dec.onnx"

    if not yunet_path.exists() or not sface_path.exists():
        pytest.skip("Thiếu file mô hình ONNX trong thư mục ai_models. Bỏ qua test mô hình thật.")

    real_engine = FaceEngine()
    # Tạo ảnh xám tổng hợp 320x320 pixel không có mặt người
    anh_tong_hop = np.zeros((320, 320, 3), dtype=np.uint8)

    res = real_engine.phan_tich(anh_tong_hop)
    assert res.van_de == ISSUE_NO_FACE
    assert res.dac_trung is None


# ===========================================================================
# HỒI QUY sau đánh giá chức năng 10
def test_tai_len_song_song_cung_nguoi_khong_loi_500(
    client: TestClient, session_test: sessionmaker[Session], fake_engine: FakeFaceEngine
) -> None:
    """5 lần tải lên cùng lúc của CÙNG một người: tất cả 200, đúng 1 dòng face_profiles, version = 5."""
    from concurrent.futures import ThreadPoolExecutor

    p = tao_user(session_test, email="songsong@dau.edu.vn")
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, p.email)}"}
    body = {"imageBase64": tao_anh_hop_le_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION}

    with ThreadPoolExecutor(max_workers=5) as ex:
        ma = list(ex.map(lambda _: client.post("/api/me/face-profile/upload", headers=h, json=body).status_code, range(5)))
    assert ma == [200] * 5
    with session_test() as s:
        assert s.execute(text("SELECT count(*) FROM face_profiles WHERE user_id = :u"), {"u": p.id}).scalar() == 1
        assert s.execute(text("SELECT version FROM face_profiles WHERE user_id = :u"), {"u": p.id}).scalar() == 5
        assert s.execute(text("SELECT count(*) FROM face_verifications WHERE user_id = :u"), {"u": p.id}).scalar() == 1


def test_mo_hinh_that_nhieu_luong_khong_sap() -> None:
    """Mô hình OpenCV dùng chung giữa nhiều luồng từng làm CHẾT tiến trình. Có khóa thì 8 luồng x 300 lần
    gọi (3 kích thước ảnh khác nhau) không lỗi. Nếu khóa bị gỡ, cả tiến trình pytest sẽ chết ở test này."""
    from concurrent.futures import ThreadPoolExecutor

    from app.ai.face_engine import FaceEngine, YUNET_FILENAME, SFACE_FILENAME
    from pathlib import Path

    thu_muc = Path(settings.FACE_MODEL_DIR)
    if not (thu_muc / YUNET_FILENAME).exists() or not (thu_muc / SFACE_FILENAME).exists():
        pytest.skip("Thiếu file mô hình ONNX trong thư mục ai_models.")

    engine = FaceEngine()
    cac_anh = [
        np.full((480, 640, 3), 120, np.uint8),
        np.full((240, 320, 3), 120, np.uint8),
        np.full((600, 450, 3), 120, np.uint8),
    ]
    loi: list[str] = []

    def chay(i: int) -> None:
        try:
            assert engine.phan_tich(cac_anh[i % 3]).van_de == ISSUE_NO_FACE
        except Exception as exc:  # gom lại để báo một lần
            loi.append(repr(exc))

    with ThreadPoolExecutor(max_workers=8) as ex:
        list(ex.map(chay, range(300)))
    assert loi == []


def test_danh_sach_admin_dung_phan_trang_chung(
    client: TestClient, session_test: sessionmaker[Session]
) -> None:
    """sort sai -> 400 như mọi danh sách khác; pageSize tới 200 được nhận; quá 200 -> 400."""
    admin = tao_user(session_test, email="admin.ds@dau.edu.vn", roles=[ROLE_ADMIN])
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, admin.email)}"}
    assert client.get("/api/face-profiles?sort=matKhau:asc", headers=h).status_code == 400
    assert client.get("/api/face-profiles?sort=fullName", headers=h).status_code == 400
    assert client.get("/api/face-profiles?pageSize=200", headers=h).status_code == 200
    assert client.get("/api/face-profiles?pageSize=201", headers=h).status_code == 400
    assert client.get("/api/face-profiles?sort=organization:desc", headers=h).status_code == 200


def test_tu_xoa_ho_so_bi_vo_hieu_hoa_lan_hai_tra_409(
    client: TestClient, session_test: sessionmaker[Session], fake_engine: FakeFaceEngine
) -> None:
    """Hồ sơ DISABLED tự xóa: lần đầu xóa đặc trưng và giữ DISABLED; lần hai không còn gì để xóa -> 409."""
    admin = tao_user(session_test, email="admin.vh@dau.edu.vn", roles=[ROLE_ADMIN])
    p = tao_user(session_test, email="bivohieu@dau.edu.vn")
    h_p = {"Authorization": f"Bearer {dang_nhap_lay_token(client, p.email)}"}
    h_a = {"Authorization": f"Bearer {dang_nhap_lay_token(client, admin.email)}"}
    body = {"imageBase64": tao_anh_hop_le_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION}
    assert client.post("/api/me/face-profile/upload", headers=h_p, json=body).status_code == 200
    assert client.post(f"/api/face-profiles/{p.id}/disable", headers=h_a, json={"reason": "Nghi dùng ảnh người khác"}).status_code == 200

    lan_1 = client.delete("/api/me/face-profile", headers=h_p)
    assert lan_1.status_code == 200
    assert lan_1.json()["status"] == "DISABLED"
    assert client.delete("/api/me/face-profile", headers=h_p).status_code == 409


def test_admin_xoa_ho_so_bi_vo_hieu_hoa_ve_chua_dang_ky(
    client: TestClient, session_test: sessionmaker[Session], fake_engine: FakeFaceEngine
) -> None:
    """Admin xóa hồ sơ DISABLED -> về NOT_ENROLLED (khác người dùng tự xóa, vốn giữ DISABLED).

    Khóa hành vi của nhánh `giu_disabled=False` trong `xoa_dac_trung`: đổi nhầm tham số thì test này đỏ.
    """
    admin = tao_user(session_test, email="admin.xoa@dau.edu.vn", roles=[ROLE_ADMIN])
    p = tao_user(session_test, email="bixoa@dau.edu.vn")
    h_p = {"Authorization": f"Bearer {dang_nhap_lay_token(client, p.email)}"}
    h_a = {"Authorization": f"Bearer {dang_nhap_lay_token(client, admin.email)}"}
    body = {"imageBase64": tao_anh_hop_le_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION}
    assert client.post("/api/me/face-profile/upload", headers=h_p, json=body).status_code == 200
    assert client.post(f"/api/face-profiles/{p.id}/disable", headers=h_a, json={"reason": "Nghi dùng ảnh người khác"}).status_code == 200

    res = client.request("DELETE", f"/api/face-profiles/{p.id}", headers=h_a, json={"reason": "Xóa theo yêu cầu"})
    assert res.status_code == 200
    assert res.json()["status"] == FACE_PROFILE_NOT_ENROLLED

    with session_test() as s:
        ho_so = s.query(FaceProfile).options(undefer(FaceProfile.embedding)).filter(FaceProfile.user_id == p.id).one()
        assert ho_so.status == FACE_PROFILE_NOT_ENROLLED
        assert ho_so.embedding is None
        assert ho_so.method is None
        assert ho_so.has_consent is False


def _gui_live_kem_ve(
    client: TestClient,
    session_test: sessionmaker[Session],
    user: User,
    token: str,
    vector_anh: np.ndarray,
) -> dict:
    """Tạo vé LivenessToken và gửi ảnh trực tiếp qua POST /api/me/face-profile."""
    ve = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(ve.encode()).hexdigest()
    with session_test() as s:
        s.add(
            LivenessToken(
                token_hash=token_hash,
                user_id=user.id,
                sample_embedding=vector_anh.tobytes(),
                expires_at=utcnow() + timedelta(seconds=180),
            )
        )
        s.commit()
    res = client.post(
        "/api/me/face-profile",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "imageBase64": tao_anh_hop_le_base64(),
            "livenessToken": ve,
            "consentAccepted": True,
            "consentVersion": settings.FACE_CONSENT_VERSION,
        },
    )
    assert res.status_code == 200, res.text
    return res.json()


# =========================================================================
# Kiểm thử B8 / A1: Tách ngưỡng kiểm trùng FACE_DUPLICATE_THRESHOLD
# =========================================================================


def test_duplicate_threshold_default_at_exact_threshold(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine
) -> None:
    """Tình huống 1: Giữ mặc định (0.363), độ giống sát ngưỡng với tài khoản khác -> PENDING_VERIFICATION, lý do DUPLICATE.

    Sai số float32 làm độ giống thành 0.36300000548, nhỉnh hơn ngưỡng một chút, nên ca này KHÔNG kiểm được phép so `>=`:
    biên đúng bằng ngưỡng nằm ở test_duplicate_threshold_bien_dung_bang_nguong.
    """
    admin = tao_user(session_test, email="admin.dup1@dau.edu.vn", roles=[ROLE_ADMIN])
    user_a = tao_user(session_test, full_name="Người A", email="a.dup1@dau.edu.vn")
    user_b = tao_user(session_test, full_name="Người B", email="b.dup1@dau.edu.vn")
    token_b = dang_nhap_lay_token(client, user_b.email)
    token_admin = dang_nhap_lay_token(client, admin.email)

    e0 = np.zeros(128, dtype=np.float32)
    e0[0] = 1.0
    with session_test() as s:
        s.add(
            FaceProfile(
                user_id=user_a.id,
                status=FACE_PROFILE_ACTIVE,
                method="LIVE",
                embedding=e0.tobytes(),
                version=1,
                has_consent=True,
                updated_at=utcnow(),
            )
        )
        s.commit()

    # User B gửi ảnh có độ giống đúng bằng 0.363 với e0
    v_0363 = np.zeros(128, dtype=np.float32)
    v_0363[0] = np.float32(0.363)
    v_0363[1] = np.sqrt(np.float32(1.0) - np.float32(0.363) ** 2)
    fake_engine.custom_embedding = v_0363.copy()

    res_b = client.post(
        "/api/me/face-profile/upload",
        headers={"Authorization": f"Bearer {token_b}"},
        json={"imageBase64": tao_anh_hop_le_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION},
    )
    assert res_b.status_code == 200
    assert res_b.json()["status"] == "PENDING_VERIFICATION"

    res_verifs = client.get("/api/admin/face-verifications", headers={"Authorization": f"Bearer {token_admin}"})
    assert res_verifs.status_code == 200
    v_item = next(v for v in res_verifs.json() if v["userId"] == user_b.id)
    assert v_item["reason"] == "DUPLICATE"
    assert v_item["matched"] is not None
    assert v_item["matched"]["email"] == user_a.email


def test_duplicate_threshold_bien_dung_bang_nguong(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Độ giống ĐÚNG BẰNG ngưỡng vẫn tính là trùng (phép so `>=`).

    Dùng 0.5 vì số này biểu diễn chính xác trong float32: vector (0.5, 0.5, 0.5, 0.5) có độ dài đúng 1.
    """
    monkeypatch.setattr(settings, "FACE_DUPLICATE_THRESHOLD", 0.5)
    user_a = tao_user(session_test, email="a.bien@dau.edu.vn")
    user_b = tao_user(session_test, email="b.bien@dau.edu.vn")
    token_b = dang_nhap_lay_token(client, user_b.email)

    e0 = np.zeros(128, dtype=np.float32)
    e0[0] = 1.0
    with session_test() as s:
        s.add(
            FaceProfile(
                user_id=user_a.id,
                status=FACE_PROFILE_ACTIVE,
                method="LIVE",
                embedding=e0.tobytes(),
                version=1,
                has_consent=True,
                updated_at=utcnow(),
            )
        )
        s.commit()

    v_bien = np.zeros(128, dtype=np.float32)
    v_bien[:4] = 0.5
    assert fake_engine.do_giong(e0, v_bien) == 0.5
    fake_engine.custom_embedding = v_bien.copy()

    b_data = _gui_live_kem_ve(client, session_test, user_b, token_b, v_bien)

    assert b_data["status"] == "PENDING_VERIFICATION"
    with session_test() as s:
        assert s.query(FaceVerification).filter(FaceVerification.user_id == user_b.id).one().reason == "DUPLICATE"


def test_duplicate_threshold_higher_similarity_below_threshold_live(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Tình huống 2: Ngưỡng trùng đặt 0.6, độ giống 0.5 (< 0.6), chụp trực tiếp -> ACTIVE, không báo trùng."""
    monkeypatch.setattr(settings, "FACE_DUPLICATE_THRESHOLD", 0.6)

    user_a = tao_user(session_test, email="a.dup2@dau.edu.vn")
    user_b = tao_user(session_test, email="b.dup2@dau.edu.vn")
    token_b = dang_nhap_lay_token(client, user_b.email)

    e0 = np.zeros(128, dtype=np.float32)
    e0[0] = 1.0
    with session_test() as s:
        s.add(
            FaceProfile(
                user_id=user_a.id,
                status=FACE_PROFILE_ACTIVE,
                method="LIVE",
                embedding=e0.tobytes(),
                version=1,
                has_consent=True,
                updated_at=utcnow(),
            )
        )
        s.commit()

    # User B có vector độ giống 0.5 so với e0 (0.5 < 0.6)
    v_05 = np.zeros(128, dtype=np.float32)
    v_05[0] = np.float32(0.5)
    v_05[1] = np.sqrt(np.float32(1.0) - np.float32(0.5) ** 2)
    fake_engine.custom_embedding = v_05.copy()

    b_data = _gui_live_kem_ve(client, session_test, user_b, token_b, v_05)
    assert b_data["status"] == "ACTIVE"

    with session_test() as s:
        verif = s.query(FaceVerification).filter(FaceVerification.user_id == user_b.id).first()
        assert verif is None


def test_duplicate_threshold_higher_similarity_above_threshold(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Tình huống 3: Ngưỡng trùng đặt 0.6, độ giống 0.7 (>= 0.6) -> PENDING_VERIFICATION, lý do DUPLICATE."""
    monkeypatch.setattr(settings, "FACE_DUPLICATE_THRESHOLD", 0.6)

    admin = tao_user(session_test, email="admin.dup3@dau.edu.vn", roles=[ROLE_ADMIN])
    user_a = tao_user(session_test, email="a.dup3@dau.edu.vn")
    user_b = tao_user(session_test, email="b.dup3@dau.edu.vn")
    token_b = dang_nhap_lay_token(client, user_b.email)
    token_admin = dang_nhap_lay_token(client, admin.email)

    e0 = np.zeros(128, dtype=np.float32)
    e0[0] = 1.0
    with session_test() as s:
        s.add(
            FaceProfile(
                user_id=user_a.id,
                status=FACE_PROFILE_ACTIVE,
                method="LIVE",
                embedding=e0.tobytes(),
                version=1,
                has_consent=True,
                updated_at=utcnow(),
            )
        )
        s.commit()

    # User B có vector độ giống 0.7 so với e0 (0.7 >= 0.6)
    v_07 = np.zeros(128, dtype=np.float32)
    v_07[0] = np.float32(0.7)
    v_07[1] = np.sqrt(np.float32(1.0) - np.float32(0.7) ** 2)
    fake_engine.custom_embedding = v_07.copy()

    b_data = _gui_live_kem_ve(client, session_test, user_b, token_b, v_07)
    assert b_data["status"] == "PENDING_VERIFICATION"

    res_verifs = client.get("/api/admin/face-verifications", headers={"Authorization": f"Bearer {token_admin}"})
    assert res_verifs.status_code == 200
    v_item = next(v for v in res_verifs.json() if v["userId"] == user_b.id)
    assert v_item["reason"] == "DUPLICATE"
    assert v_item["matched"] is not None
    assert v_item["matched"]["email"] == user_a.email


def test_duplicate_threshold_does_not_affect_face_change_lock(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Tình huống 4: Ngưỡng trùng đặt 0.6, hồ sơ ACTIVE gửi mặt độ giống 0.5 so với mặt cũ.
    Khóa đổi mặt không đổi: vẫn tính theo FACE_MATCH_THRESHOLD (0.363), vì 0.5 >= 0.363 nên giữ ACTIVE."""
    monkeypatch.setattr(settings, "FACE_DUPLICATE_THRESHOLD", 0.6)

    user_a = tao_user(session_test, email="a.doimat@dau.edu.vn")
    token_a = dang_nhap_lay_token(client, user_a.email)

    e0 = np.zeros(128, dtype=np.float32)
    e0[0] = 1.0
    with session_test() as s:
        s.add(
            FaceProfile(
                user_id=user_a.id,
                status=FACE_PROFILE_ACTIVE,
                method="LIVE",
                embedding=e0.tobytes(),
                version=1,
                has_consent=True,
                updated_at=utcnow(),
            )
        )
        s.commit()

    # A chụp trực tiếp gửi mặt mới có độ giống 0.5 so với mặt cũ e0
    # 0.5 >= FACE_MATCH_THRESHOLD (0.363) -> không kích hoạt khóa đổi mặt
    # Không có hồ sơ người khác trùng -> hồ sơ phải giữ ACTIVE
    v_05 = np.zeros(128, dtype=np.float32)
    v_05[0] = np.float32(0.5)
    v_05[1] = np.sqrt(np.float32(1.0) - np.float32(0.5) ** 2)
    fake_engine.custom_embedding = v_05.copy()

    a_data = _gui_live_kem_ve(client, session_test, user_a, token_a, v_05)
    assert a_data["status"] == "ACTIVE"

    with session_test() as s:
        ho_so = s.query(FaceProfile).filter(FaceProfile.user_id == user_a.id).one()
        assert ho_so.status == FACE_PROFILE_ACTIVE
        verif = s.query(FaceVerification).filter(FaceVerification.user_id == user_a.id).first()
        assert verif is None


def test_duplicate_threshold_validation_smaller_than_match_threshold() -> None:
    """Tình huống 5: FACE_DUPLICATE_THRESHOLD nhỏ hơn FACE_MATCH_THRESHOLD thì Settings báo lỗi."""
    with pytest.raises(ValidationError) as exc_info:
        Settings(
            DATABASE_URL="postgresql+psycopg://u:p@localhost:5432/db",
            DATABASE_URL_TEST="postgresql+psycopg://u:p@localhost:5432/db_test",
            JWT_SECRET="12345678901234567890123456789012",
            FACE_MATCH_THRESHOLD=0.363,
            FACE_DUPLICATE_THRESHOLD=0.300,
        )
    err_str = str(exc_info.value)
    assert "FACE_DUPLICATE_THRESHOLD" in err_str
    assert "FACE_MATCH_THRESHOLD" in err_str


# =========================================================================
# M7 (04/12/2026): chọn mô hình trích đặc trưng — SFACE | MOBILEFACENET
# =========================================================================


def test_m7_nguong_theo_mo_hinh(monkeypatch: pytest.MonkeyPatch) -> None:
    """nguong_khop / nguong_trung đổi theo FACE_RECOGNIZER; mặc định vẫn là SFace 0.363."""
    assert settings.FACE_RECOGNIZER == "SFACE"
    assert settings.nguong_khop == settings.FACE_MATCH_THRESHOLD
    assert settings.nguong_trung == settings.FACE_DUPLICATE_THRESHOLD
    monkeypatch.setattr(settings, "FACE_RECOGNIZER", "MOBILEFACENET")
    assert settings.nguong_khop == settings.MOBILEFACENET_MATCH_THRESHOLD == 0.315
    assert settings.nguong_trung == settings.MOBILEFACENET_DUPLICATE_THRESHOLD


def test_m7_cau_hinh_sai_bao_loi() -> None:
    """Tên mô hình lạ hoặc ngưỡng trùng MobileFaceNet nhỏ hơn ngưỡng khớp -> Settings không khởi tạo được."""
    goc = {
        "DATABASE_URL": "postgresql+psycopg://u:p@localhost:5432/db",
        "DATABASE_URL_TEST": "postgresql+psycopg://u:p@localhost:5432/db_test",
        "JWT_SECRET": "12345678901234567890123456789012",
    }
    with pytest.raises(ValidationError):
        Settings(**goc, FACE_RECOGNIZER="ARCFACE")  # type: ignore[arg-type]
    with pytest.raises(ValidationError) as exc:
        Settings(**goc, MOBILEFACENET_MATCH_THRESHOLD=0.4, MOBILEFACENET_DUPLICATE_THRESHOLD=0.3)
    assert "MOBILEFACENET_DUPLICATE_THRESHOLD" in str(exc.value)


def test_m7_kiem_trung_bo_qua_ho_so_khac_mo_hinh(
    session_test: sessionmaker[Session], client: TestClient, fake_engine: FakeFaceEngine
) -> None:
    """Hồ sơ A do MobileFaceNet tạo, B gửi bằng SFace với vector trùng khít: KHÔNG coi là trùng (khác không gian vector,
    độ giống vô nghĩa) -> B chụp trực tiếp thành ACTIVE, và hồ sơ B ghi đúng mô hình SFACE."""
    user_a = tao_user(session_test, full_name="Người A", email="a.m7@dau.edu.vn")
    user_b = tao_user(session_test, full_name="Người B", email="b.m7@dau.edu.vn")
    with session_test() as s:
        s.add(FaceProfile(
            user_id=user_a.id, status=FACE_PROFILE_ACTIVE, method="LIVE", embedding=fake_engine.fixed_embedding.tobytes(),
            embedding_model="MOBILEFACENET", version=1, has_consent=True, updated_at=utcnow(),
        ))
        s.commit()
    with session_test() as s:
        nguoi_b = s.get(User, user_b.id)
        assert nguoi_b is not None
        ket_qua = _luu_ho_so(s, nguoi_b, fake_engine.fixed_embedding, "LIVE", settings.FACE_CONSENT_VERSION, fake_engine)
        s.commit()
    assert ket_qua.status == FACE_PROFILE_ACTIVE
    with session_test() as s:
        assert s.get(FaceProfile, user_b.id).embedding_model == "SFACE"  # type: ignore[union-attr]
        assert s.query(FaceVerification).filter(FaceVerification.user_id == user_b.id).first() is None


def test_m7_doi_mo_hinh_gui_lai_khong_tinh_doi_mat(
    session_test: sessionmaker[Session], fake_engine: FakeFaceEngine
) -> None:
    """Hồ sơ ACTIVE cũ do SFace tạo; máy chủ đã chuyển sang MobileFaceNet nên người đó gửi lại bằng mô hình mới. Vector mới
    không so được với vector cũ -> KHÔNG gắn FACE_CHANGED (nếu không cả trường phải đối chiếu tại sự kiện); hồ sơ ghi
    mô hình mới."""
    p = tao_user(session_test, email="doi.mo.hinh@dau.edu.vn")
    cu = np.zeros(128, dtype=np.float32)
    cu[5] = 1.0
    with session_test() as s:
        s.add(FaceProfile(
            user_id=p.id, status=FACE_PROFILE_ACTIVE, method="LIVE", embedding=cu.tobytes(),
            version=1, has_consent=True, updated_at=utcnow(),
        ))
        s.commit()
    fake_engine.ten_mo_hinh = "MOBILEFACENET"
    with session_test() as s:
        nguoi = s.get(User, p.id)
        assert nguoi is not None
        ket_qua = _luu_ho_so(s, nguoi, fake_engine.fixed_embedding, "LIVE", settings.FACE_CONSENT_VERSION, fake_engine)
        s.commit()
    assert ket_qua.status == FACE_PROFILE_ACTIVE
    with session_test() as s:
        assert s.get(FaceProfile, p.id).embedding_model == "MOBILEFACENET"  # type: ignore[union-attr]


def test_m7_thieu_tep_mobilefacenet_bao_ro(tmp_path: Path) -> None:
    """FACE_RECOGNIZER=MOBILEFACENET mà chưa có tệp ONNX -> lỗi nói rõ cách xuất tệp, không phải câu chung chung."""
    from app.core.errors import InternalServerException

    with pytest.raises(InternalServerException) as exc:
        FaceEngine(model_dir=str(tmp_path), mo_hinh="MOBILEFACENET")
    assert "xuat_onnx_backend" in str(exc.value.message)


def test_m7_mobilefacenet_that_nap_duoc() -> None:
    """Tệp mobilefacenet_dau.onnx thật (không vào git) nạp được bằng FaceRecognizerSF: ra 128 số, ảnh không có mặt ->
    NO_FACE như SFace. Thiếu tệp thì bỏ qua."""
    from app.ai.face_engine import YUNET_FILENAME

    thu_muc = Path(settings.FACE_MODEL_DIR)
    if not (thu_muc / YUNET_FILENAME).exists() or not (thu_muc / settings.MOBILEFACENET_FILENAME).exists():
        pytest.skip("Chưa có mobilefacenet_dau.onnx trong ai_models.")
    engine = FaceEngine(mo_hinh="MOBILEFACENET")
    assert engine.ten_mo_hinh == "MOBILEFACENET"
    anh = cv2.GaussianBlur(np.random.default_rng(1).integers(0, 256, (112, 112, 3), dtype=np.uint8), (5, 5), 0)
    assert engine.recognizer.feature(anh).size == 128
    assert engine.phan_tich(np.full((480, 640, 3), 120, np.uint8)).van_de == ISSUE_NO_FACE
