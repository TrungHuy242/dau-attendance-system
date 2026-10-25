"""Kiểm thử đăng ký sự kiện qua link / QR (docs/05, BR-37..BR-42).

Đi đúng đường màn hình (CLAUDE.md mục 12): GET /public/events -> lấy id TỪ PHẢN HỒI -> gửi biểu mẫu
-> nhập mã -> GET /me/registrations (khi được đăng nhập) thấy đúng sự kiện.
Mailer là MockMailer: không gửi thư thật.
"""

import smtplib
import uuid
from datetime import timedelta
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, settings
from app.core.mailer import MockMailer, SmtpMailer, get_mailer
from app.core.security import hash_password
from app.core.time import utcnow
from app.main import app as ung_dung
from app.models.event import AUDIENCE_INTERNAL, AUDIENCE_PUBLIC, VENUE_TYPE_INDOOR, Event
from app.models.registration import Registration
from app.models.registration_request import RegistrationRequest
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User

BAY_TRUONG_KET_QUA = {"outcome", "eventId", "registeredAt", "accountCreated", "signedIn", "accessToken", "user"}


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(
                text(
                    "TRUNCATE TABLE registration_requests, identity_verifications, face_challenges, liveness_tokens, "
                    "face_verifications, face_consents, face_profiles, attendance_records, checkin_sessions, "
                    "registrations, events CASCADE"
                )
            )
            s.execute(text("DELETE FROM email_verification_codes"))
            s.execute(text("DELETE FROM users"))
            s.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


@pytest.fixture
def thu() -> Generator[MockMailer, None, None]:
    mock = MockMailer()
    ung_dung.dependency_overrides[get_mailer] = lambda: mock
    yield mock
    ung_dung.dependency_overrides.pop(get_mailer, None)


# -------------------------------------------------------------------------
# Dựng dữ liệu
# -------------------------------------------------------------------------

def tao_user(
    session_test: sessionmaker[Session],
    email: str,
    full_name: str = "Người Có Sẵn",
    roles: list[str] | None = None,
    is_active: bool = True,
    has_password: bool = True,
    password: str = "password123",
) -> User:
    with session_test() as s:
        u = User(
            full_name=full_name,
            email=email,
            hashed_password=hash_password(password),
            has_password=has_password,
            roles=roles or [ROLE_PARTICIPANT],
            organization="Khoa Kiến trúc",
            email_verified=False,
            is_active=is_active,
            must_change_password=False,
            token_version=1,
        )
        s.add(u)
        s.commit()
        s.refresh(u)
        return u


