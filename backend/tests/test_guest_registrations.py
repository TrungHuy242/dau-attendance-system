"""Kiểm thử đăng ký KHÁCH qua link / QR (docs/05 v0.2) — không mã email.

Đi đúng đường màn hình (CLAUDE.md mục 12): GET /public/events -> lấy id TỪ PHẢN HỒI -> gửi biểu mẫu khách
-> (được cấp phiên) GET /me/registrations thấy đúng sự kiện -> gửi ảnh -> hồ sơ "Chờ xác minh" lý do GUEST.
"""

import base64
import uuid
from datetime import timedelta
from typing import Generator

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.ai.face_engine import BaseFaceEngine, KetQuaPhanTich, get_face_engine
from app.core.config import settings
from app.core.security import REFRESH_COOKIE_NAME, hash_password
from app.core.time import utcnow
from app.main import app as ung_dung
from app.models.event import AUDIENCE_INTERNAL, AUDIENCE_PUBLIC, VENUE_TYPE_INDOOR, Event
from app.models.face_profile import FACE_PROFILE_PENDING_VERIFICATION, FaceProfile, FaceVerification
from app.models.registration import Registration
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User
from app.services.guest_registration_service import xoa_gioi_han_ip

TRUONG_KET_QUA = {"outcome", "eventId", "registeredAt", "accountCreated", "signedIn", "schoolAccount", "accessToken", "user"}


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(
                text(
                    "TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, face_verifications, "
                    "face_consents, face_profiles, attendance_records, checkin_sessions, registrations, events CASCADE"
                )
            )
            s.execute(text("DELETE FROM users"))
            s.commit()
        client.cookies.clear()
        xoa_gioi_han_ip()

    _don()
    yield
    _don()


class FakeFaceEngine(BaseFaceEngine):
    """Luôn ra một khuôn mặt hợp lệ, không cần mô hình ONNX."""

    def phan_tich(self, anh: np.ndarray) -> KetQuaPhanTich:
        v = np.ones(128, dtype=np.float32)
        return KetQuaPhanTich(van_de=None, dac_trung=v / np.linalg.norm(v))

    def do_giong(self, a: np.ndarray, b: np.ndarray) -> float:
        return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b)))


@pytest.fixture
def engine_gia() -> Generator[None, None, None]:
    ung_dung.dependency_overrides[get_face_engine] = lambda: FakeFaceEngine()
    yield
    ung_dung.dependency_overrides.pop(get_face_engine, None)


