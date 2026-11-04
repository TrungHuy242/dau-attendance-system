"""Cấu hình các fixture dùng chung cho toàn bộ test suite.

Mọi test chạy trên DATABASE_URL_TEST, KHÔNG BAO GIỜ đụng database chạy:
- trước phiên test: kiểm hai chuỗi kết nối khác nhau, kết nối được, rồi dựng bảng bằng migration;
- dependency `get_db` bị ghi đè để mọi request dùng session của database test.
"""

from pathlib import Path
from typing import Generator

import pytest
from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.db.session import get_db, make_engine
from app.main import app as ung_dung
from app.services.auth_service import xoa_gioi_han_dang_nhap

GOC_BACKEND = Path(__file__).resolve().parents[1]


@pytest.fixture(autouse=True)
def bo_dem_dang_nhap_sach() -> None:
    """Bộ đếm đăng nhập sai nằm trong bộ nhớ tiến trình: không để lần sai của test này khóa test sau."""
    xoa_gioi_han_dang_nhap()


@pytest.fixture(scope="session")
def engine_test() -> Generator[Engine, None, None]:
    """Engine của database test, đã chạy migration tới bản mới nhất."""
    if settings.DATABASE_URL_TEST == settings.DATABASE_URL:
        pytest.exit("DATABASE_URL_TEST trùng DATABASE_URL — test sẽ ghi vào database thật. Dừng.", returncode=2)

    engine = make_engine(settings.DATABASE_URL_TEST)
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:  # noqa: BLE001 — chỉ để báo lỗi dễ hiểu rồi dừng
        pytest.exit(
            f"Không kết nối được database test (DATABASE_URL_TEST). Tạo database test trước — xem backend/README.md. "
            f"Lỗi: {type(exc).__name__}",
            returncode=2,
        )

    cau_hinh = Config(str(GOC_BACKEND / "alembic.ini"))
    cau_hinh.set_main_option("script_location", str(GOC_BACKEND / "alembic"))
    cau_hinh.attributes["sqlalchemy.url"] = settings.DATABASE_URL_TEST
    cau_hinh.attributes["skip_logging"] = True
    command.upgrade(cau_hinh, "head")

    yield engine
    engine.dispose()


@pytest.fixture(scope="session")
def session_test(engine_test: Engine) -> sessionmaker[Session]:
    return sessionmaker(autocommit=False, autoflush=False, bind=engine_test)


def ghi_de_db(app: FastAPI, session_test: sessionmaker[Session]) -> None:
    """Cho mọi request của `app` dùng session của database test."""

    def _get_db_test() -> Generator[Session, None, None]:
        db = session_test()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _get_db_test


@pytest.fixture(scope="session")
def client(session_test: sessionmaker[Session]) -> Generator[TestClient, None, None]:
    """TestClient của ứng dụng thật, chạy trên database test."""
    ghi_de_db(ung_dung, session_test)
    with TestClient(ung_dung) as test_client:
        yield test_client
    ung_dung.dependency_overrides.clear()
