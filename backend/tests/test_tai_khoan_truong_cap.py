"""Tài khoản do nhà trường cấp (docs/06, BR-44..BR-48). Sinh viên đăng nhập CHỈ bằng MSSV.

Đi đúng đường màn hình (CLAUDE.md mục 12): nhập CSV -> GET /users (danh sách) -> lấy id TỪ PHẢN HỒI ->
GET /users/{id} -> đăng nhập bằng MSSV -> bắt đổi mật khẩu.
"""

from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import hash_password
from app.models.audit_log import AuditLog
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User

LY_DO = "Phòng đào tạo cấp tài khoản khóa 2022"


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

    _don()
    yield
    _don()


def tao_user(session_test, email: str, roles: list[str], student_code: str | None = None) -> User:
    with session_test() as s:
        u = User(
            full_name="Người Có Sẵn",
            email=email,
            hashed_password=hash_password("password123"),
            roles=roles,
            organization="Phòng Đào tạo",
            student_code=student_code,
            email_verified=True,
            is_active=True,
            must_change_password=False,
            token_version=1,
        )
        s.add(u)
        s.commit()
        s.refresh(u)
        return u


def dang_nhap(client: TestClient, identifier: str, password: str = "password123"):
    return client.post("/api/auth/login", json={"identifier": identifier, "password": password})


@pytest.fixture
def admin_h(client, session_test) -> dict:
    tao_user(session_test, "admin.cap@dau.edu.vn", [ROLE_ADMIN])
    res = dang_nhap(client, "admin.cap@dau.edu.vn")
    client.cookies.clear()
    return {"Authorization": f"Bearer {res.json()['accessToken']}"}


def dong(full_name="Lê Văn An", email="an.le@dau.edu.vn", organization="Khoa Kiến trúc", student_code="2251220001"):
    return {"fullName": full_name, "email": email, "organization": organization, "studentCode": student_code}


# --------------------------------------------------------------------------- đăng nhập (BR-47)
def test_sinh_vien_chi_dang_nhap_bang_mssv_email_bi_tu_choi_cung_mot_cau(client, session_test):
    tao_user(session_test, "huy_2251220156@dau.edu.vn", [ROLE_PARTICIPANT], "2251220156")
    assert dang_nhap(client, "2251220156").status_code == 200
    client.cookies.clear()
    assert dang_nhap(client, " 2251220156 ").status_code == 200
    client.cookies.clear()
    # Khóa "email" cũ vẫn nhận — nhưng giá trị phải là MSSV
    assert client.post("/api/auth/login", json={"email": "2251220156", "password": "password123"}).status_code == 200
    client.cookies.clear()

    bang_email = dang_nhap(client, "huy_2251220156@dau.edu.vn")  # đúng mật khẩu nhưng dùng email
    sai_mk = dang_nhap(client, "2251220156", "sai-mat-khau")
    khong_co = dang_nhap(client, "2251229999")
    assert bang_email.status_code == sai_mk.status_code == khong_co.status_code == 401
    # Không lộ tài khoản nào tồn tại, cũng không lộ "email này là của sinh viên"
    assert bang_email.json()["message"] == sai_mk.json()["message"] == khong_co.json()["message"]


def test_tai_khoan_khong_co_mssv_van_dang_nhap_bang_email(client, session_test):
    """Quản trị viên, giảng viên / người quản lý, khách: không có MSSV -> email."""
    tao_user(session_test, "canbo.nguyen@dau.edu.vn", [ROLE_PARTICIPANT, ROLE_ORGANIZER])
    tao_user(session_test, "qtv@dau.edu.vn", [ROLE_ADMIN])
    assert dang_nhap(client, "canbo.nguyen@dau.edu.vn").status_code == 200
    client.cookies.clear()
    assert dang_nhap(client, "QTV@dau.edu.vn").status_code == 200


def test_da_go_tu_tao_tai_khoan_va_xac_nhan_email(client):
    """BR-44: không còn đường tự tạo tài khoản."""
    assert client.post("/api/auth/register", json={}).status_code in (404, 405)
    assert client.post("/api/auth/verify-email", json={"code": "123456"}).status_code in (404, 405)
    assert client.post("/api/auth/verify-email/send").status_code in (404, 405)


