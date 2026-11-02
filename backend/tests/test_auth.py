"""Bộ test tự động cho Chức năng 2: Xác thực, Phiên đăng nhập và Đổi mật khẩu.

Client giữ cookie như trình duyệt (không truyền `cookies=` theo từng request). Mỗi test bắt đầu
với bảng users trống và hộp cookie trống.
"""

from datetime import datetime, timedelta, timezone
from typing import Generator, List, Optional

import jwt
import pytest
from fastapi import Depends
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.api.deps import require_roles
from app.core.config import Settings, settings
from app.core.security import REFRESH_COOKIE_NAME, hash_password
from app.main import create_app
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User, is_valid_role_set
from tests.conftest import ghi_de_db

MUOI_BA_TRUONG = {
    "id", "fullName", "email", "roles", "organization",
    "studentCode", "phone", "emailVerified", "isActive",
    "mustChangePassword", "hasPassword", "isGuest", "createdAt",
}


@pytest.fixture(autouse=True)
def clean_users(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    """Dọn bảng users và hộp cookie trước và sau mỗi test để test không phụ thuộc thứ tự."""
    def _don() -> None:
        with session_test() as session:
            session.execute(text("TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, face_verifications, face_consents, face_profiles, attendance_records, checkin_sessions, registrations, events CASCADE"))
            session.execute(text("DELETE FROM users"))
            session.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


@pytest.fixture()
def client_rbac(session_test: sessionmaker[Session]) -> Generator[TestClient, None, None]:
    """App RIÊNG cho route thử phân quyền — không gắn route thử vào ứng dụng thật."""
    app = create_app()

    @app.get("/api/test-organizer-only")
    def _chi_nguoi_quan_ly(user: User = Depends(require_roles([ROLE_ORGANIZER]))) -> dict[str, str]:
        return {"message": "ok", "user": user.full_name}

    ghi_de_db(app, session_test)
    with TestClient(app) as c:
        yield c


def tao_user(
    session_test: sessionmaker[Session],
    email: str = "test@dau.edu.vn",
    password: str = "123456",
    roles: Optional[List[str]] = None,
    is_active: bool = True,
    must_change_password: bool = False,
    student_code: Optional[str] = None,
) -> User:
    """Tạo người dùng trong database test (dữ liệu giả, không số điện thoại)."""
    with session_test() as session:
        user = User(
            email=email,
            full_name="Nguyễn Văn Test",
            hashed_password=hash_password(password),
            roles=roles or [ROLE_PARTICIPANT],
            organization="Khoa CNTT",
            student_code=student_code,
            phone=None,
            email_verified=True,
            is_active=is_active,
            must_change_password=must_change_password,
            token_version=1,
        )
        session.add(user)
        session.commit()
        session.refresh(user)
        return user


def dang_nhap(c: TestClient, email: str, password: str = "123456") -> str:
    res = c.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return str(res.json()["accessToken"])


def la_lenh_xoa_cookie(set_cookie: Optional[str]) -> bool:
    """Header Set-Cookie có xóa đúng cookie làm mới (cùng đường dẫn /api/auth) không."""
    if not set_cookie:
        return False
    h = set_cookie.lower()
    return h.startswith(f"{REFRESH_COOKIE_NAME}=") and "max-age=0" in h and "path=/api/auth" in h


# 1. Đi đúng đường màn hình: Login -> accessToken từ phản hồi -> /auth/me đúng người đó
def test_login_va_lay_thong_tin_me_thanh_cong(client: TestClient, session_test: sessionmaker[Session]) -> None:
    tao_user(session_test, email="sv@dau.edu.vn", password="password123")

    res = client.post("/api/auth/login", json={"email": " SV@dau.edu.vn ", "password": "password123"})
    assert res.status_code == 200
    data = res.json()
    assert REFRESH_COOKIE_NAME in client.cookies
    set_cookie = res.headers["set-cookie"].lower()
    assert "httponly" in set_cookie and "samesite=lax" in set_cookie and "path=/api/auth" in set_cookie

    user_data = data["user"]
    assert set(user_data) == MUOI_BA_TRUONG

    res_me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {data['accessToken']}"})
    assert res_me.status_code == 200
    assert res_me.json()["id"] == user_data["id"]
    assert set(res_me.json()) == MUOI_BA_TRUONG


# 2. Làm mới phiên bằng cookie mà client đang giữ
def test_refresh_token_thanh_cong(client: TestClient, session_test: sessionmaker[Session]) -> None:
    tao_user(session_test, email="refresh@dau.edu.vn", password="password123")
    dang_nhap(client, "refresh@dau.edu.vn", "password123")

    res_refresh = client.post("/api/auth/refresh")
    assert res_refresh.status_code == 200
    assert "set-cookie" in res_refresh.headers  # cookie mới được cấp
    token_moi = res_refresh.json()["accessToken"]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token_moi}"}).status_code == 200


