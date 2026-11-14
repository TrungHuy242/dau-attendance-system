"""Ca biên quà tặng (T3): khóa dòng sự kiện, giờ trong câu báo theo giờ Việt Nam, phát lại sau khi bỏ đánh dấu,
người có mặt ở sự kiện khác, giới hạn đầu vào, sự kiện mang hasGifts qua đúng đường màn hình.
"""

import threading
from datetime import datetime, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.models.event import Event
from app.models.event_gift_receipt import EventGiftReceipt
from app.models.session import ATTENDANCE_STATUS_PRESENT, SESSION_STATUS_OPEN
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT
from tests.test_ban_to_chuc import (  # noqa: F401 — clean_db là fixture autouse
    clean_db,
    dang_nhap_lay_token,
    tao_attendance,
    tao_dang_ky,
    tao_phien,
    tao_su_kien,
    tao_user,
)

ORG = [ROLE_PARTICIPANT, ROLE_ORGANIZER]


def _san_sang(session_test: sessionmaker[Session], client: TestClient, so_luong: int | None = 5):
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    with session_test() as s:
        e = s.get(Event, ev.id)
        e.has_gifts, e.gift_quantity = True, so_luong
        s.commit()
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    sv = tao_user(session_test, "Sinh Viên Giả", "sv@truong-ngoai.test")
    tao_dang_ky(session_test, ev.id, sv.id)
    tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, lead.email)}"}
    return lead, ev, sv, h


def test_phat_qua_cho_khoa_dong_su_kien(client: TestClient, session_test: sessionmaker[Session]) -> None:
    """Chứng minh POST gifts thật sự chờ khóa dòng sự kiện, không phụ thuộc may rủi của đua luồng:
    giữ khóa ở một phiên CSDL khác -> request phải đứng chờ; nhả khóa -> request xong 201.

    Giữ FOR NO KEY UPDATE chứ không phải FOR UPDATE: INSERT dòng quà có khóa ngoại tới events nên lấy FOR KEY SHARE,
    vốn bị FOR UPDATE chặn -> request sẽ đứng chờ dù code không khóa gì. FOR NO KEY UPDATE không chặn khóa ngoại,
    chỉ chặn FOR UPDATE của code, nên test chỉ xanh khi code thật sự khóa dòng.
    """
    _, ev, sv, h = _san_sang(session_test, client)
    giu_khoa = session_test()
    giu_khoa.query(Event).filter(Event.id == ev.id).with_for_update(key_share=True).one()
    kq: dict[str, int] = {}
    luong = threading.Thread(
        target=lambda: kq.update(code=client.post(
            f"/api/events/{ev.id}/gifts", headers=h, json={"participantId": sv.id}).status_code))
    luong.start()
    luong.join(timeout=1.5)
    con_cho = luong.is_alive()
    giu_khoa.rollback()
    giu_khoa.close()
    luong.join(timeout=15)
    assert con_cho, "POST gifts không chờ khóa dòng sự kiện (thiếu with_for_update)"
    assert kq.get("code") == 201


def test_cau_bao_da_nhan_dung_gio_viet_nam(client: TestClient, session_test: sessionmaker[Session]) -> None:
    _, ev, sv, h = _san_sang(session_test, client)
    assert client.post(f"/api/events/{ev.id}/gifts", headers=h, json={"participantId": sv.id}).status_code == 201
    with session_test() as s:
        s.query(EventGiftReceipt).filter(EventGiftReceipt.event_id == ev.id).one().given_at = datetime(
            2026, 11, 14, 1, 30, tzinfo=timezone.utc)
        s.commit()
    r = client.post(f"/api/events/{ev.id}/gifts", headers=h, json={"participantId": sv.id})
    assert r.status_code == 409
    assert "08:30" in r.json()["message"], r.json()["message"]


def test_bo_danh_dau_roi_phat_lai_va_so_con_lai(client: TestClient, session_test: sessionmaker[Session]) -> None:
    _, ev, sv, h = _san_sang(session_test, client, so_luong=1)
    url = f"/api/events/{ev.id}/gifts"
    assert client.post(url, headers=h, json={"participantId": sv.id}).status_code == 201
    assert client.get(url, headers=h).json()["summary"] == {"quantity": 1, "given": 1, "remaining": 0}
    assert client.request("DELETE", f"{url}/{sv.id}", headers=h, json={"reason": "Phát nhầm người"}).status_code == 204
    assert client.get(url, headers=h).json()["summary"] == {"quantity": 1, "given": 0, "remaining": 1}
    assert client.post(url, headers=h, json={"participantId": sv.id}).status_code == 201


def test_co_mat_o_su_kien_khac_khong_duoc_phat(client: TestClient, session_test: sessionmaker[Session]) -> None:
    lead, ev, _, h = _san_sang(session_test, client)
    ev2 = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    phien2 = tao_phien(session_test, ev2.id, status=SESSION_STATUS_OPEN)
    nguoi_khac = tao_user(session_test, "Người Khác", "khac@truong-ngoai.test")
    tao_attendance(session_test, phien2.id, nguoi_khac.id, status=ATTENDANCE_STATUS_PRESENT)
    r = client.post(f"/api/events/{ev.id}/gifts", headers=h, json={"participantId": nguoi_khac.id})
    assert r.status_code == 422


def test_dau_vao_sai(client: TestClient, session_test: sessionmaker[Session]) -> None:
    _, ev, sv, h = _san_sang(session_test, client)
    url = f"/api/events/{ev.id}/gifts"
    assert client.post(url, headers=h, json={"participantId": sv.id}).status_code == 201
    assert client.request("DELETE", f"{url}/{sv.id}", headers=h, json={"reason": "A" * 300}).status_code == 400
    assert client.request("DELETE", f"{url}/{sv.id}", headers=h, json={}).status_code == 400
    assert client.post(url, headers=h, json={}).status_code == 400


def test_tao_su_kien_co_qua_di_dung_duong_man_hinh(client: TestClient, session_test: sessionmaker[Session]) -> None:
    """Tạo bản nháp có quà -> lấy id từ danh sách của mình -> chi tiết mang đúng hasGifts, giftQuantity."""
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, lead.email)}"}
    ev = tao_su_kien(session_test, lead.id, is_published=False)
    mau = {
        "name": "Hội thảo có quà", "startsAt": ev.starts_at.isoformat(), "endsAt": ev.ends_at.isoformat(),
        "venueName": "Hội trường A", "venueType": "INDOOR",
        "registrationDeadline": ev.registration_deadline.isoformat(), "audience": "PUBLIC",
    }
    assert client.post("/api/events", headers=h, json={**mau, "hasGifts": False, "giftQuantity": 3}).status_code == 400
    assert client.post("/api/events", headers=h, json={**mau, "hasGifts": True, "giftQuantity": 0}).status_code == 400
    assert client.post("/api/events", headers=h, json={**mau, "hasGifts": True, "giftQuantity": 30}).status_code == 201
    ds = client.get("/api/organizer/events", headers=h).json()
    eid = next(e["id"] for e in ds if e["name"] == "Hội thảo có quà")
    chi_tiet = client.get(f"/api/events/{eid}", headers=h).json()
    assert (chi_tiet["hasGifts"], chi_tiet["giftQuantity"]) == (True, 30)
    pub = client.get(f"/api/public/events/{eid}")
    assert pub.status_code == 404  # bản nháp không lộ ra công khai