# --------------------------------------------------------------------------- tạo lẻ (BR-45, BR-46)
def test_tao_le_co_mssv_mat_khau_ban_dau_la_mssv_va_bat_doi(client, admin_h):
    res = client.post(
        "/api/users",
        headers=admin_h,
        json={**dong(email="binh.tran@dau.edu.vn", student_code="2251220002"), "roles": ["PARTICIPANT"], "reason": LY_DO},
    )
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["studentCode"] == "2251220002"
    assert data["temporaryPassword"] == "2251220002"
    assert data["mustChangePassword"] is True and data["emailVerified"] is True

    login = dang_nhap(client, "2251220002", "2251220002")
    assert login.status_code == 200
    token = login.json()["accessToken"]
    chan = client.get("/api/me/registrations", headers={"Authorization": f"Bearer {token}"})
    assert chan.status_code == 403 and chan.json()["code"] == "PASSWORD_CHANGE_REQUIRED"
    client.cookies.clear()
    assert dang_nhap(client, "binh.tran@dau.edu.vn", "2251220002").status_code == 401


def test_tao_le_khong_doan_mssv_tu_email(client, admin_h):
    """Email trông như có MSSV nhưng ô MSSV trống -> tài khoản cán bộ, KHÔNG có MSSV, đăng nhập bằng email."""
    res = client.post(
        "/api/users",
        headers=admin_h,
        json={**dong(email="giang_2251220003@dau.edu.vn", student_code=None), "roles": ["PARTICIPANT"], "reason": LY_DO},
    )
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["studentCode"] is None and data["temporaryPassword"] != "2251220003"
    assert dang_nhap(client, "giang_2251220003@dau.edu.vn", data["temporaryPassword"]).status_code == 200


def test_cap_lai_mat_khau_sinh_vien_ve_mssv_va_bat_doi(client, session_test, admin_h):
    """BR-46: có MSSV thì về MSSV, mật khẩu cũ hết tác dụng, phải đổi ở lần đăng nhập kế tiếp."""
    sv = tao_user(session_test, "cap.lai@dau.edu.vn", [ROLE_PARTICIPANT], "2251229961")

    res = client.post(f"/api/users/{sv.id}/reset-password", headers=admin_h, json={"reason": "Sinh viên quên mật khẩu"})

    assert res.status_code == 200, res.text
    assert res.json()["temporaryPassword"] == "2251229961"
    assert dang_nhap(client, "2251229961", "password123").status_code == 401
    vao = dang_nhap(client, "2251229961", "2251229961")
    assert vao.status_code == 200
    assert vao.json()["user"]["mustChangePassword"] is True


def test_cap_lai_mat_khau_tai_khoan_khong_mssv_van_ngau_nhien(client, session_test, admin_h):
    """Giảng viên, khách không có MSSV: mật khẩu tạm ngẫu nhiên, không lấy email hay chuỗi rỗng."""
    gv = tao_user(session_test, "giang.vien@dau.edu.vn", [ROLE_PARTICIPANT])

    res = client.post(f"/api/users/{gv.id}/reset-password", headers=admin_h, json={"reason": "Giảng viên quên mật khẩu"})

    assert res.status_code == 200, res.text
    tam = res.json()["temporaryPassword"]
    assert len(tam) == 12
    vao = dang_nhap(client, "giang.vien@dau.edu.vn", tam)
    assert vao.status_code == 200
    assert vao.json()["user"]["mustChangePassword"] is True


def test_tao_le_mssv_sai_trung_va_admin(client, session_test, admin_h):
    tao = lambda body: client.post("/api/users", headers=admin_h, json={**body, "reason": LY_DO})  # noqa: E731
    sai = tao({**dong(student_code="22512200"), "roles": ["PARTICIPANT"]})
    assert sai.status_code == 400 and "studentCode" in sai.json()["details"]
    qtv = tao({**dong(email="qtv.moi@dau.edu.vn", student_code="2251220004"), "roles": ["ADMIN"]})
    assert qtv.status_code == 400

    tao_user(session_test, "cu.nguoi@dau.edu.vn", [ROLE_PARTICIPANT], "2251220005")
    trung = tao({**dong(email="moi.nguoi@dau.edu.vn", student_code="2251220005"), "roles": ["PARTICIPANT"]})
    assert trung.status_code == 409 and "studentCode" in trung.json()["details"]