def test_refresh_khong_co_cookie_hoac_cookie_hong_tra_401_va_xoa_cookie(client: TestClient) -> None:
    assert client.post("/api/auth/refresh").status_code == 401
    client.cookies.set(REFRESH_COOKIE_NAME, "khong-phai-token", path="/api/auth")
    res = client.post("/api/auth/refresh")
    assert res.status_code == 401
    assert res.json()["code"] == "UNAUTHORIZED"
    assert la_lenh_xoa_cookie(res.headers.get("set-cookie"))


# 3. Đăng xuất XÓA cookie thật — sau đó không làm mới phiên được nữa
def test_logout_xoa_cookie(client: TestClient, session_test: sessionmaker[Session]) -> None:
    tao_user(session_test, email="logout@dau.edu.vn")
    dang_nhap(client, "logout@dau.edu.vn")
    assert REFRESH_COOKIE_NAME in client.cookies

    res = client.post("/api/auth/logout")
    assert res.status_code == 204
    assert res.content == b""
    assert la_lenh_xoa_cookie(res.headers.get("set-cookie"))
    assert REFRESH_COOKIE_NAME not in client.cookies
    # F5 sau khi đăng xuất: frontend gọi /auth/refresh -> phải 401, không được tự đăng nhập lại.
    assert client.post("/api/auth/refresh").status_code == 401


def test_logout_khi_chua_dang_nhap_van_204(client: TestClient) -> None:
    res = client.post("/api/auth/logout")
    assert res.status_code == 204
    assert la_lenh_xoa_cookie(res.headers.get("set-cookie"))


# 4. Sai email và sai mật khẩu trả cùng mã 401 và cùng câu thông báo
def test_dang_nhap_sai_email_hoac_mat_khau(client: TestClient, session_test: sessionmaker[Session]) -> None:
    tao_user(session_test, email="ton_tai@dau.edu.vn", password="dung_mat_khau")

    res_sai_email = client.post("/api/auth/login", json={"email": "khong_co@dau.edu.vn", "password": "bat_ky"})
    res_sai_pass = client.post("/api/auth/login", json={"email": "ton_tai@dau.edu.vn", "password": "sai_mat_khau"})

    assert res_sai_email.status_code == res_sai_pass.status_code == 401
    assert res_sai_email.json() == res_sai_pass.json()
    assert res_sai_email.json()["message"] == "Tài khoản hoặc mật khẩu không đúng."
    assert REFRESH_COOKIE_NAME not in client.cookies


def test_dang_nhap_bo_trong_tra_loi_nhan_tieng_viet(client: TestClient) -> None:
    res = client.post("/api/auth/login", json={"email": "  ", "password": ""})
    assert res.status_code == 400
    assert res.json()["code"] == "VALIDATION_ERROR"
    assert res.json()["details"] == {"email": "Nhập email hoặc MSSV", "password": "Nhập mật khẩu"}
    # Khóa mới (BR-47): lỗi gắn đúng ô "identifier"
    res = client.post("/api/auth/login", json={"identifier": "  ", "password": ""})
    assert res.json()["details"] == {"identifier": "Nhập email hoặc MSSV", "password": "Nhập mật khẩu"}


# 5. Tài khoản bị khóa: chỉ đúng mật khẩu mới trả 403 FORBIDDEN
def test_tai_khoan_bi_khoa(client: TestClient, session_test: sessionmaker[Session]) -> None:
    tao_user(session_test, email="khoa@dau.edu.vn", password="dung_pass", is_active=False)

    res_sai = client.post("/api/auth/login", json={"email": "khoa@dau.edu.vn", "password": "sai_pass"})
    assert res_sai.status_code == 401

    res_dung = client.post("/api/auth/login", json={"email": "khoa@dau.edu.vn", "password": "dung_pass"})
    assert res_dung.status_code == 403
    assert res_dung.json()["code"] == "FORBIDDEN"
    assert res_dung.json()["message"] == "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên."


def test_bi_khoa_sau_khi_dang_nhap_thi_token_va_cookie_mat_hieu_luc(
    client: TestClient, session_test: sessionmaker[Session]
) -> None:
    user = tao_user(session_test, email="khoa_sau@dau.edu.vn")
    token = dang_nhap(client, user.email)
    with session_test() as s:
        s.execute(text("UPDATE users SET is_active = false WHERE id = :id"), {"id": user.id})
        s.commit()
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401
    assert client.post("/api/auth/refresh").status_code == 401


