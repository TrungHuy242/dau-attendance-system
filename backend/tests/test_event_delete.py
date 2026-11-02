"""Kiểm thử xóa bản nháp sự kiện (DELETE /events/{id}, docs/04 mục 5.1).

Đi đúng đường màn hình (CLAUDE.md mục 12): GET /organizer/events -> lấy id TỪ PHẢN HỒI -> DELETE -> danh sách
không còn sự kiện đó, nhật ký có dòng EVENT_DELETE.
"""

import uuid
from datetime import timedelta
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import hash_password
from app.core.time import utcnow
from app.models.audit_log import AuditLog
from app.models.event import AUDIENCE_PUBLIC, VENUE_TYPE_INDOOR, Event
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User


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


def tao_user(session_test, email: str, roles: list[str]) -> User:
    with session_test() as s:
        u = User(
            full_name="Người Thử",
            email=email,
            hashed_password=hash_password("password123"),
            roles=roles,
            organization="Phòng Đào tạo",
            email_verified=True,
            is_active=True,
            must_change_password=False,
            token_version=1,
        )
        s.add(u)
        s.commit()
        s.refresh(u)
        return u


def tao_su_kien(session_test, organizer_id: str, *, published: bool) -> str:
    now = utcnow()
    with session_test() as s:
        ev = Event(
            code=f"SK-X-{uuid.uuid4().hex[:8]}",
            name="Sự kiện thử xóa",
            starts_at=now + timedelta(days=3),
            ends_at=now + timedelta(days=3, hours=2),
            registration_deadline=now + timedelta(days=2),
            venue_name="Hội trường A",
            venue_type=VENUE_TYPE_INDOOR,
            audience=AUDIENCE_PUBLIC,
            capacity=50,
            published_at=now - timedelta(hours=1) if published else None,
            organizer_id=organizer_id,
        )
        s.add(ev)
        s.commit()
        return ev.id


def dang_nhap(client: TestClient, email: str) -> dict:
    tok = client.post("/api/auth/login", json={"email": email, "password": "password123"}).json()["accessToken"]
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture
def ql(session_test) -> User:
    return tao_user(session_test, "ql.xoa@dau.edu.vn", [ROLE_PARTICIPANT, ROLE_ORGANIZER])


def test_chu_su_kien_xoa_ban_nhap_di_dung_duong_man_hinh(client, session_test, ql):
    tao_su_kien(session_test, ql.id, published=False)
    h = dang_nhap(client, ql.email)
    ds = client.get("/api/organizer/events", headers=h).json()
    event_id = ds[0]["id"]
    assert ds[0]["status"] == "DRAFT"

    res = client.delete(f"/api/events/{event_id}", headers=h)
    assert res.status_code == 204
    assert all(e["id"] != event_id for e in client.get("/api/organizer/events", headers=h).json())
    assert client.get(f"/api/events/{event_id}", headers=h).status_code == 404
    with session_test() as s:
        nk = s.query(AuditLog).filter(AuditLog.action == "EVENT_DELETE").one()
        assert nk.target_id == event_id and "Sự kiện thử xóa" in nk.target_label


def test_su_kien_da_cong_bo_khong_xoa_duoc(client, session_test, ql):
    event_id = tao_su_kien(session_test, ql.id, published=True)
    res = client.delete(f"/api/events/{event_id}", headers=dang_nhap(client, ql.email))
    assert res.status_code == 422 and "bản nháp" in res.json()["message"]
    with session_test() as s:
        assert s.get(Event, event_id) is not None
        assert s.query(AuditLog).filter(AuditLog.action == "EVENT_DELETE").count() == 0


def test_nguoi_quan_ly_khac_khong_xoa_duoc_ban_nhap_nguoi_khac(client, session_test, ql):
    khac = tao_user(session_test, "ql.khac@dau.edu.vn", [ROLE_PARTICIPANT, ROLE_ORGANIZER])
    event_id = tao_su_kien(session_test, ql.id, published=False)
    # Bản nháp của người khác không lộ ra: 404 như không tồn tại
    assert client.delete(f"/api/events/{event_id}", headers=dang_nhap(client, khac.email)).status_code == 404
    with session_test() as s:
        assert s.get(Event, event_id) is not None


def test_admin_va_nguoi_tham_gia_khong_xoa_duoc(client, session_test, ql):
    admin = tao_user(session_test, "admin.xoa@dau.edu.vn", [ROLE_ADMIN])
    sv = tao_user(session_test, "sv.xoa@dau.edu.vn", [ROLE_PARTICIPANT])
    event_id = tao_su_kien(session_test, ql.id, published=False)
    assert client.delete(f"/api/events/{event_id}", headers=dang_nhap(client, admin.email)).status_code == 403
    client.cookies.clear()
    assert client.delete(f"/api/events/{event_id}", headers=dang_nhap(client, sv.email)).status_code == 403
    with session_test() as s:
        assert s.get(Event, event_id) is not None


def test_khong_ton_tai_va_chua_dang_nhap(client, session_test, ql):
    assert client.delete("/api/events/khong-co", headers=dang_nhap(client, ql.email)).status_code == 404
    client.cookies.clear()
    assert client.delete(f"/api/events/{tao_su_kien(session_test, ql.id, published=False)}").status_code == 401