# --------------------------------------------------------------------------- nhập CSV (BR-48)
def test_nhap_danh_sach_di_dung_duong_man_hinh(client, session_test, admin_h):
    rows = [
        dong(),
        dong("Trần Thị Bình", "binh.tran@dau.edu.vn", "Khoa Xây dựng", "2251220002"),
        dong("Phạm Cường", "cuong.pham@dau.edu.vn", "Khoa Đô thị", "2251220003"),
    ]
    res = client.post("/api/users/import", headers=admin_h, json={"rows": rows, "reason": LY_DO})
    assert res.status_code == 201, res.text
    assert res.json() == {"created": 3, "skipped": []}

    # Màn hình: danh sách -> lấy id từ phản hồi -> chi tiết
    ds = client.get("/api/users", headers=admin_h, params={"search": "2251220003"}).json()
    user_id = next(u["id"] for u in ds["items"] if u["email"] == "cuong.pham@dau.edu.vn")
    ct = client.get(f"/api/users/{user_id}", headers=admin_h).json()
    assert ct["studentCode"] == "2251220003"
    assert ct["roles"] == ["PARTICIPANT"]
    assert ct["mustChangePassword"] is True and ct["emailVerified"] is True

    assert dang_nhap(client, "2251220003", "2251220003").status_code == 200
    with session_test() as s:
        assert s.query(AuditLog).filter(AuditLog.action == "USER_CREATE", AuditLog.reason == LY_DO).count() == 3


def test_nhap_mot_dong_sai_thi_khong_tao_dong_nao_bao_theo_so_dong(client, session_test, admin_h):
    tao_user(session_test, "nguoi.khac@dau.edu.vn", [ROLE_PARTICIPANT], "2251220099")
    rows = [
        dong(),  # dòng 2 — hợp lệ
        dong(full_name="", email="b@dau.edu.vn", student_code="2251220002"),  # dòng 3 — thiếu họ tên
        dong(email="c@gmail.com", student_code="2251220003"),  # dòng 4 — ngoài trường
        dong(email="d@dau.edu.vn", student_code=None),  # dòng 5 — thiếu MSSV
        dong(email="an.le@dau.edu.vn", student_code="2251220006"),  # dòng 6 — trùng email dòng 2
        dong(email="e@dau.edu.vn", student_code="2251220099"),  # dòng 7 — MSSV của tài khoản khác
        dong(email="f@dau.edu.vn", student_code="2251220001"),  # dòng 8 — trùng MSSV dòng 2
        dong(email="g@dau.edu.vn", student_code="225122"),  # dòng 9 — MSSV sai dạng
    ]
    res = client.post("/api/users/import", headers=admin_h, json={"rows": rows, "reason": LY_DO})
    assert res.status_code == 400, res.text
    loi = res.json()["details"]
    assert set(loi) == {"3", "4", "5", "6", "7", "8", "9"}
    assert "họ tên" in loi["3"] and "@dau.edu.vn" in loi["4"] and loi["5"] == "Thiếu MSSV"
    assert "Trùng email với dòng 2" in loi["6"] and "tài khoản khác" in loi["7"]
    assert "Trùng MSSV với dòng 2" in loi["8"] and "10 chữ số" in loi["9"]
    with session_test() as s:
        assert s.query(User).count() == 2  # admin + người có sẵn — không tạo thêm ai


def test_nhap_lai_cung_file_bo_qua_email_da_co(client, admin_h):
    rows = [dong(), dong("Trần Thị Bình", "binh.tran@dau.edu.vn", student_code="2251220002")]
    assert client.post("/api/users/import", headers=admin_h, json={"rows": rows, "reason": LY_DO}).status_code == 201
    rows.append(dong("Mới Thêm", "moi.them@dau.edu.vn", student_code="2251220010"))
    res = client.post("/api/users/import", headers=admin_h, json={"rows": rows, "reason": LY_DO})
    assert res.status_code == 201
    assert res.json() == {
        "created": 1,
        "skipped": [{"row": 2, "email": "an.le@dau.edu.vn"}, {"row": 3, "email": "binh.tran@dau.edu.vn"}],
    }


def test_nhap_gioi_han_dong_ly_do_va_quyen(client, session_test, admin_h):
    qua = [dong(email=f"sv{i}@dau.edu.vn", student_code=str(2251220000 + i)) for i in range(201)]
    assert client.post("/api/users/import", headers=admin_h, json={"rows": qua, "reason": LY_DO}).status_code == 400
    assert client.post("/api/users/import", headers=admin_h, json={"rows": [], "reason": LY_DO}).status_code == 400
    assert client.post("/api/users/import", headers=admin_h, json={"rows": [dong()], "reason": "ngắn"}).status_code == 400

    tao_user(session_test, "gv.thuong@dau.edu.vn", [ROLE_PARTICIPANT])
    h = {"Authorization": f"Bearer {dang_nhap(client, 'gv.thuong@dau.edu.vn').json()['accessToken']}"}
    assert client.post("/api/users/import", headers=h, json={"rows": [dong()], "reason": LY_DO}).status_code == 403
    client.cookies.clear()
    assert client.post("/api/users/import", json={"rows": [dong()], "reason": LY_DO}).status_code == 401