# 6. Token bị sửa, hết hạn, hoặc là refresh token dùng làm access token -> 401
def test_token_khong_hop_le_va_het_han(client: TestClient, session_test: sessionmaker[Session]) -> None:
    user = tao_user(session_test)
    token = dang_nhap(client, user.email)

    token_sua = token[:-6] + "abcdef"
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token_sua}"}).status_code == 401

    qua_khu = datetime.now(timezone.utc) - timedelta(hours=2)
    token_het_han = jwt.encode(
        {"sub": user.id, "token_version": 1, "type": "access", "exp": int(qua_khu.timestamp())},
        settings.JWT_SECRET,
        algorithm=settings.JWT_ALGORITHM,
    )
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token_het_han}"}).status_code == 401

    refresh_lam_access = client.cookies[REFRESH_COOKIE_NAME]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {refresh_lam_access}"}).status_code == 401
    assert client.get("/api/auth/me").status_code == 401


# 7. Mật khẩu tạm: route khác trả 403 PASSWORD_CHANGE_REQUIRED, 4 đường miễn chặn vẫn dùng được
def test_mat_khau_tam_chan_route_thuong(client_rbac: TestClient, session_test: sessionmaker[Session]) -> None:
    tao_user(
        session_test,
        email="tam@dau.edu.vn",
        roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER],
        must_change_password=True,
    )
    token = dang_nhap(client_rbac, "tam@dau.edu.vn")
    headers = {"Authorization": f"Bearer {token}"}

    assert client_rbac.get("/api/auth/me", headers=headers).status_code == 200
    res_chan = client_rbac.get("/api/test-organizer-only", headers=headers)
    assert res_chan.status_code == 403
    assert res_chan.json()["code"] == "PASSWORD_CHANGE_REQUIRED"


