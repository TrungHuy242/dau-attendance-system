"""Quyền CSDL của tài khoản ứng dụng (B6, 01/11/2026).

Ứng dụng chạy bằng tài khoản thuộc nhóm `dau_app_quyen` (migration e5b9c3d7a128). Kiểm bằng CHÍNH tài khoản đó, không
bằng `postgres`: nhật ký (`audit_logs`, `attendance_changes`) chỉ đọc + ghi thêm — sửa, xóa, TRUNCATE đều bị CSDL từ
chối; bảng thường vẫn đọc / ghi / sửa / xóa được; không TRUNCATE, không sửa cấu trúc bảng.

Mẹo kiểm quyền không cần dữ liệu: PostgreSQL kiểm quyền lúc lập kế hoạch câu lệnh, nên `UPDATE ... WHERE false`
vẫn bị từ chối nếu thiếu quyền UPDATE, và chạy được nếu có quyền.
"""

import secrets
import uuid
from typing import Generator

import pytest
from psycopg import sql
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.exc import ProgrammingError

from app.commands import tao_tai_khoan_csdl
from app.core.config import settings

NHOM = "dau_app_quyen"


def _xoa_role(engine_chu: Engine, ten: str) -> None:
    ten_csdl = make_url(settings.DATABASE_URL_TEST).database
    with engine_chu.connect() as c:
        c.execute(text(f'REVOKE CONNECT ON DATABASE "{ten_csdl}" FROM "{ten}"'))
        c.execute(text(f'DROP ROLE IF EXISTS "{ten}"'))
        c.commit()


@pytest.fixture
def engine_ung_dung(engine_test: Engine) -> Generator[Engine, None, None]:
    """Tài khoản đăng nhập tạm, cùng nhóm quyền với tài khoản ứng dụng thật."""
    ten = f"dau_app_thu_{uuid.uuid4().hex[:8]}"
    mat_khau = secrets.token_urlsafe(16)
    ten_csdl = make_url(settings.DATABASE_URL_TEST).database
    raw = engine_test.raw_connection()
    try:
        cur = raw.cursor()
        cur.execute(sql.SQL("CREATE ROLE {} LOGIN PASSWORD {} IN ROLE {}").format(
            sql.Identifier(ten), sql.Literal(mat_khau), sql.Identifier(NHOM)))
        cur.execute(sql.SQL("GRANT CONNECT ON DATABASE {} TO {}").format(sql.Identifier(ten_csdl), sql.Identifier(ten)))
        raw.commit()
    finally:
        raw.close()
    engine = create_engine(make_url(settings.DATABASE_URL_TEST).set(username=ten, password=mat_khau))
    yield engine
    engine.dispose()
    _xoa_role(engine_test, ten)


def _chay(engine: Engine, cau: str) -> None:
    with engine.connect() as c:
        c.execute(text(cau))
        c.rollback()  # chỉ kiểm quyền, không để lại dữ liệu


def _bi_tu_choi(engine: Engine, cau: str) -> bool:
    try:
        _chay(engine, cau)
    except ProgrammingError as e:
        return "permission denied" in str(e.orig).lower() or "must be owner" in str(e.orig).lower()
    return False


@pytest.mark.parametrize("bang", ["audit_logs", "attendance_changes"])
def test_nhat_ky_chi_doc_va_ghi_them(engine_ung_dung: Engine, bang: str) -> None:
    _chay(engine_ung_dung, f"SELECT count(*) FROM {bang}")
    _chay(engine_ung_dung, f"INSERT INTO {bang} SELECT * FROM {bang} WHERE false")
    assert _bi_tu_choi(engine_ung_dung, f"UPDATE {bang} SET id = id WHERE false")
    assert _bi_tu_choi(engine_ung_dung, f"DELETE FROM {bang} WHERE false")
    assert _bi_tu_choi(engine_ung_dung, f"TRUNCATE {bang}")


def test_ghi_them_mot_dong_nhat_ky_that(engine_ung_dung: Engine, engine_test: Engine) -> None:
    """Ghi thêm thật một dòng (không chỉ kiểm kế hoạch) rồi đọc lại; dọn bằng tài khoản chủ bảng."""
    ma = str(uuid.uuid4())
    with engine_ung_dung.connect() as c:
        c.execute(text(
            "INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_type, target_id, target_label, created_at) "
            "VALUES (:id, 'x', 'Thử Quyền', 'ADMIN', 'THU_QUYEN', 'Event', 'x', 'thu', now())"
        ), {"id": ma})
        c.commit()
        assert c.execute(text("SELECT count(*) FROM audit_logs WHERE id = :id"), {"id": ma}).scalar_one() == 1
    with engine_test.connect() as c:
        c.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
        c.commit()


@pytest.mark.parametrize(
    ("bang", "cot"),
    [("users", "id"), ("events", "id"), ("registrations", "id"), ("attendance_records", "id"), ("face_profiles", "user_id")],
)
def test_bang_thuong_doc_ghi_sua_xoa_duoc_nhung_khong_truncate(engine_ung_dung: Engine, bang: str, cot: str) -> None:
    _chay(engine_ung_dung, f"SELECT count(*) FROM {bang}")
    _chay(engine_ung_dung, f"INSERT INTO {bang} SELECT * FROM {bang} WHERE false")
    _chay(engine_ung_dung, f"UPDATE {bang} SET {cot} = {cot} WHERE false")
    _chay(engine_ung_dung, f"DELETE FROM {bang} WHERE false")
    assert _bi_tu_choi(engine_ung_dung, f"TRUNCATE {bang}")


def test_khong_sua_cau_truc_va_phien_ban_migration(engine_ung_dung: Engine) -> None:
    assert _bi_tu_choi(engine_ung_dung, "ALTER TABLE events ADD COLUMN thu_quyen int")
    assert _bi_tu_choi(engine_ung_dung, "ALTER TABLE audit_logs DISABLE TRIGGER ALL")
    _chay(engine_ung_dung, "SELECT version_num FROM alembic_version")
    assert _bi_tu_choi(engine_ung_dung, "UPDATE alembic_version SET version_num = version_num WHERE false")


def test_lenh_tao_tai_khoan_tao_roi_dat_lai_mat_khau(engine_test: Engine, monkeypatch) -> None:
    """`python -m app.commands.tao_tai_khoan_csdl`: tạo tài khoản đăng nhập được, chạy lại thì đổi mật khẩu."""
    ten = f"dau_app_lenh_{uuid.uuid4().hex[:8]}"
    monkeypatch.setattr(settings, "MIGRATION_DATABASE_URL", settings.DATABASE_URL_TEST)
    monkeypatch.setattr(settings, "DB_APP_USER", ten)
    try:
        for _ in range(2):  # lần 2: tài khoản đã có -> đặt lại mật khẩu
            mat_khau = secrets.token_urlsafe(16)
            monkeypatch.setattr(settings, "DB_APP_PASSWORD", mat_khau)
            assert tao_tai_khoan_csdl.tao_tai_khoan() == 0
            e = create_engine(make_url(settings.DATABASE_URL_TEST).set(username=ten, password=mat_khau))
            assert _bi_tu_choi(e, "TRUNCATE audit_logs")  # thuộc đúng nhóm quyền
            e.dispose()
    finally:
        _xoa_role(engine_test, ten)


def test_lenh_tao_tai_khoan_tu_choi_khi_thieu_mat_khau(monkeypatch) -> None:
    monkeypatch.setattr(settings, "DB_APP_PASSWORD", None)
    assert tao_tai_khoan_csdl.tao_tai_khoan() == 1
