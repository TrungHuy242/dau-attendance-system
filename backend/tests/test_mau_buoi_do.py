"""Kiểm thử mẫu dữ liệu và hướng dẫn tổ chức buổi đo (Việc A3)."""

from pathlib import Path
import re
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.commands.tong_hop_bang_tay import HEADER_CHINH_XAC, HEADER_GIA_MAO
from app.core.do_so_lieu import doc_bang_csv
from app.core.security import hash_password
from app.models.user import ROLE_ADMIN, User
from app.schemas.admin import UserImportRequest, UserImportResponse, UserImportRow
from app.services.user_admin_service import import_users

# Đường dẫn gốc repository và các file liên quan tính từ __file__
GOC_REPO = Path(__file__).resolve().parents[2]
DOCS_DO_SO_LIEU = GOC_REPO / "docs" / "do-so-lieu"
FILE_TNV = DOCS_DO_SO_LIEU / "mau_tai_khoan_tnv.csv"
FILE_CHINH_XAC = DOCS_DO_SO_LIEU / "mau_do_chinh_xac.csv"
FILE_GIA_MAO = DOCS_DO_SO_LIEU / "mau_chong_gia_mao.csv"
FILE_HUONG_DAN = DOCS_DO_SO_LIEU / "HUONG_DAN_BUOI_DO.md"
THU_MUC_COMMANDS = GOC_REPO / "backend" / "app" / "commands"
FILE_ROUTER = GOC_REPO / "frontend" / "src" / "app" / "router.tsx"


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    """Dọn dẹp database test trước và sau mỗi test case. Tuyệt đối không gọi SessionLocal."""
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(
                text(
                    "TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, "
                    "face_verifications, face_consents, face_profiles, attendance_changes, "
                    "attendance_records, checkin_sessions, registrations, events CASCADE"
                )
            )
            s.execute(text("DELETE FROM users"))
            s.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


def test_01_dong_dau_mau_tai_khoan_tnv() -> None:
    """Tình huống 1: Dòng đầu mau_tai_khoan_tnv.csv đúng 'Họ tên,Đơn vị,MSSV'."""
    assert FILE_TNV.is_file(), f"Không tìm thấy file: {FILE_TNV}"
    # Có BOM: thiếu nó thì Excel đọc sai tiếng Việt, lưu lại là hỏng tiêu đề (anh gặp ngày 07/11/2026).
    assert FILE_TNV.read_bytes().startswith(b"\xef\xbb\xbf")
    with open(FILE_TNV, "r", encoding="utf-8-sig") as f:
        first_line = f.readline().strip()
    assert first_line == "Họ tên,Đơn vị,MSSV"


def _nhap_tnv(db: Session) -> UserImportResponse:
    """Đưa file mẫu qua import_users như màn hình nhập CSV gửi lên, actor là admin tạo trong test."""
    bang = doc_bang_csv(str(FILE_TNV))
    rows = [
        UserImportRow(full_name=r[0], organization=r[1], student_code=r[2])
        for r in bang[1:]
        if r
    ]
    admin = User(
        full_name="Quản Trị Viên Test",
        email="admin.test@dau.edu.vn",
        hashed_password=hash_password("admin_pass123"),
        roles=[ROLE_ADMIN],
        organization="Phòng Đào tạo",
        email_verified=True,
        is_active=True,
        must_change_password=False,
        token_version=1,
    )
    db.add(admin)
    db.commit()
    return import_users(db, admin, UserImportRequest(rows=rows, reason="Cấp tài khoản thử nghiệm đo số liệu"))


def test_02_import_du_10_tai_khoan_tnv(session_test: sessionmaker[Session]) -> None:
    """Tình huống 2: Tạo đủ 10 tài khoản, không dòng nào bị từ chối."""
    with session_test() as db:
        res = _nhap_tnv(db)
        assert res.created == 10
        assert len(res.skipped) == 0

        danh_sach = db.query(User).filter(User.student_code.isnot(None)).all()
        assert {u.student_code for u in danh_sach} == {f"22512298{i:02d}" for i in range(1, 11)}