# 8. Phân quyền cộng dồn: kiểm "có chứa", không kiểm "bằng"
def test_phan_quyen_vai_tro_cong_don(client_rbac: TestClient, session_test: sessionmaker[Session]) -> None:
    for email, roles, mong_doi in [
        ("p@dau.edu.vn", [ROLE_PARTICIPANT], 403),
        ("o@dau.edu.vn", [ROLE_PARTICIPANT, ROLE_ORGANIZER], 200),
        ("a@dau.edu.vn", [ROLE_ADMIN], 403),
    ]:
        tao_user(session_test, email=email, roles=roles)
        token = dang_nhap(client_rbac, email)
        res = client_rbac.get("/api/test-organizer-only", headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == mong_doi, (email, res.text)
        if mong_doi == 403:
            assert res.json()["code"] == "FORBIDDEN"


def test_tap_vai_tro_hop_le() -> None:
    assert is_valid_role_set([ROLE_ADMIN])
    assert is_valid_role_set([ROLE_PARTICIPANT])
    assert is_valid_role_set([ROLE_ORGANIZER, ROLE_PARTICIPANT])
    for sai in ([], [ROLE_ORGANIZER], [ROLE_ADMIN, ROLE_PARTICIPANT], [ROLE_PARTICIPANT, ROLE_PARTICIPANT], ["KHACH"]):
        assert not is_valid_role_set(sai), sai


def test_khong_luu_duoc_tap_vai_tro_sai(session_test: sessionmaker[Session]) -> None:
    for sai in ([ROLE_PARTICIPANT, ROLE_PARTICIPANT], [ROLE_ADMIN, ROLE_ORGANIZER]):
        with pytest.raises(ValueError):
            tao_user(session_test, email="sai@dau.edu.vn", roles=sai)
    with session_test() as s:
        assert s.execute(text("SELECT count(*) FROM users")).scalar_one() == 0


# 9. Quy tắc đổi mật khẩu & vô hiệu hóa phiên cũ
def test_doi_mat_khau_va_vo_hieu_hoa_phien(client: TestClient, session_test: sessionmaker[Session]) -> None:
    tao_user(session_test, email="doi_pass@dau.edu.vn", password="old_password_123")
    token_cu = dang_nhap(client, "doi_pass@dau.edu.vn", "old_password_123")
    cookie_cu = client.cookies[REFRESH_COOKIE_NAME]
    headers_cu = {"Authorization": f"Bearer {token_cu}"}

    def doi(body: dict[str, str]) -> dict[str, object]:
        res = client.post("/api/auth/change-password", headers=headers_cu, json=body)
        return {"status": res.status_code, **res.json()}

    sai_hien_tai = doi({"currentPassword": "sai_hien_tai", "newPassword": "new_password_888"})
    assert sai_hien_tai["status"] == 422 and sai_hien_tai["code"] == "BUSINESS_RULE_VIOLATION"
    assert sai_hien_tai["details"] == {"currentPassword": "Mật khẩu hiện tại không đúng"}

    duoi_8 = doi({"currentPassword": "old_password_123", "newPassword": "12345"})
    assert duoi_8["status"] == 400 and duoi_8["code"] == "VALIDATION_ERROR"
    assert duoi_8["details"] == {"newPassword": "Mật khẩu mới tối thiểu 8 ký tự"}

    trung_cu = doi({"currentPassword": "old_password_123", "newPassword": "old_password_123"})
    assert trung_cu["status"] == 400
    assert trung_cu["details"] == {"newPassword": "Mật khẩu mới phải khác mật khẩu hiện tại"}

    sai_confirm = doi(
        {"currentPassword": "old_password_123", "newPassword": "new_password_888", "confirmPassword": "khong_khop_ne"}
    )
    assert sai_confirm["status"] == 400
    assert sai_confirm["details"] == {"confirmPassword": "Mật khẩu nhập lại không khớp"}

    # Thành công -> 204, XÓA cookie làm mới
    res = client.post(
        "/api/auth/change-password",
        headers=headers_cu,
        json={"currentPassword": "old_password_123", "newPassword": "new_password_888", "confirmPassword": "new_password_888"},
    )
    assert res.status_code == 204
    assert res.content == b""
    assert la_lenh_xoa_cookie(res.headers.get("set-cookie"))
    assert REFRESH_COOKIE_NAME not in client.cookies

    # Phiên cũ chết ngay: token cũ 401, cookie cũ (dù còn giữ lại) 401
    assert client.get("/api/auth/me", headers=headers_cu).status_code == 401
    client.cookies.set(REFRESH_COOKIE_NAME, cookie_cu, path="/api/auth")
    assert client.post("/api/auth/refresh").status_code == 401
    client.cookies.clear()
    # Mật khẩu cũ không đăng nhập được, mật khẩu mới thì được; hết bị ép đổi mật khẩu
    assert client.post("/api/auth/login", json={"email": "doi_pass@dau.edu.vn", "password": "old_password_123"}).status_code == 401
    res_moi = client.post("/api/auth/login", json={"email": "doi_pass@dau.edu.vn", "password": "new_password_888"})
    assert res_moi.status_code == 200
    assert res_moi.json()["user"]["mustChangePassword"] is False


def test_doi_mat_khau_go_bo_mat_khau_tam(client_rbac: TestClient, session_test: sessionmaker[Session]) -> None:
    tao_user(session_test, email="go_tam@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER], must_change_password=True)
    token = dang_nhap(client_rbac, "go_tam@dau.edu.vn")
    res = client_rbac.post(
        "/api/auth/change-password",
        headers={"Authorization": f"Bearer {token}"},
        json={"currentPassword": "123456", "newPassword": "mat_khau_moi_1"},
    )
    assert res.status_code == 204
    token_moi = dang_nhap(client_rbac, "go_tam@dau.edu.vn", "mat_khau_moi_1")
    assert client_rbac.get("/api/test-organizer-only", headers={"Authorization": f"Bearer {token_moi}"}).status_code == 200


# 10. Cấu hình JWT bị siết: chặn chuỗi mẫu, khóa ngắn, thuật toán ngoài HMAC
@pytest.mark.parametrize(
    ("ghi_de", "mau_loi"),
    [
        ({"JWT_SECRET": "thay_bang_chuoi_ngau_nhien_dai_it_nhat_32_ky_tu"}, "chuỗi mẫu"),
        ({"JWT_SECRET": "ngan_qua"}, "32 ký tự"),
        ({"JWT_ALGORITHM": "none"}, "JWT_ALGORITHM"),
    ],
)
def test_cau_hinh_jwt_bi_siet(ghi_de: dict[str, str], mau_loi: str) -> None:
    hop_le = {
        "DATABASE_URL": settings.DATABASE_URL,
        "DATABASE_URL_TEST": settings.DATABASE_URL_TEST,
        "JWT_SECRET": "k" * 40,
        "JWT_ALGORITHM": "HS256",
    }
    with pytest.raises(ValidationError, match=mau_loi):
        Settings(_env_file=None, **{**hop_le, **ghi_de})  # type: ignore[call-arg]
