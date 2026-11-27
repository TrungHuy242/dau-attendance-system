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


def test_su_kien_mau_co_bieu_mau_dang_ky(chay_seed, session_test: sessionmaker[Session], client, monkeypatch) -> None:
    """N5: SK-<nam>-BM có biểu mẫu (MSSV + Lớp bắt buộc, 3 câu hỏi riêng, lời cảm ơn), ngưỡng 80 %; lưu qua đúng hàm
    của máy chủ (có version) nên API công khai đọc được; chạy seed lần hai không lỗi, không tăng version."""
    from app.core.time import utcnow
    from app.models.event import Event

    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "DEMO_DEPLOY", False)
    chay_seed()
    ma = f"SK-{utcnow().year}-BM"
    with session_test() as s:
        ev = s.query(Event).filter(Event.code == ma).one()
        ev_id, v1 = ev.id, ev.registration_form["version"]
        assert ev.min_presence_percent == 80

    # Đi đúng đường màn hình: danh sách công khai -> id từ phản hồi -> chi tiết
    ds = client.get("/api/public/events").json()
    ds = ds if isinstance(ds, list) else ds["items"]
    dong = next(e for e in ds if e["code"] == ma)
    bm = client.get(f"/api/public/events/{dong['id']}").json()["registrationForm"]
    assert dong["id"] == ev_id
    assert bm["fields"]["studentCode"] == "REQUIRED" and bm["fields"]["className"] == "REQUIRED"
    assert [q["type"] for q in bm["questions"]] == ["SINGLE", "MULTI", "PARAGRAPH"]
    assert bm["questions"][1]["allowOther"] is True
    assert bm["thankYou"].startswith("Kết quả tuyển chọn")

    chay_seed()
    with session_test() as s:
        assert s.query(Event).filter(Event.code == ma).one().registration_form["version"] == v1


def test_seed_khong_de_su_kien_nguoi_dung_tao(chay_seed, session_test: sessionmaker[Session], monkeypatch) -> None:
    """Hồi quy 27/11: bản công khai có sự kiện người dùng tạo mang mã tự sinh SK-<năm>-006. Seed chạy lại KHÔNG được
    ghi đè nó (sự kiện mẫu có biểu mẫu dùng mã SK-<năm>-BM), và mã tự sinh kế tiếp vẫn là số."""
    from app.core.time import utcnow
    from app.models.event import Event
    from app.services.event_service import generate_event_code

    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "DEMO_DEPLOY", False)
    chay_seed()
    nam = utcnow().year
    with session_test() as s:
        ql = s.query(User).filter(User.email == "quanly.nguyen@dau.edu.vn").one()
        ma_nguoi_dung = generate_event_code(s)
        assert ma_nguoi_dung == f"SK-{nam}-006"  # 001..005 của seed, BM không chen vào dãy số
        mau = s.query(Event).filter(Event.code == f"SK-{nam}-001").one()
        s.add(Event(
            code=ma_nguoi_dung, name="Sự kiện người dùng tự tạo", description="Không được bị seed ghi đè",
            starts_at=mau.starts_at, ends_at=mau.ends_at, registration_deadline=mau.registration_deadline,
            venue_name="Phòng 101", venue_type=mau.venue_type, capacity=10, audience=mau.audience,
            organizer_id=ql.id, published_at=mau.published_at,
        ))
        s.commit()
    chay_seed()
    with session_test() as s:
        ev = s.query(Event).filter(Event.code == f"SK-{nam}-006").one()
        assert (ev.name, ev.venue_name, ev.capacity, ev.registration_form) == (
            "Sự kiện người dùng tự tạo", "Phòng 101", 10, None)
        assert generate_event_code(s) == f"SK-{nam}-007"