def test_03_dang_nhap_bang_mssv_va_bat_doi_mat_khau(
    session_test: sessionmaker[Session],
    client: TestClient,
) -> None:
    """Tình huống 3: Đăng nhập bằng MSSV 2251229801 và mật khẩu ban đầu: thành công, bị bắt đổi mật khẩu."""
    with session_test() as db:
        _nhap_tnv(db)

    res_login = client.post(
        "/api/auth/login",
        json={"identifier": "2251229801", "password": "2251229801"},
    )
    assert res_login.status_code == 200, res_login.text
    body = res_login.json()
    assert body["user"]["studentCode"] == "2251229801"
    assert body["user"]["mustChangePassword"] is True

    res_chan = client.get(
        "/api/me/registrations",
        headers={"Authorization": f"Bearer {body['accessToken']}"},
    )
    assert res_chan.status_code == 403
    assert res_chan.json().get("code") == "PASSWORD_CHANGE_REQUIRED"


def test_04_header_cac_file_mau_ghi_tay() -> None:
    """Tình huống 4: Header mau_do_chinh_xac.csv, mau_chong_gia_mao.csv khớp HEADER_CHINH_XAC, HEADER_GIA_MAO."""
    assert FILE_CHINH_XAC.is_file(), f"Không tìm thấy file: {FILE_CHINH_XAC}"
    bang_cx = doc_bang_csv(str(FILE_CHINH_XAC))
    assert len(bang_cx) > 0
    header_cx = [c.strip() for c in bang_cx[0]]
    assert header_cx == HEADER_CHINH_XAC

    assert FILE_GIA_MAO.is_file(), f"Không tìm thấy file: {FILE_GIA_MAO}"
    bang_gm = doc_bang_csv(str(FILE_GIA_MAO))
    assert len(bang_gm) > 0
    header_gm = [c.strip() for c in bang_gm[0]]
    assert header_gm == HEADER_GIA_MAO


def test_05_moi_lenh_trong_huong_dan_deu_ton_tai() -> None:
    """Tình huống 5: Mọi python -m app.commands.<tên> trong HUONG_DAN_BUOI_DO.md đều có file app/commands/<tên>.py tồn tại."""
    assert FILE_HUONG_DAN.is_file(), f"Không tìm thấy file: {FILE_HUONG_DAN}"
    with open(FILE_HUONG_DAN, "r", encoding="utf-8") as f:
        noi_dung = f.read()

    # Tìm mọi lệnh python -m app.commands.<tên>
    mau_tim = r"python\s+-m\s+app\.commands\.([a-zA-Z0-9_]+)"
    cac_lenh = set(re.findall(mau_tim, noi_dung))

    # Bắt buộc phải có ít nhất các lệnh cốt lõi
    assert len(cac_lenh) >= 3, f"Số lệnh tìm thấy quá ít: {cac_lenh}"

    for ten_lenh in cac_lenh:
        file_lenh = THU_MUC_COMMANDS / f"{ten_lenh}.py"
        assert file_lenh.is_file(), (
            f"Lệnh '{ten_lenh}' được nhắc tới trong {FILE_HUONG_DAN.name} "
            f"nhưng không tồn tại file: {file_lenh}"
        )


def test_06_duong_dan_man_hinh_trong_huong_dan_co_trong_router() -> None:
    """Thêm khi chấm A3: bản đầu ghi sai 3 đường dẫn màn hình, người tổ chức bấm theo sẽ ra trang 404."""
    noi_dung = FILE_HUONG_DAN.read_text(encoding="utf-8")
    router = FILE_ROUTER.read_text(encoding="utf-8")

    duong_dan = set(re.findall(r"`(/[a-z][^`]*)`", noi_dung))
    assert len(duong_dan) >= 4, f"Số đường dẫn tìm thấy quá ít: {duong_dan}"

    for day_du in duong_dan:
        if day_du == "/events":
            assert "path: '/events'" in router
            continue
        khop = re.fullmatch(r"/(?:admin|organizer|participant)/(.+)", day_du)
        assert khop, f"Đường dẫn '{day_du}' không thuộc nhánh nào của router.tsx"
        assert f"path: '{khop.group(1)}'" in router, f"Đường dẫn '{day_du}' không có trong router.tsx"
