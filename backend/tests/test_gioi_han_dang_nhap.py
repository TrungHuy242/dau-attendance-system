"""Giới hạn đăng nhập sai (BR-49, R-01): sai liên tiếp thì khóa tạm, không lộ tài khoản có tồn tại hay không."""

from typing import Generator, List

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.security import hash_password
from app.models.user import ROLE_ADMIN, ROLE_PARTICIPANT, User
from app.services import auth_service

MSSV = "2251229901"
MAT_KHAU = "mat-khau-dung"
SAI = "mat-khau-sai"
CAU_BAO = "Tài khoản hoặc mật khẩu không đúng."


@pytest.fixture(autouse=True)
def don_du_lieu(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(text("DELETE FROM users"))
            s.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


def tao_user(session_test: sessionmaker[Session], email: str, student_code: str | None, roles: List[str]) -> User:
    with session_test() as s:
        user = User(
            email=email,
            full_name="Tên Giả",
            hashed_password=hash_password(MAT_KHAU),
            roles=roles,
            organization="Khoa Kiến trúc",
            student_code=student_code,
            email_verified=True,
            is_active=True,
            must_change_password=False,
            token_version=1,
        )
        s.add(user)
        s.commit()
        s.refresh(user)
        return user


@pytest.fixture
def sinh_vien(session_test: sessionmaker[Session]) -> User:
    return tao_user(session_test, "sv.gia@dau.edu.vn", MSSV, [ROLE_PARTICIPANT])


def dang_nhap(client: TestClient, ten: str, mat_khau: str):
    return client.post("/api/auth/login", json={"identifier": ten, "password": mat_khau})


def sai_lien_tiep(client: TestClient, ten: str, so_lan: int) -> None:
    for _ in range(so_lan):
        assert dang_nhap(client, ten, SAI).status_code == 401


def test_sai_du_so_lan_thi_mat_khau_dung_cung_bi_tu_choi_cung_cau_bao(client: TestClient, sinh_vien: User) -> None:
    sai_lien_tiep(client, MSSV, settings.LOGIN_MAX_FAILURES)

    res = dang_nhap(client, MSSV, MAT_KHAU)

    assert res.status_code == 401
    assert res.json()["message"] == CAU_BAO


def test_chua_du_so_lan_thi_van_dang_nhap_duoc(client: TestClient, sinh_vien: User) -> None:
    sai_lien_tiep(client, MSSV, settings.LOGIN_MAX_FAILURES - 1)

    assert dang_nhap(client, MSSV, MAT_KHAU).status_code == 200


def test_dang_nhap_dung_xoa_bo_dem(client: TestClient, sinh_vien: User) -> None:
    """Không cộng dồn cả ngày: chỉ tính các lần sai LIÊN TIẾP."""
    sai_lien_tiep(client, MSSV, settings.LOGIN_MAX_FAILURES - 1)
    assert dang_nhap(client, MSSV, MAT_KHAU).status_code == 200

    sai_lien_tiep(client, MSSV, settings.LOGIN_MAX_FAILURES - 1)
    assert dang_nhap(client, MSSV, MAT_KHAU).status_code == 200


def test_ten_co_that_va_ten_khong_ton_tai_phan_hoi_giong_het(client: TestClient, sinh_vien: User) -> None:
    """Đếm theo tên gõ vào: khóa không phải dấu hiệu để dò tài khoản nào có thật."""
    ten_bia = "2251229999"
    sai_lien_tiep(client, MSSV, settings.LOGIN_MAX_FAILURES)
    sai_lien_tiep(client, ten_bia, settings.LOGIN_MAX_FAILURES)

    co_that = dang_nhap(client, MSSV, SAI)
    khong_co = dang_nhap(client, ten_bia, SAI)

    assert (co_that.status_code, co_that.json()) == (khong_co.status_code, khong_co.json())
    assert auth_service._dang_bi_khoa(ten_bia)


def test_het_thoi_gian_khoa_thi_dang_nhap_lai_duoc(
    client: TestClient, sinh_vien: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    gio = [1000.0]
    monkeypatch.setattr(auth_service, "_dong_ho", lambda: gio[0])
    sai_lien_tiep(client, MSSV, settings.LOGIN_MAX_FAILURES)

    gio[0] += settings.LOGIN_LOCK_MINUTES * 60 - 1
    assert dang_nhap(client, MSSV, MAT_KHAU).status_code == 401

    gio[0] += 1
    assert dang_nhap(client, MSSV, MAT_KHAU).status_code == 200


def test_thu_trong_luc_khoa_khong_keo_dai_thoi_gian_khoa(
    client: TestClient, sinh_vien: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    gio = [1000.0]
    monkeypatch.setattr(auth_service, "_dong_ho", lambda: gio[0])
    sai_lien_tiep(client, MSSV, settings.LOGIN_MAX_FAILURES)

    gio[0] += settings.LOGIN_LOCK_MINUTES * 60 - 1
    sai_lien_tiep(client, MSSV, settings.LOGIN_MAX_FAILURES)

    gio[0] += 1
    assert dang_nhap(client, MSSV, MAT_KHAU).status_code == 200


def test_cac_lan_sai_cach_xa_nhau_khong_cong_don(
    client: TestClient, sinh_vien: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    gio = [1000.0]
    monkeypatch.setattr(auth_service, "_dong_ho", lambda: gio[0])
    sai_lien_tiep(client, MSSV, settings.LOGIN_MAX_FAILURES - 1)

    gio[0] += settings.LOGIN_LOCK_MINUTES * 60 + 1
    sai_lien_tiep(client, MSSV, settings.LOGIN_MAX_FAILURES - 1)

    assert dang_nhap(client, MSSV, MAT_KHAU).status_code == 200


def test_bo_dem_tu_don_ten_het_han(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    gio = [1000.0]
    monkeypatch.setattr(auth_service, "_dong_ho", lambda: gio[0])
    for i in range(20):
        sai_lien_tiep(client, f"bia{i}@dau.edu.vn", 1)

    gio[0] += settings.LOGIN_LOCK_MINUTES * 60 + 1
    sai_lien_tiep(client, "ten.moi@dau.edu.vn", 1)

    assert list(auth_service._dem_sai) == ["ten.moi@dau.edu.vn"]


def test_khoa_mot_ten_khong_anh_huong_nguoi_khac(client: TestClient, session_test: sessionmaker[Session], sinh_vien: User) -> None:
    tao_user(session_test, "sv.khac@dau.edu.vn", "2251229902", [ROLE_PARTICIPANT])
    sai_lien_tiep(client, MSSV, settings.LOGIN_MAX_FAILURES)

    assert dang_nhap(client, "2251229902", MAT_KHAU).status_code == 200


def test_viet_hoa_va_khoang_trang_van_la_mot_ten(client: TestClient, session_test: sessionmaker[Session]) -> None:
    tao_user(session_test, "can.bo@dau.edu.vn", None, [ROLE_PARTICIPANT])
    for ten in ["can.bo@dau.edu.vn", "CAN.BO@dau.edu.vn", "  can.bo@dau.edu.vn  ", "Can.Bo@DAU.edu.vn", "can.bo@dau.edu.VN"]:
        assert dang_nhap(client, ten, SAI).status_code == 401

    assert dang_nhap(client, "can.bo@dau.edu.vn", MAT_KHAU).status_code == 401


def test_quan_tri_vien_cap_lai_mat_khau_thi_go_khoa(
    client: TestClient, session_test: sessionmaker[Session], sinh_vien: User
) -> None:
    """Đường ra của người bị khóa oan: không phải chờ hết 15 phút."""
    tao_user(session_test, "qtv.gia@dau.edu.vn", None, [ROLE_ADMIN])
    token = dang_nhap(client, "qtv.gia@dau.edu.vn", MAT_KHAU).json()["accessToken"]
    sai_lien_tiep(client, MSSV, settings.LOGIN_MAX_FAILURES)

    res = client.post(
        f"/api/users/{sinh_vien.id}/reset-password",
        headers={"Authorization": f"Bearer {token}"},
        json={"reason": "Sinh viên bị khóa đăng nhập"},
    )
    assert res.status_code == 200

    assert dang_nhap(client, MSSV, res.json()["temporaryPassword"]).status_code == 200
