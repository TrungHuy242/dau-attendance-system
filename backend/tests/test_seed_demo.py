"""Seed cho bản demo công khai (C2, 23/11/2026).

- production mà KHÔNG bật DEMO_DEPLOY -> từ chối như trước.
- DEMO_DEPLOY mà thiếu / ngắn SEED_ADMIN_PASSWORD -> từ chối (không để Admin dùng mật khẩu chung "123456").
- DEMO_DEPLOY + mật khẩu đủ mạnh -> Admin dùng mật khẩu đó, tài khoản demo khác vẫn "123456", mật khẩu không bị in ra.

`seed_data()` mở `SessionLocal` (database đang chạy) — mọi test thay bằng session của DATABASE_URL_TEST TRƯỚC khi gọi.
"""

import pytest
from sqlalchemy.orm import Session, sessionmaker

import app.commands.seed as seed
from app.core.config import settings
from app.core.security import verify_password
from app.models.user import User
from tests.test_ban_to_chuc import clean_db  # noqa: F401 — clean_db la fixture autouse

MK_MANH = "Demo-DAU-2026-mat-khau-dai"


@pytest.fixture
def chay_seed(session_test: sessionmaker[Session], monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(seed, "SessionLocal", session_test)
    return seed.seed_data


def _mat_khau(session_test: sessionmaker[Session], email: str) -> str:
    with session_test() as s:
        return s.query(User).filter(User.email == email).one().hashed_password


def test_production_khong_bat_demo_thi_tu_choi(chay_seed, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "DEMO_DEPLOY", False)
    monkeypatch.setattr(settings, "SEED_ADMIN_PASSWORD", MK_MANH)
    with pytest.raises(SystemExit):
        chay_seed()


@pytest.mark.parametrize("mk", [None, "", "ngan-qua"])
def test_demo_thieu_mat_khau_admin_manh_thi_tu_choi(chay_seed, monkeypatch: pytest.MonkeyPatch, mk) -> None:
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "DEMO_DEPLOY", True)
    monkeypatch.setattr(settings, "SEED_ADMIN_PASSWORD", mk)
    with pytest.raises(SystemExit):
        chay_seed()


def test_demo_admin_dung_mat_khau_rieng_tai_khoan_khac_van_123456(
    chay_seed, session_test: sessionmaker[Session], monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str],
) -> None:
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "DEMO_DEPLOY", True)
    monkeypatch.setattr(settings, "SEED_ADMIN_PASSWORD", MK_MANH)
    chay_seed()

    admin = _mat_khau(session_test, "admin@dau.edu.vn")
    assert verify_password(MK_MANH, admin)
    assert not verify_password("123456", admin)
    assert verify_password("123456", _mat_khau(session_test, "quanly.nguyen@dau.edu.vn"))
    assert MK_MANH not in capsys.readouterr().out


def test_may_dev_khong_dat_bien_thi_nhu_cu(chay_seed, session_test: sessionmaker[Session], monkeypatch) -> None:
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "DEMO_DEPLOY", False)
    monkeypatch.setattr(settings, "SEED_ADMIN_PASSWORD", None)
    chay_seed()
    assert verify_password("123456", _mat_khau(session_test, "admin@dau.edu.vn"))
