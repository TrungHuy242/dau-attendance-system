"""Bộ test tự động cho Chức năng 3: Tạo tài khoản và Xác nhận email."""

from datetime import timedelta
from typing import Generator
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.mailer import MockMailer, get_mailer
from app.core.security import REFRESH_COOKIE_NAME
from app.core.time import utcnow
from app.main import app as ung_dung
from app.models.verification_code import EmailVerificationCode


@pytest.fixture(autouse=True)
def setup_mailer() -> Generator[MockMailer, None, None]:
    """Thay mailer bằng MockMailer qua dependency_overrides (không sửa biến toàn cục)."""
    mock = MockMailer()
    ung_dung.dependency_overrides[get_mailer] = lambda: mock
    yield mock
    ung_dung.dependency_overrides.pop(get_mailer, None)


@pytest.fixture(autouse=True)
def clean_database(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    """Dọn sạch dữ liệu bảng users và email_verification_codes trước và sau mỗi test."""
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, face_verifications, face_consents, face_profiles, attendance_records, checkin_sessions, registrations, events CASCADE"))
            s.execute(text("DELETE FROM email_verification_codes"))
            s.execute(text("DELETE FROM users"))
            s.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


# 1. Luồng chuẩn: Đăng ký -> /auth/me (false) -> xác nhận mã -> /auth/me (true)
def test_flow_dang_ky_va_xac_nhan_email(
    client: TestClient,
    session_test: sessionmaker[Session],
    setup_mailer: MockMailer,
) -> None:
    res = client.post(
        "/api/auth/register",
        json={
            "fullName": "Trần Sinh Viên",
            "email": "sv.2100000123@dau.edu.vn",
            "password": "password123",
            "confirmPassword": "password123",
            "organization": "Khoa CNTT",
            "phone": "+00 0000 0000",
        },
    )
    assert res.status_code == 201
    data = res.json()
    token = data["accessToken"]
    assert REFRESH_COOKIE_NAME in client.cookies

    # Kiểm tra dữ liệu khởi tạo
    user = data["user"]
    assert user["fullName"] == "Trần Sinh Viên"
    assert user["email"] == "sv.2100000123@dau.edu.vn"
    assert user["roles"] == ["PARTICIPANT"]
    assert user["studentCode"] == "2100000123"
    assert user["emailVerified"] is False

    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/auth/me", headers=headers).json()["emailVerified"] is False

    # Lấy mã xác nhận từ Mailer giả lập
    code = setup_mailer.get_last_code("sv.2100000123@dau.edu.vn")
    assert code is not None and len(code) == 6

    # Đảm bảo mã thô KHÔNG nằm trong CSDL
    with session_test() as s:
        assert s.execute(
            text("SELECT count(*) FROM email_verification_codes WHERE code_hash = :c"),
            {"c": code},
        ).scalar_one() == 0

    # Gọi xác nhận mã email
    res_verify = client.post("/api/auth/verify-email", headers=headers, json={"code": code})
    assert res_verify.status_code == 200
    assert res_verify.json()["emailVerified"] is True

    # /auth/me đã được cập nhật
    assert client.get("/api/auth/me", headers=headers).json()["emailVerified"] is True


# 2. Chống leo thang quyền: gửi roles=["ADMIN"] vẫn chỉ nhận PARTICIPANT
def test_chong_leo_thang_quyen(client: TestClient) -> None:
    res = client.post(
        "/api/auth/register",
        json={
            "fullName": "Kẻ Tấn Công",
            "email": "hacker@test.com",
            "password": "password123",
            "organization": "Unknown",
            "roles": ["ADMIN"],  # Cố tình leo thang quyền
        },
    )
    assert res.status_code == 201
    assert res.json()["user"]["roles"] == ["PARTICIPANT"]


# 3. Trùng email trả 409 CONFLICT đúng câu chữ
def test_trung_email_tra_409(client: TestClient) -> None:
    body = {
        "fullName": "Người Dùng A",
        "email": "user@dau.edu.vn",
        "password": "password123",
        "organization": "Khoa CNTT",
    }
    assert client.post("/api/auth/register", json=body).status_code == 201

    # Đăng ký lại với email viết hoa
    body_hoa = {**body, "email": "USER@DAU.EDU.VN"}
    res_trung = client.post("/api/auth/register", json=body_hoa)
    assert res_trung.status_code == 409
    assert res_trung.json()["code"] == "CONFLICT"
    assert res_trung.json()["message"] == "Email này đã có tài khoản."
    assert res_trung.json()["details"] == {"email": "Email đã có tài khoản — đăng nhập thay vì tạo mới"}


# 4. Kiểm tra đúng nguyên văn từng câu lỗi theo quy ước Frontend
@pytest.mark.parametrize(
    ("field", "value", "expected_detail"),
    [
        ("fullName", "   ", {"fullName": "Nhập họ tên"}),
        ("email", "sai-email", {"email": "Email không hợp lệ"}),
        ("password", "1234567", {"password": "Mật khẩu tối thiểu 8 ký tự"}),
        ("confirmPassword", "khong_khop", {"confirmPassword": "Mật khẩu nhập lại không khớp"}),
        ("organization", "   ", {"organization": "Nhập đơn vị (khoa, trường hoặc cơ quan)"}),
        ("phone", "abcxyz", {"phone": "Số điện thoại chỉ gồm chữ số, 8–15 ký tự"}),
    ],
)
def test_loi_validation_tung_truong(client: TestClient, field: str, value: str, expected_detail: dict) -> None:
    chuan = {
        "fullName": "Nguyễn Văn Test",
        "email": "valid@dau.edu.vn",
        "password": "password123",
        "organization": "Khoa Kiến trúc",
        "phone": "+00 1111 2222",
    }
    du_lieu = {**chuan, field: value}
    res = client.post("/api/auth/register", json=du_lieu)
    assert res.status_code == 400
    assert res.json()["code"] == "VALIDATION_ERROR"
    for k, v in expected_detail.items():
        assert res.json()["details"].get(k) == v


# 5. Tự suy MSSV và xử lý số điện thoại rỗng
def test_suy_mssv_va_so_dien_thoai_rong(client: TestClient) -> None:
    # 1. Email sinh viên viết hoa -> suy được MSSV
    res1 = client.post(
        "/api/auth/register",
        json={
            "fullName": "SV Hoa",
            "email": "SV.2100000999@DAU.EDU.VN",
            "password": "password123",
            "organization": "Khoa CNTT",
            "phone": "   ",  # Số điện thoại khoảng trắng -> None
        },
    )
    assert res1.status_code == 201
    assert res1.json()["user"]["studentCode"] == "2100000999"
    assert res1.json()["user"]["phone"] is None

    # 2. Email khách ngoài trường -> MSSV là None
    res2 = client.post(
        "/api/auth/register",
        json={
            "fullName": "Khách Ngoài",
            "email": "khach@ngoai-truong.com",
            "password": "password123",
            "organization": "Cơ quan ngoài",
        },
    )
    assert res2.status_code == 201
    assert res2.json()["user"]["studentCode"] is None


# 6. Sai mã 5 lần bị khóa và mã hết hạn
def test_sai_ma_5_lan_bi_khoa_va_ma_het_han(
    client: TestClient,
    session_test: sessionmaker[Session],
    setup_mailer: MockMailer,
) -> None:
    res = client.post(
        "/api/auth/register",
        json={
            "fullName": "Người Dùng",
            "email": "test.sai@dau.edu.vn",
            "password": "password123",
            "organization": "Khoa CNTT",
        },
    )
    token = res.json()["accessToken"]
    headers = {"Authorization": f"Bearer {token}"}
    ma_dung = setup_mailer.get_last_code("test.sai@dau.edu.vn")

    # Nhập sai 5 lần liên tiếp
    for _ in range(5):
        res_sai = client.post("/api/auth/verify-email", headers=headers, json={"code": "000000"})
        assert res_sai.status_code == 422
        assert res_sai.json()["code"] == "BUSINESS_RULE_VIOLATION"
        assert res_sai.json()["details"] == {"code": "Mã không đúng — kiểm tra lại hoặc gửi lại mã"}

    # Lần thứ 6 dù nhập mã ĐÚNG vẫn bị từ chối vì đã quá 5 lần nhập sai
    res_khoa = client.post("/api/auth/verify-email", headers=headers, json={"code": ma_dung})
    assert res_khoa.status_code == 422

    # Giả lập mã hết hạn
    with session_test() as s:
        s.execute(
            text("UPDATE email_verification_codes SET expires_at = :qua_khu, failed_attempts = 0"),
            {"qua_khu": utcnow() - timedelta(minutes=20)},
        )
        s.commit()

    res_het_han = client.post("/api/auth/verify-email", headers=headers, json={"code": ma_dung})
    assert res_het_han.status_code == 422


# 7. Gửi lại mã: cooldown 60s, mã cũ hết hạn, chặn khi đã xác nhận
def test_gui_lai_ma_va_cooldown(
    client: TestClient,
    session_test: sessionmaker[Session],
    setup_mailer: MockMailer,
) -> None:
    res = client.post(
        "/api/auth/register",
        json={
            "fullName": "Người Dùng",
            "email": "test.resend@dau.edu.vn",
            "password": "password123",
            "organization": "Khoa CNTT",
        },
    )
    token = res.json()["accessToken"]
    headers = {"Authorization": f"Bearer {token}"}
    ma_1 = setup_mailer.get_last_code("test.resend@dau.edu.vn")

    # Gọi gửi lại ngay lập tức -> bị chặn vì chưa đủ 60 giây
    res_cooldown = client.post("/api/auth/verify-email/send", headers=headers)
    assert res_cooldown.status_code == 422
    assert "giây trước khi yêu cầu mã mới" in res_cooldown.json()["message"]

    # Tua thời gian DB lùi lại 61 giây
    with session_test() as s:
        s.execute(
            text("UPDATE email_verification_codes SET created_at = :qua_khu"),
            {"qua_khu": utcnow() - timedelta(seconds=61)},
        )
        s.commit()

    # Gửi lại thành công (204)
    assert client.post("/api/auth/verify-email/send", headers=headers).status_code == 204
    ma_2 = setup_mailer.get_last_code("test.resend@dau.edu.vn")
    assert ma_2 is not None

    # Mã cũ (ma_1) không còn dùng được
    if ma_1 != ma_2:
        assert client.post("/api/auth/verify-email", headers=headers, json={"code": ma_1}).status_code == 422

    # Xác nhận bằng mã mới -> thành công
    assert client.post("/api/auth/verify-email", headers=headers, json={"code": ma_2}).status_code == 200

    # Đã xác nhận rồi mà xin gửi lại -> 409 CONFLICT
    res_da_xn = client.post("/api/auth/verify-email/send", headers=headers)
    assert res_da_xn.status_code == 409
    assert res_da_xn.json()["message"] == "Email đã được xác nhận."


# 8. Đã xác nhận rồi mà gọi lại /verify-email thì vẫn 200 (idempotent)
def test_da_xac_nhan_nhap_lai_van_200(client: TestClient, setup_mailer: MockMailer) -> None:
    res = client.post(
        "/api/auth/register",
        json={
            "fullName": "Người Dùng",
            "email": "test.idempotent@dau.edu.vn",
            "password": "password123",
            "organization": "Khoa CNTT",
        },
    )
    token = res.json()["accessToken"]
    headers = {"Authorization": f"Bearer {token}"}
    ma = setup_mailer.get_last_code("test.idempotent@dau.edu.vn")

    # Xác nhận lần 1 -> 200
    assert client.post("/api/auth/verify-email", headers=headers, json={"code": ma}).status_code == 200

    # Frontend gọi lại lần 2 -> vẫn 200 kèm user
    res_lan_2 = client.post("/api/auth/verify-email", headers=headers, json={"code": "999999"})
    assert res_lan_2.status_code == 200
    assert res_lan_2.json()["emailVerified"] is True


# 9. Gửi thư thất bại KHÔNG làm hỏng việc tạo tài khoản
class _MailerHong:
    """Mailer giả: luôn ném lỗi (máy chủ thư sập, sai bảng mã...)."""

    def send_verification_code(self, email: str, code: str) -> None:
        raise RuntimeError("may chu thu khong phan hoi")


def _dang_ky(client: TestClient, email: str) -> dict:
    res = client.post(
        "/api/auth/register",
        json={"fullName": "Người Dùng", "email": email, "password": "password123", "organization": "Khoa CNTT"},
    )
    assert res.status_code == 201, res.text
    return res.json()


def test_gui_thu_that_bai_van_tao_tai_khoan_va_gui_lai_duoc(
    client: TestClient, session_test: sessionmaker[Session], setup_mailer: MockMailer
) -> None:
    ung_dung.dependency_overrides[get_mailer] = lambda: _MailerHong()
    data = _dang_ky(client, "thu.hong@dau.edu.vn")
    assert REFRESH_COOKIE_NAME in client.cookies
    with session_test() as s:
        assert s.execute(text("SELECT count(*) FROM users WHERE email='thu.hong@dau.edu.vn'")).scalar_one() == 1
        assert s.execute(text("SELECT count(*) FROM email_verification_codes")).scalar_one() == 1

    headers = {"Authorization": f"Bearer {data['accessToken']}"}
    with session_test() as s:
        s.execute(text("UPDATE email_verification_codes SET created_at = :t"), {"t": utcnow() - timedelta(seconds=61)})
        s.commit()

    # Gửi lại khi thư vẫn hỏng: người dùng CHỦ ĐỘNG xin mã nên phải được báo lỗi, và không bị kẹt thời gian chờ.
    res_hong = client.post("/api/auth/verify-email/send", headers=headers)
    assert res_hong.status_code == 500
    assert res_hong.json()["code"] == "INTERNAL_ERROR"
    with session_test() as s:
        assert s.execute(text("SELECT count(*) FROM email_verification_codes")).scalar_one() == 0

    # Thư chạy lại -> gửi lại ngay được (không phải chờ), nhận mã, xác nhận thành công.
    ung_dung.dependency_overrides[get_mailer] = lambda: setup_mailer
    assert client.post("/api/auth/verify-email/send", headers=headers).status_code == 204
    ma = setup_mailer.get_last_code("thu.hong@dau.edu.vn")
    assert client.post("/api/auth/verify-email", headers=headers, json={"code": ma}).status_code == 200


def test_console_mailer_ghi_log_ascii_khong_print(
    caplog: pytest.LogCaptureFixture, capsys: pytest.CaptureFixture[str]
) -> None:
    from app.core.mailer import ConsoleMailer

    with caplog.at_level("WARNING", logger="app.mailer"):
        ConsoleMailer().send_verification_code("SV@dau.edu.vn", "123456")
    assert capsys.readouterr().out == ""  # không print
    dong = [r.getMessage() for r in caplog.records if r.name == "app.mailer"]
    assert dong == ["[DEV MAIL] Verification code for sv@dau.edu.vn: 123456"]
    assert dong[0].isascii()  # luôn in được, kể cả đầu ra cp1252


def test_production_khong_duoc_dung_console_mailer() -> None:
    from pydantic import ValidationError

    from app.core.config import Settings, settings

    co_ban = {
        "DATABASE_URL": settings.DATABASE_URL,
        "DATABASE_URL_TEST": settings.DATABASE_URL_TEST,
        "JWT_SECRET": "k" * 40,
    }
    with pytest.raises(ValidationError, match="MAILER_BACKEND=console"):
        Settings(_env_file=None, ENVIRONMENT="production", MAILER_BACKEND="console", **co_ban)  # type: ignore[call-arg]
    with pytest.raises(ValidationError, match="MAILER_BACKEND"):
        Settings(_env_file=None, MAILER_BACKEND="smtp-chua-co", **co_ban)  # type: ignore[call-arg]
    assert Settings(_env_file=None, ENVIRONMENT="development", **co_ban).MAILER_BACKEND == "console"  # type: ignore[call-arg]


def test_do_dai_ma_theo_cau_hinh(
    client: TestClient, setup_mailer: MockMailer, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.core.config import settings

    monkeypatch.setattr(settings, "VERIFY_CODE_LENGTH", 8)
    data = _dang_ky(client, "tam.so@dau.edu.vn")
    headers = {"Authorization": f"Bearer {data['accessToken']}"}
    ma = setup_mailer.get_last_code("tam.so@dau.edu.vn")
    assert ma is not None and len(ma) == 8
    res_6 = client.post("/api/auth/verify-email", headers=headers, json={"code": "123456"})
    assert res_6.status_code == 400
    assert res_6.json()["details"] == {"code": "Mã gồm 8 chữ số"}
    assert client.post("/api/auth/verify-email", headers=headers, json={"code": ma}).status_code == 200


def test_moi_nguoi_toi_da_mot_ma(client: TestClient, session_test: sessionmaker[Session]) -> None:
    from sqlalchemy.exc import IntegrityError

    data = _dang_ky(client, "mot.ma@dau.edu.vn")
    with session_test() as s:
        s.add(EmailVerificationCode(user_id=data["user"]["id"], code_hash="x", expires_at=utcnow(), failed_attempts=0))
        with pytest.raises(IntegrityError):
            s.commit()
