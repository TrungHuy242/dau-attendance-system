"""Seed ban to chuc (T7): hai can bo gia la thanh vien SK-<nam>-001, su kien bat qua, chay lai an toan.

`seed_data()` mo `SessionLocal` (database dang chay). Moi test thay no bang session cua DATABASE_URL_TEST
TRUOC khi goi — khong co dong monkeypatch thi test se ghi vao database that.
"""

from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

import app.commands.seed as seed
from app.core.time import utcnow
from app.models.event import Event
from app.models.event_gift_receipt import EventGiftReceipt
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS, EventMember
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT, User
from tests.test_ban_to_chuc import clean_db, dang_nhap_lay_token  # noqa: F401 — clean_db la fixture autouse

OPS = "quanly.vanhanh@dau.edu.vn"
GUESTS = "quanly.moikhach@dau.edu.vn"


@pytest.fixture
def chay_seed(session_test: sessionmaker[Session], monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(seed, "SessionLocal", session_test)
    return seed.seed_data


def _sk001(s: Session) -> Event:
    return s.query(Event).filter(Event.code == f"SK-{utcnow().year}-001").one()


def test_hai_can_bo_la_thanh_vien_dung_nhom_va_su_kien_bat_qua(
    chay_seed, session_test: sessionmaker[Session],
) -> None:
    chay_seed()
    with session_test() as s:
        ev = _sk001(s)
        assert (ev.has_gifts, ev.gift_quantity) == (True, 30)
        lead = s.query(User).filter(User.email == "quanly.nguyen@dau.edu.vn").one()
        assert ev.organizer_id == lead.id
        theo_email = {
            s.get(User, m.user_id).email: (m.team, m.added_by_id)
            for m in s.query(EventMember).filter(EventMember.event_id == ev.id)
        }
        assert theo_email == {OPS: (EVENT_TEAM_OPERATIONS, lead.id), GUESTS: (EVENT_TEAM_GUESTS, lead.id)}
        for email in (OPS, GUESTS):
            u = s.query(User).filter(User.email == email).one()
            assert sorted(u.roles) == sorted([ROLE_PARTICIPANT, ROLE_ORGANIZER])
            assert u.is_active and not u.must_change_password
        # Su kien mau khac khong bat qua.
        khac = s.query(Event).filter(Event.code == f"SK-{utcnow().year}-002").one()
        assert (khac.has_gifts, khac.gift_quantity) == (False, None)


def test_chay_lai_khong_nhan_doi_va_dua_nhom_ve_dung(chay_seed, session_test: sessionmaker[Session]) -> None:
    chay_seed()
    with session_test() as s:
        ev = _sk001(s)
        ops = s.query(User).filter(User.email == OPS).one()
        m = s.query(EventMember).filter(EventMember.event_id == ev.id, EventMember.user_id == ops.id).one()
        m.team = EVENT_TEAM_GUESTS  # ai do doi nhom luc demo
        s.commit()
    chay_seed()
    with session_test() as s:
        ev = _sk001(s)
        assert s.query(EventMember).filter(EventMember.event_id == ev.id).count() == 2
        ops = s.query(User).filter(User.email == OPS).one()
        m = s.query(EventMember).filter(EventMember.event_id == ev.id, EventMember.user_id == ops.id).one()
        assert m.team == EVENT_TEAM_OPERATIONS
        assert s.query(User).filter(User.email.in_([OPS, GUESTS])).count() == 2


def test_seed_lai_xoa_bien_nhan_qua_cua_su_kien_mau(chay_seed, session_test: sessionmaker[Session]) -> None:
    chay_seed()
    with session_test() as s:
        ev = _sk001(s)
        sv = s.query(User).filter(User.email == "sv.2100000001@dau.edu.vn").one()
        lead = s.query(User).filter(User.email == "quanly.nguyen@dau.edu.vn").one()
        s.add(EventGiftReceipt(event_id=ev.id, participant_id=sv.id, given_by_id=lead.id,
                               given_by_name=lead.full_name, given_at=datetime(2026, 11, 15, 3, 0, tzinfo=timezone.utc)))
        s.commit()
        ev_id = ev.id
    chay_seed()
    with session_test() as s:
        assert s.query(EventGiftReceipt).filter(EventGiftReceipt.event_id == ev_id).count() == 0


def test_duong_man_hinh_thanh_vien_sau_seed(chay_seed, client: TestClient) -> None:
    """/organizer/events -> id tu phan hoi -> /events/:id -> /events/:id/members (CLAUDE.md muc 12)."""
    chay_seed()
    for email, tu_cach in ((OPS, "OPERATIONS"), (GUESTS, "GUESTS")):
        h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email, '123456')}"}
        ds = client.get("/api/organizer/events", headers=h).json()
        ev = next(e for e in ds if e["code"].endswith("-001"))
        assert ev["myAccess"] == tu_cach
        chi_tiet = client.get(f"/api/events/{ev['id']}", headers=h)
        assert chi_tiet.status_code == 200 and chi_tiet.json()["myAccess"] == tu_cach
        tv = client.get(f"/api/events/{ev['id']}/members", headers=h)
        assert tv.status_code == 200
        assert {m["team"] for m in tv.json()} == {"OPERATIONS", "GUESTS"}


def test_khach_mau_la_khach_ngoai_truong_con_lai_khong(chay_seed, session_test: sessionmaker[Session]) -> None:
    """khach01 la khach that (BR-06, man Qua ghi "Khach"); tai khoan truong khong bi danh dau nham."""
    chay_seed()
    with session_test() as s:
        khach = s.query(User).filter(User.email == "khach01@truong-ngoai.test").one()
        assert khach.is_guest is True
        con_lai = s.query(User).filter(User.email != "khach01@truong-ngoai.test").all()
        assert con_lai and all(u.is_guest is False for u in con_lai)
        # Chay lai: co duoc giu, khong bi ghi de ve False.
    chay_seed()
    with session_test() as s:
        assert s.query(User).filter(User.email == "khach01@truong-ngoai.test").one().is_guest is True