def anh_base64() -> str:
    anh = np.full((480, 640, 3), 200, dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", anh)
    assert ok
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode()


def tao_user(session_test, email: str, *, roles=None, is_guest=False, has_password=True, is_active=True, ten="Người Có Sẵn") -> User:
    with session_test() as s:
        u = User(
            full_name=ten,
            email=email,
            hashed_password=hash_password("password123"),
            has_password=has_password,
            is_guest=is_guest,
            roles=roles or [ROLE_PARTICIPANT],
            organization="Khoa Kiến trúc",
            email_verified=not is_guest,
            is_active=is_active,
            must_change_password=False,
            token_version=1,
        )
        s.add(u)
        s.commit()
        s.refresh(u)
        return u


def tao_su_kien(session_test, organizer_id: str, *, published=True, audience=AUDIENCE_PUBLIC, capacity=50, starts_in_hours=24.0, deadline_in_hours=None) -> str:
    now = utcnow()
    starts = now + timedelta(hours=starts_in_hours)
    with session_test() as s:
        ev = Event(
            code=f"SK-K-{uuid.uuid4().hex[:8]}",
            name="Hội thảo đăng ký khách",
            starts_at=starts,
            ends_at=starts + timedelta(hours=3),
            registration_deadline=(now + timedelta(hours=deadline_in_hours)) if deadline_in_hours is not None else starts,
            venue_name="Hội trường A",
            venue_type=VENUE_TYPE_INDOOR,
            audience=audience,
            capacity=capacity,
            published_at=now - timedelta(days=1) if published else None,
            organizer_id=organizer_id,
        )
        s.add(ev)
        s.commit()
        return ev.id


@pytest.fixture
def ql(session_test) -> User:
    return tao_user(session_test, "quanly.khach@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])


def form(email: str = "khach.moi@truong-ngoai.test", **them) -> dict:
    return {"fullName": "Lê Khách Mới", "email": email, "organization": "Công ty Thử Nghiệm", "phone": None, **them}


def dang_ky(client: TestClient, event_id: str, **kw):
    return client.post(f"/api/public/events/{event_id}/guest-registrations", json=form(**kw))


# -------------------------------------------------------------------------
# Luồng chính
# -------------------------------------------------------------------------

def test_khach_moi_di_dung_duong_man_hinh_roi_gui_anh(client, session_test, ql, engine_gia):
    """Danh sách -> id từ phản hồi -> form -> tạo tài khoản khách + phiên -> thấy đăng ký -> gửi ảnh -> Chờ xác minh."""
    tao_su_kien(session_test, ql.id)
    event_id = client.get("/api/public/events").json()[0]["id"]

    res = dang_ky(client, event_id)
    assert res.status_code == 201, res.text
    kq = res.json()
    assert set(kq) == TRUONG_KET_QUA
    assert kq["outcome"] == "REGISTERED" and kq["accountCreated"] is True and kq["signedIn"] is True
    assert kq["user"]["isGuest"] is True and kq["user"]["hasPassword"] is False and kq["user"]["emailVerified"] is False
    assert "refresh_token" in res.headers.get("set-cookie", "")

    h = {"Authorization": f"Bearer {kq['accessToken']}"}
    assert [r["event"]["id"] for r in client.get("/api/me/registrations", headers=h).json()] == [event_id]

    # Khách chưa xác nhận email VẪN gửi được ảnh, và ảnh luôn "Chờ xác minh" lý do GUEST
    body = {"imageBase64": anh_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION}
    gui = client.post("/api/me/face-profile/upload", headers=h, json=body)
    assert gui.status_code == 200, gui.text
    assert gui.json()["status"] == FACE_PROFILE_PENDING_VERIFICATION
    with session_test() as s:
        v = s.query(FaceVerification).filter(FaceVerification.user_id == kq["user"]["id"]).one()
        assert v.reason == "GUEST"


def test_anh_chup_truc_tiep_cua_khach_cung_cho_xac_minh(session_test, ql):
    """LIVE của khách KHÔNG thành ACTIVE: chụp trực tiếp chỉ chứng minh người thật, không chứng minh đúng tên."""
    from app.services.face_profile_service import _luu_ho_so

    khach = tao_user(session_test, "khach.live@truong-ngoai.test", is_guest=True, has_password=False)
    v = np.ones(128, dtype=np.float32)
    with session_test() as s:
        u = s.get(User, khach.id)
        kq = _luu_ho_so(s, u, v / np.linalg.norm(v), "LIVE", settings.FACE_CONSENT_VERSION, FakeFaceEngine())
        assert kq.status == FACE_PROFILE_PENDING_VERIFICATION
        assert s.query(FaceVerification).filter(FaceVerification.user_id == khach.id).one().reason == "GUEST"


def test_tai_khoan_tu_tao_chua_xac_nhan_email_van_bi_chan_gui_anh(client, session_test, engine_gia):
    """BR-03 giữ nguyên cho tài khoản KHÔNG phải khách."""
    u = tao_user(session_test, "tu.tao@dau.edu.vn")
    with session_test() as s:
        s.get(User, u.id).email_verified = False
        s.commit()
    tok = client.post("/api/auth/login", json={"email": u.email, "password": "password123"}).json()["accessToken"]
    body = {"imageBase64": anh_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION}
    res = client.post("/api/me/face-profile/upload", headers={"Authorization": f"Bearer {tok}"}, json=body)
    assert res.status_code == 422


def test_email_tai_khoan_truong_ho_ten_khop_ghi_vao_tai_khoan_khong_cap_phien(client, session_test, ql):
    """Nguyên tắc 1 (v0.3): email trùng tài khoản trường + họ tên khớp -> ghi đăng ký vào tài khoản đó.
    Không cấp phiên, không sửa thông tin tài khoản. Khớp không phân biệt hoa thường / khoảng trắng thừa."""
    sv = tao_user(session_test, "huy.that@dau.edu.vn", ten="Trương Minh Huy")
    event_id = tao_su_kien(session_test, ql.id)
    res = dang_ky(client, event_id, email="HUY.that@dau.edu.vn", fullName="  trương   minh HUY ", organization="Đơn vị gõ khác")
    assert res.status_code == 201, res.text
    kq = res.json()
    assert kq["outcome"] == "REGISTERED" and kq["schoolAccount"] is True
    assert kq["accountCreated"] is False and kq["signedIn"] is False
    assert kq["accessToken"] is None and kq["user"] is None
    assert REFRESH_COOKIE_NAME not in client.cookies
    with session_test() as s:
        u = s.get(User, sv.id)
        assert u.full_name == "Trương Minh Huy" and u.organization == "Khoa Kiến trúc"  # không bị sửa
        assert s.query(Registration).filter(Registration.participant_id == sv.id).count() == 1
        assert s.query(User).count() == 2  # ql + sv — không tạo tài khoản khách

    lan2 = dang_ky(client, event_id, email="huy.that@dau.edu.vn", fullName="Trương Minh Huy").json()
    assert lan2["outcome"] == "ALREADY_REGISTERED" and lan2["schoolAccount"] is True


def test_email_tai_khoan_truong_ho_ten_khong_khop_bi_chan(client, session_test, ql):
    """Gõ email của bạn khác mà sai tên -> chặn, lỗi gắn ô Họ tên; dấu khác cũng là khác (Hà ≠ Hạ)."""
    tao_user(session_test, "ha.that@dau.edu.vn", ten="Nguyễn Thu Hà")
    event_id = tao_su_kien(session_test, ql.id)
    for ten in ("Tên Khác", "Nguyễn Thu Hạ"):
        res = dang_ky(client, event_id, email="ha.that@dau.edu.vn", fullName=ten)
        assert res.status_code == 422, res.text
        assert "fullName" in res.json()["details"]
    with session_test() as s:
        assert s.query(Registration).count() == 0


def test_tai_khoan_truong_bi_khoa_bi_chan(client, session_test, ql):
    tao_user(session_test, "sv.khoa@dau.edu.vn", ten="Sinh Viên Khóa", is_active=False)
    event_id = tao_su_kien(session_test, ql.id)
    assert dang_ky(client, event_id, email="sv.khoa@dau.edu.vn", fullName="Sinh Viên Khóa").status_code == 422


def test_khach_quay_lai_ghi_dang_ky_nhung_khong_cap_phien(client, session_test, ql):
    """Nguyên tắc 2: email khách đã có -> ghi đăng ký, KHÔNG cấp phiên, KHÔNG đổi họ tên."""
    khach = tao_user(session_test, "khach.cu@truong-ngoai.test", is_guest=True, has_password=False, ten="Khách Cũ")
    event_id = tao_su_kien(session_test, ql.id)
    kq = dang_ky(client, event_id, email="khach.cu@truong-ngoai.test", fullName="Tên Gõ Khác").json()
    assert kq["outcome"] == "REGISTERED" and kq["accountCreated"] is False
    assert kq["signedIn"] is False and kq["accessToken"] is None and kq["user"] is None
    with session_test() as s:
        assert s.get(User, khach.id).full_name == "Khách Cũ"
        assert s.query(Registration).filter(Registration.participant_id == khach.id).count() == 1


def test_khach_da_dang_ky_tu_truoc(client, session_test, ql):
    event_id = tao_su_kien(session_test, ql.id)
    lan1 = dang_ky(client, event_id).json()
    client.cookies.clear()
    lan2 = dang_ky(client, event_id).json()
    assert lan2["outcome"] == "ALREADY_REGISTERED" and lan2["registeredAt"] == lan1["registeredAt"]
    assert lan2["signedIn"] is False
    with session_test() as s:
        assert s.query(Registration).count() == 1


# -------------------------------------------------------------------------
# Điều kiện sự kiện và tài khoản
# -------------------------------------------------------------------------

def test_ban_nhap_ket_thuc_qua_han(client, session_test, ql):
    assert dang_ky(client, tao_su_kien(session_test, ql.id, published=False)).status_code == 404
    assert dang_ky(client, tao_su_kien(session_test, ql.id, starts_in_hours=-10, deadline_in_hours=-11)).status_code == 422
    assert dang_ky(client, tao_su_kien(session_test, ql.id, deadline_in_hours=-1)).status_code == 422
    with session_test() as s:
        assert s.query(User).filter(User.is_guest.is_(True)).count() == 0


def test_su_kien_noi_bo_chi_nhan_tai_khoan_truong(client, session_test, ql):
    """BR-43 (v0.3): cùng một biểu mẫu; nội bộ chỉ nhận tài khoản trường, không tạo tài khoản khách."""
    sv = tao_user(session_test, "sv.noibo@dau.edu.vn", ten="Sinh Viên Nội Bộ")
    tao_user(session_test, "khach.cu2@truong-ngoai.test", is_guest=True, has_password=False, ten="Khách Cũ")
    event_id = tao_su_kien(session_test, ql.id, audience=AUDIENCE_INTERNAL)

    ok = dang_ky(client, event_id, email="sv.noibo@dau.edu.vn", fullName="Sinh Viên Nội Bộ")
    assert ok.status_code == 201 and ok.json()["schoolAccount"] is True
    for email in ("sv.chua.co@dau.edu.vn", "khach.moi2@truong-ngoai.test", "khach.cu2@truong-ngoai.test"):
        res = dang_ky(client, event_id, email=email)
        assert res.status_code == 422 and "tài khoản trường" in res.json()["message"], email
        assert "email" in res.json()["details"]
    with session_test() as s:
        assert s.query(Registration).filter(Registration.event_id == event_id).count() == 1
        assert s.query(Registration).filter(Registration.participant_id == sv.id).count() == 1
        assert s.query(User).filter(User.email.in_(["sv.chua.co@dau.edu.vn", "khach.moi2@truong-ngoai.test"])).count() == 0


def test_het_cho_khong_de_lai_tai_khoan_khach_rong(client, session_test, ql):
    event_id = tao_su_kien(session_test, ql.id, capacity=1)
    nguoi = tao_user(session_test, "da.giu.cho@dau.edu.vn")
    with session_test() as s:
        s.add(Registration(event_id=event_id, participant_id=nguoi.id, registered_at=utcnow()))
        s.commit()
    assert dang_ky(client, event_id).status_code == 409
    with session_test() as s:
        assert s.query(User).filter(User.email == "khach.moi@truong-ngoai.test").first() is None


def test_quan_tri_va_tai_khoan_khoa(client, session_test, ql):
    tao_user(session_test, "quantri.k@dau.edu.vn", roles=[ROLE_ADMIN])
    tao_user(session_test, "khach.khoa@truong-ngoai.test", is_guest=True, has_password=False, is_active=False)
    event_id = tao_su_kien(session_test, ql.id)
    assert dang_ky(client, event_id, email="quantri.k@dau.edu.vn").status_code == 422
    assert dang_ky(client, event_id, email="khach.khoa@truong-ngoai.test").status_code == 422
    with session_test() as s:
        assert s.query(Registration).count() == 0


def test_kiem_du_lieu_bieu_mau(client, session_test, ql):
    event_id = tao_su_kien(session_test, ql.id)
    res = client.post(
        f"/api/public/events/{event_id}/guest-registrations",
        json={"fullName": " ", "email": "khong-hop-le", "organization": "", "phone": "abc"},
    )
    assert res.status_code == 400
    assert {"fullName", "email", "organization", "phone"} <= set(res.json()["details"])


def test_gioi_han_theo_ip(client, session_test, ql, monkeypatch):
    monkeypatch.setattr(settings, "GUEST_REGISTRATION_IP_LIMIT", 2)
    event_id = tao_su_kien(session_test, ql.id)
    assert dang_ky(client, event_id, email="ip.1@truong-ngoai.test").status_code == 201
    client.cookies.clear()
    assert dang_ky(client, event_id, email="ip.2@truong-ngoai.test").status_code == 201
    client.cookies.clear()
    qua = dang_ky(client, event_id, email="ip.3@truong-ngoai.test")
    assert qua.status_code == 422 and "quá nhiều" in qua.json()["message"]


def test_ip_chi_tin_x_forwarded_for_khi_den_tu_chinh_may_nay():
    from starlette.requests import Request

    from app.api.v1.guest_registrations import ip_nguoi_gui

    def yeu_cau(host: str, xff: str | None) -> Request:
        headers = [(b"x-forwarded-for", xff.encode())] if xff else []
        return Request({"type": "http", "client": (host, 50000), "headers": headers})

    assert ip_nguoi_gui(yeu_cau("127.0.0.1", "192.168.1.50, 10.0.0.1")) == "192.168.1.50"
    assert ip_nguoi_gui(yeu_cau("203.0.113.9", "1.2.3.4")) == "203.0.113.9"
    assert ip_nguoi_gui(yeu_cau("127.0.0.1", None)) == "127.0.0.1"


# -------------------------------------------------------------------------
# Đặt mật khẩu (BR-40) — khách đặt rồi vẫn là khách
# -------------------------------------------------------------------------

def test_khach_dat_mat_khau_roi_dang_nhap_va_van_la_khach(client, session_test, ql, engine_gia):
    event_id = tao_su_kien(session_test, ql.id)
    kq = dang_ky(client, event_id).json()
    h = {"Authorization": f"Bearer {kq['accessToken']}"}
    assert client.post("/api/auth/login", json={"email": "khach.moi@truong-ngoai.test", "password": "bat-ky"}).status_code == 401
    dat = client.post("/api/auth/set-password", headers=h, json={"newPassword": "MatKhauMoi1", "confirmPassword": "MatKhauMoi1"})
    assert dat.status_code == 200 and dat.json()["hasPassword"] is True and dat.json()["isGuest"] is True
    assert client.post("/api/auth/login", json={"email": "khach.moi@truong-ngoai.test", "password": "MatKhauMoi1"}).status_code == 200
    # Vẫn là khách: gửi ảnh vẫn được (không bị chặn vì chưa xác nhận email) và vẫn chờ xác minh
    body = {"imageBase64": anh_base64(), "consentAccepted": True, "consentVersion": settings.FACE_CONSENT_VERSION}
    gui = client.post("/api/me/face-profile/upload", headers=h, json=body)
    assert gui.status_code == 200 and gui.json()["status"] == FACE_PROFILE_PENDING_VERIFICATION
    # Khách đã có mật khẩu quay lại biểu mẫu: vẫn là khách -> ghi đăng ký được, không cấp phiên
    ev2 = tao_su_kien(session_test, ql.id)
    client.cookies.clear()
    lai = dang_ky(client, ev2).json()
    assert lai["outcome"] == "REGISTERED" and lai["signedIn"] is False
    with session_test() as s:
        assert s.query(FaceProfile).count() == 1


def test_gioi_han_ip_tinh_ca_luot_do_ho_ten(client, session_test, ql, monkeypatch):
    """B5 (31/10/2026): giới hạn IP đếm NGAY ĐẦU — dò thử email + họ tên sai cũng bị chặn sau N lượt."""
    monkeypatch.setattr(settings, "GUEST_REGISTRATION_IP_LIMIT", 2)
    tao_user(session_test, "sv.do@dau.edu.vn", ten="Tên Thật")
    event_id = tao_su_kien(session_test, ql.id)
    for ten in ("Thử Một", "Thử Hai"):
        assert dang_ky(client, event_id, email="sv.do@dau.edu.vn", fullName=ten).status_code == 422
    lan3 = dang_ky(client, event_id, email="sv.do@dau.edu.vn", fullName="Thử Ba")
    assert lan3.status_code == 422 and "quá nhiều lượt" in lan3.json()["message"]


def test_email_quan_tri_va_tai_khoan_khoa_cung_mot_cau_chung(client, session_test, ql):
    """B5: không xác nhận một email là quản trị viên hay đang bị khóa."""
    tao_user(session_test, "qt.an@dau.edu.vn", roles=[ROLE_ADMIN], ten="Quản Trị")
    tao_user(session_test, "sv.khoa2@dau.edu.vn", ten="SV Khóa", is_active=False)
    event_id = tao_su_kien(session_test, ql.id)
    a = dang_ky(client, event_id, email="qt.an@dau.edu.vn", fullName="Quản Trị").json()
    b = dang_ky(client, event_id, email="sv.khoa2@dau.edu.vn", fullName="SV Khóa").json()
    assert a["message"] == b["message"]
    assert "quản trị" not in a["message"].lower() and "khóa" not in a["message"].lower()


def test_chuoi_dai_qua_cot_bi_400_khong_500(client, session_test, ql):
    """Biểu mẫu /dk không cần đăng nhập: họ tên, đơn vị, email dài hơn cột String(255) phải bị chặn ở schema (400),
    không được lọt xuống CSDL thành lỗi 500."""
    ev = tao_su_kien(session_test, ql.id)
    for truong in ("fullName", "organization"):
        res = dang_ky(client, ev, **{truong: "A" * 256})
        assert res.status_code == 400, res.text
        assert truong in res.json()["details"]
    res = dang_ky(client, ev, email="a" * 250 + "@truong-ngoai.test")
    assert res.status_code == 400 and "email" in res.json()["details"]
    # Đúng 255 ký tự vẫn nhận
    assert dang_ky(client, ev, fullName="A" * 255).status_code == 201