def tao_su_kien(
    session_test: sessionmaker[Session],
    organizer_id: str,
    *,
    published: bool = True,
    audience: str = AUDIENCE_PUBLIC,
    capacity: int | None = 50,
    starts_in_hours: float = 24,
    deadline_in_hours: float | None = None,
) -> str:
    now = utcnow()
    starts = now + timedelta(hours=starts_in_hours)
    with session_test() as s:
        ev = Event(
            code=f"SK-T-{uuid.uuid4().hex[:8]}",
            name="Hội thảo đăng ký qua link",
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
def ql(session_test: sessionmaker[Session]) -> User:
    return tao_user(session_test, "quanly.link@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])


def form(email: str = "moi.tinh@dau.edu.vn", **them: str) -> dict:
    return {"fullName": "Nguyễn Mới Tinh", "email": email, "organization": "Khoa CNTT", "phone": None, **them}


def gui_form(client: TestClient, event_id: str, **kw) -> dict:
    res = client.post(f"/api/public/events/{event_id}/registration-requests", json=form(**kw))
    assert res.status_code == 201, res.text
    return res.json()


def xac_nhan(client: TestClient, request_id: str, code: str):
    return client.post(f"/api/public/registration-requests/{request_id}/verify", json={"code": code})


# -------------------------------------------------------------------------
# Luồng chính
# -------------------------------------------------------------------------

def test_email_moi_di_dung_duong_man_hinh(client, session_test, thu, ql):
    """Danh sách công khai -> id từ phản hồi -> form -> mã -> tạo tài khoản, đăng nhập, thấy đăng ký."""
    tao_su_kien(session_test, ql.id)
    ds = client.get("/api/public/events").json()
    event_id = ds[0]["id"]

    tao = gui_form(client, event_id, email="sv.2100000099@dau.edu.vn")
    assert tao["emailMasked"] == "s•••@dau.edu.vn"
    assert tao["resendAfterSeconds"] == settings.VERIFY_CODE_RESEND_COOLDOWN_SECONDS
    with session_test() as s:
        # Chưa nhập mã: CHƯA có tài khoản, CHƯA có đăng ký (BR-38)
        assert s.query(User).filter(User.email == "sv.2100000099@dau.edu.vn").first() is None
        assert s.query(Registration).count() == 0

    res = xac_nhan(client, tao["requestId"], thu.get_last_code("sv.2100000099@dau.edu.vn"))
    assert res.status_code == 200, res.text
    kq = res.json()
    assert set(kq) == BAY_TRUONG_KET_QUA
    assert kq["outcome"] == "REGISTERED" and kq["accountCreated"] is True and kq["signedIn"] is True
    assert kq["eventId"] == event_id
    assert kq["user"]["hasPassword"] is False and kq["user"]["emailVerified"] is True
    assert kq["user"]["roles"] == [ROLE_PARTICIPANT]
    assert kq["user"]["studentCode"] == "2100000099"
    assert "refresh_token" in res.headers.get("set-cookie", "")

    # Đăng nhập thật: dùng access token gọi API của người tham gia
    cua_toi = client.get("/api/me/registrations", headers={"Authorization": f"Bearer {kq['accessToken']}"})
    assert [r["event"]["id"] for r in cua_toi.json()] == [event_id]


def test_email_da_co_tai_khoan_co_mat_khau_khong_tu_dang_nhap(client, session_test, thu, ql):
    """BR-41: ghi đăng ký vào tài khoản có sẵn, KHÔNG cấp token, KHÔNG ghi đè họ tên."""
    co_san = tao_user(session_test, "co.san@dau.edu.vn", full_name="Tên Thật Có Sẵn")
    event_id = tao_su_kien(session_test, ql.id)
    tao = gui_form(client, event_id, email="co.san@dau.edu.vn", fullName="Tên Khác Trong Form")

    kq = xac_nhan(client, tao["requestId"], thu.get_last_code("co.san@dau.edu.vn")).json()
    assert kq["outcome"] == "REGISTERED" and kq["accountCreated"] is False
    assert kq["signedIn"] is False and kq["accessToken"] is None and kq["user"] is None
    with session_test() as s:
        u = s.get(User, co_san.id)
        assert u.full_name == "Tên Thật Có Sẵn" and u.email_verified is True
        assert s.query(Registration).filter(Registration.participant_id == co_san.id).count() == 1


def test_tai_khoan_chua_co_mat_khau_dang_nhap_bang_ma(client, session_test, thu, ql):
    """Tài khoản tạo qua link từ trước (chưa đặt mật khẩu): mã email là cách vào duy nhất -> được đăng nhập."""
    tao_user(session_test, "chua.mk@dau.edu.vn", has_password=False)
    event_id = tao_su_kien(session_test, ql.id)
    tao = gui_form(client, event_id, email="chua.mk@dau.edu.vn")
    kq = xac_nhan(client, tao["requestId"], thu.get_last_code("chua.mk@dau.edu.vn")).json()
    assert kq["accountCreated"] is False and kq["signedIn"] is True and kq["accessToken"]


def test_da_dang_ky_tu_truoc(client, session_test, thu, ql):
    event_id = tao_su_kien(session_test, ql.id)
    lan1 = gui_form(client, event_id)
    kq1 = xac_nhan(client, lan1["requestId"], thu.get_last_code("moi.tinh@dau.edu.vn")).json()

    with session_test() as s:  # bỏ thời gian chờ 60 giây giữa hai lần gửi
        s.query(RegistrationRequest).update({RegistrationRequest.last_sent_at: utcnow() - timedelta(minutes=5)})
        s.commit()
    lan2 = gui_form(client, event_id)
    kq2 = xac_nhan(client, lan2["requestId"], thu.get_last_code("moi.tinh@dau.edu.vn")).json()
    assert kq2["outcome"] == "ALREADY_REGISTERED" and kq2["registeredAt"] == kq1["registeredAt"]
    with session_test() as s:
        assert s.query(Registration).count() == 1


def test_bao_mat_khong_lo_email_da_co_tai_khoan(client, session_test, thu, ql):
    """BR-42: email mới và email có sẵn nhận phản hồi cùng hình dạng, cùng câu."""
    tao_user(session_test, "a.co@dau.edu.vn")
    event_id = tao_su_kien(session_test, ql.id)
    moi = gui_form(client, event_id, email="b.moi@dau.edu.vn")
    co = gui_form(client, event_id, email="a.co@dau.edu.vn")
    assert set(moi) == set(co) == {"requestId", "emailMasked", "resendAfterSeconds"}
    assert moi["resendAfterSeconds"] == co["resendAfterSeconds"]


# -------------------------------------------------------------------------
# Mã xác nhận
# -------------------------------------------------------------------------

def test_ma_sai_tang_dem_va_khoa_sau_5_lan(client, session_test, thu, ql):
    event_id = tao_su_kien(session_test, ql.id)
    tao = gui_form(client, event_id)
    dung = thu.get_last_code("moi.tinh@dau.edu.vn")
    sai = "000000" if dung != "000000" else "111111"
    for _ in range(settings.VERIFY_CODE_MAX_ATTEMPTS):
        res = xac_nhan(client, tao["requestId"], sai)
        assert res.status_code == 422 and res.json()["details"]["code"]
    # Đủ 5 lần sai: mã đúng cũng không nhận nữa, phải gửi lại
    assert xac_nhan(client, tao["requestId"], dung).status_code == 422
    with session_test() as s:
        assert s.query(User).filter(User.email == "moi.tinh@dau.edu.vn").first() is None


def test_ma_het_han(client, session_test, thu, ql):
    event_id = tao_su_kien(session_test, ql.id)
    tao = gui_form(client, event_id)
    with session_test() as s:
        s.query(RegistrationRequest).update({RegistrationRequest.expires_at: utcnow() - timedelta(seconds=1)})
        s.commit()
    assert xac_nhan(client, tao["requestId"], thu.get_last_code("moi.tinh@dau.edu.vn")).status_code == 422


def test_gui_lai_ma_doi_60_giay_va_ma_cu_mat_hieu_luc(client, session_test, thu, ql):
    event_id = tao_su_kien(session_test, ql.id)
    tao = gui_form(client, event_id)
    ma_cu = thu.get_last_code("moi.tinh@dau.edu.vn")
    gui_lai = f"/api/public/registration-requests/{tao['requestId']}/resend"
    assert client.post(gui_lai).status_code == 422  # chưa đủ 60 giây

    with session_test() as s:
        s.query(RegistrationRequest).update({RegistrationRequest.last_sent_at: utcnow() - timedelta(minutes=2)})
        s.commit()
    assert client.post(gui_lai).status_code == 204
    ma_moi = thu.get_last_code("moi.tinh@dau.edu.vn")
    if ma_moi != ma_cu:
        assert xac_nhan(client, tao["requestId"], ma_cu).status_code == 422
    assert xac_nhan(client, tao["requestId"], ma_moi).status_code == 200


def test_yeu_cau_da_xong_khong_dung_lai_duoc(client, session_test, thu, ql):
    event_id = tao_su_kien(session_test, ql.id)
    tao = gui_form(client, event_id)
    ma = thu.get_last_code("moi.tinh@dau.edu.vn")
    assert xac_nhan(client, tao["requestId"], ma).status_code == 200
    assert xac_nhan(client, tao["requestId"], ma).status_code == 404
    assert client.post("/api/public/registration-requests/khong-co/verify", json={"code": "123456"}).status_code == 404


# -------------------------------------------------------------------------
# Điều kiện sự kiện và tài khoản
# -------------------------------------------------------------------------

def test_ban_nhap_da_ket_thuc_qua_han(client, session_test, thu, ql):
    nhap = tao_su_kien(session_test, ql.id, published=False)
    assert client.post(f"/api/public/events/{nhap}/registration-requests", json=form()).status_code == 404
    ket_thuc = tao_su_kien(session_test, ql.id, starts_in_hours=-10, deadline_in_hours=-11)
    assert client.post(f"/api/public/events/{ket_thuc}/registration-requests", json=form()).status_code == 422
    qua_han = tao_su_kien(session_test, ql.id, capacity=7, deadline_in_hours=-1)
    assert client.post(f"/api/public/events/{qua_han}/registration-requests", json=form()).status_code == 422
    assert thu.sent_codes == {}


def test_noi_bo_chi_nhan_email_ten_mien_truong(client, session_test, thu, ql):
    event_id = tao_su_kien(session_test, ql.id, audience=AUDIENCE_INTERNAL)
    res = client.post(f"/api/public/events/{event_id}/registration-requests", json=form(email="khach@gmail.com"))
    assert res.status_code == 422 and "email" in res.json()["details"]
    assert gui_form(client, event_id, email="sv.noibo@dau.edu.vn")["requestId"]


def test_het_cho_bao_som_va_het_cho_luc_nhap_ma_khong_tao_tai_khoan(client, session_test, thu, ql):
    event_id = tao_su_kien(session_test, ql.id, capacity=1)
    tao = gui_form(client, event_id, email="nguoi.a@dau.edu.vn")
    # Người khác lấy chỗ cuối trong lúc người A còn đang mở hộp thư
    b = tao_user(session_test, "nguoi.b@dau.edu.vn")
    with session_test() as s:
        s.add(Registration(event_id=event_id, participant_id=b.id, registered_at=utcnow()))
        s.commit()

    res = xac_nhan(client, tao["requestId"], thu.get_last_code("nguoi.a@dau.edu.vn"))
    assert res.status_code == 409
    with session_test() as s:
        assert s.query(User).filter(User.email == "nguoi.a@dau.edu.vn").first() is None  # không để lại tài khoản rỗng
    # Đã đủ chỗ thì báo ngay ở bước gửi form
    res2 = client.post(f"/api/public/events/{event_id}/registration-requests", json=form(email="nguoi.c@dau.edu.vn"))
    assert res2.status_code == 409


def test_tai_khoan_quan_tri_va_tai_khoan_khoa_bi_tu_choi_o_buoc_nhap_ma(client, session_test, thu, ql):
    tao_user(session_test, "quantri.x@dau.edu.vn", roles=[ROLE_ADMIN])
    tao_user(session_test, "bikhoa.x@dau.edu.vn", is_active=False)
    event_id = tao_su_kien(session_test, ql.id)
    for email in ("quantri.x@dau.edu.vn", "bikhoa.x@dau.edu.vn"):
        tao = gui_form(client, event_id, email=email)  # bước gửi form KHÔNG lộ gì (BR-42)
        res = xac_nhan(client, tao["requestId"], thu.get_last_code(email))
        assert res.status_code == 422
    with session_test() as s:
        assert s.query(Registration).count() == 0


def test_kiem_du_lieu_bieu_mau(client, session_test, thu, ql):
    event_id = tao_su_kien(session_test, ql.id)
    url = f"/api/public/events/{event_id}/registration-requests"
    res = client.post(url, json={"fullName": " ", "email": "khong-hop-le", "organization": "", "phone": "abc"})
    assert res.status_code == 400
    assert {"fullName", "email", "organization", "phone"} <= set(res.json()["details"])


# -------------------------------------------------------------------------
# Chống lạm dụng và gửi thư
# -------------------------------------------------------------------------

def test_cho_60_giay_moi_email_va_gioi_han_theo_ip(client, session_test, thu, ql, monkeypatch):
    event_id = tao_su_kien(session_test, ql.id)
    gui_form(client, event_id, email="lap.lai@dau.edu.vn")
    lan2 = client.post(f"/api/public/events/{event_id}/registration-requests", json=form(email="lap.lai@dau.edu.vn"))
    assert lan2.status_code == 422 and "giây" in lan2.json()["message"]

    monkeypatch.setattr(settings, "REGISTRATION_REQUEST_IP_LIMIT", 3)
    gui_form(client, event_id, email="ip.1@dau.edu.vn")
    gui_form(client, event_id, email="ip.2@dau.edu.vn")
    qua = client.post(f"/api/public/events/{event_id}/registration-requests", json=form(email="ip.3@dau.edu.vn"))
    assert qua.status_code == 422 and "quá nhiều" in qua.json()["message"]


def test_ip_chi_tin_x_forwarded_for_khi_den_tu_chinh_may_nay():
    """Điện thoại đi qua proxy Vite (kết nối tới backend từ 127.0.0.1) -> lấy IP thật trong header.
    Kết nối từ nơi khác tự gửi header -> bỏ qua, không cho giả IP để lách giới hạn."""
    from starlette.requests import Request

    from app.api.v1.registration_requests import ip_nguoi_gui

    def yeu_cau(host: str, xff: str | None) -> Request:
        headers = [(b"x-forwarded-for", xff.encode())] if xff else []
        return Request({"type": "http", "client": (host, 50000), "headers": headers})

    assert ip_nguoi_gui(yeu_cau("127.0.0.1", "192.168.1.50, 10.0.0.1")) == "192.168.1.50"
    assert ip_nguoi_gui(yeu_cau("::1", "192.168.1.51")) == "192.168.1.51"
    assert ip_nguoi_gui(yeu_cau("203.0.113.9", "1.2.3.4")) == "203.0.113.9"
    assert ip_nguoi_gui(yeu_cau("127.0.0.1", None)) == "127.0.0.1"


def test_gui_thu_loi_bao_loi_va_khong_de_lai_yeu_cau(client, session_test, ql):
    class MailerHong:
        def send_verification_code(self, email: str, code: str) -> None:
            raise smtplib.SMTPException("may chu thu tu choi")

    ung_dung.dependency_overrides[get_mailer] = lambda: MailerHong()
    try:
        event_id = tao_su_kien(session_test, ql.id)
        res = client.post(f"/api/public/events/{event_id}/registration-requests", json=form())
        assert res.status_code == 500
        with session_test() as s:
            assert s.query(RegistrationRequest).count() == 0
    finally:
        ung_dung.dependency_overrides.pop(get_mailer, None)


def test_smtp_mailer_dung_tls_dang_nhap_va_thu_chi_co_ma(monkeypatch):
    ghi: dict = {}

    class SmtpGia:
        def __init__(self, host, port, timeout):
            ghi["ket_noi"] = (host, port, timeout)

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def starttls(self, context):
            ghi["tls"] = True

        def login(self, user, password):
            ghi["dang_nhap"] = (user, password)

        def send_message(self, thu):
            ghi["thu"] = thu

    monkeypatch.setattr(smtplib, "SMTP", SmtpGia)
    m = SmtpMailer("smtp.gmail.com", 587, "he.thong@gmail.com", "matkhau-ung-dung", "", 15, 15)
    m.send_verification_code("  SV.Test@DAU.edu.vn ", "482913")
    assert ghi["ket_noi"] == ("smtp.gmail.com", 587, 15) and ghi["tls"] is True
    assert ghi["dang_nhap"] == ("he.thong@gmail.com", "matkhau-ung-dung")
    thu = ghi["thu"]
    assert thu["To"] == "sv.test@dau.edu.vn" and thu["From"] == "he.thong@gmail.com"
    assert "482913" in thu["Subject"] and "482913" in thu.get_content() and "15 phút" in thu.get_content()


def test_cau_hinh_smtp_bat_buoc_tai_khoan():
    with pytest.raises(ValueError, match="SMTP_USER"):
        Settings(MAILER_BACKEND="smtp", SMTP_USER="", SMTP_PASSWORD="")
    assert Settings(MAILER_BACKEND="smtp", SMTP_USER="a@gmail.com", SMTP_PASSWORD="x").MAILER_BACKEND == "smtp"


# -------------------------------------------------------------------------
# Đặt mật khẩu (BR-40) và đăng nhập của tài khoản chưa có mật khẩu
# -------------------------------------------------------------------------

def test_dat_mat_khau_lan_dau_roi_dang_nhap_duoc(client, session_test, thu, ql):
    event_id = tao_su_kien(session_test, ql.id)
    tao = gui_form(client, event_id)
    kq = xac_nhan(client, tao["requestId"], thu.get_last_code("moi.tinh@dau.edu.vn")).json()
    h = {"Authorization": f"Bearer {kq['accessToken']}"}

    # Chưa đặt mật khẩu: đăng nhập bằng mật khẩu bị báo chung như sai mật khẩu
    assert client.post("/api/auth/login", json={"email": "moi.tinh@dau.edu.vn", "password": "bat-ky-gi"}).status_code == 401
    # Đổi mật khẩu (cần mật khẩu cũ) không áp dụng cho tài khoản chưa có mật khẩu
    doi = client.post("/api/auth/change-password", headers=h, json={"currentPassword": "x", "newPassword": "MatKhauMoi1"})
    assert doi.status_code == 409

    ngan = client.post("/api/auth/set-password", headers=h, json={"newPassword": "ngan"})
    assert ngan.status_code == 400
    dat = client.post("/api/auth/set-password", headers=h, json={"newPassword": "MatKhauMoi1", "confirmPassword": "MatKhauMoi1"})
    assert dat.status_code == 200 and dat.json()["hasPassword"] is True
    # Phiên đang dùng giữ nguyên (không bị đá ra)
    assert client.get("/api/auth/me", headers=h).status_code == 200
    assert client.post("/api/auth/login", json={"email": "moi.tinh@dau.edu.vn", "password": "MatKhauMoi1"}).status_code == 200
    # Đặt lần hai -> 409, dùng Đổi mật khẩu
    assert client.post("/api/auth/set-password", headers=h, json={"newPassword": "MatKhauKhac2"}).status_code == 409


def test_admin_cap_lai_mat_khau_bat_co_da_co_mat_khau(client, session_test, thu, ql):
    admin = tao_user(session_test, "admin.link@dau.edu.vn", roles=[ROLE_ADMIN])
    chua = tao_user(session_test, "chua.co.mk@dau.edu.vn", has_password=False)
    tok = client.post("/api/auth/login", json={"email": admin.email, "password": "password123"}).json()["accessToken"]
    res = client.post(
        f"/api/users/{chua.id}/reset-password",
        headers={"Authorization": f"Bearer {tok}"},
        json={"reason": "Người dùng cần đăng nhập trên máy khác"},
    )
    assert res.status_code == 200, res.text
    tam = res.json()["temporaryPassword"]
    assert client.post("/api/auth/login", json={"email": chua.email, "password": tam}).status_code == 200
