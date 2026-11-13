"""Ca biên khách mời (T2): chuỗi quá dài, ghi đồng thời, trạng thái không lẫn sự kiện, xóa bản nháp, nhập 200 dòng.

Lỗi kiểm dữ liệu đầu vào trả 400 VALIDATION_ERROR theo quy ước chung của dự án (app/core/errors.py).
"""

from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.models.event_member import EVENT_TEAM_GUESTS
from app.models.session import ATTENDANCE_STATUS_ABSENT, SESSION_STATUS_OPEN
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT
from tests.test_ban_to_chuc import (  # noqa: F401
    clean_db,
    dang_nhap_lay_token,
    tao_attendance,
    tao_dang_ky,
    tao_phien,
    tao_su_kien,
    tao_thanh_vien,
    tao_user,
)

ORG = [ROLE_PARTICIPANT, ROLE_ORGANIZER]


def _lead(client: TestClient, session_test: sessionmaker[Session]):
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    ev = tao_su_kien(session_test, lead.id, is_published=True)
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, lead.email)}"}
    return lead, ev, h


def _them(client, h, ev_id, email, ten="Khách Thử", don_vi="Viện Giả Lập"):
    return client.post(f"/api/events/{ev_id}/invitations", headers=h,
                       json={"fullName": ten, "email": email, "organization": don_vi})


def _trang_thai(client, h, ev_id) -> dict:
    return {r["email"]: r["status"] for r in client.get(f"/api/events/{ev_id}/invitations", headers=h).json()}


def test_ho_ten_qua_dai_khong_500(client: TestClient, session_test: sessionmaker[Session]) -> None:
    _, ev, h = _lead(client, session_test)
    r = _them(client, h, ev.id, "dai@truong-ngoai.test", ten="A" * 300)
    assert r.status_code == 400, r.status_code
    r = _them(client, h, ev.id, "dai2@truong-ngoai.test", don_vi="B" * 300)
    assert r.status_code == 400, r.status_code


def test_nhap_dong_qua_dai_bi_bo_qua_khong_500(client: TestClient, session_test: sessionmaker[Session]) -> None:
    _, ev, h = _lead(client, session_test)
    r = client.post(f"/api/events/{ev.id}/invitations/import", headers=h, json={"rows": [
        {"fullName": "A" * 300, "email": "x1@truong-ngoai.test", "organization": "Viện"},
        {"fullName": "Bình Thường", "email": "x2@truong-ngoai.test", "organization": "Viện"},
    ]})
    assert r.status_code == 200, r.status_code
    assert r.json()["created"] == 1
    assert [(s["index"], s["reason"]) for s in r.json()["skipped"]] == [(1, "Họ và tên quá 255 ký tự")]


def test_sua_ho_ten_qua_dai_khong_500(client: TestClient, session_test: sessionmaker[Session]) -> None:
    _, ev, h = _lead(client, session_test)
    inv = _them(client, h, ev.id, "s@truong-ngoai.test").json()
    r = client.patch(f"/api/events/{ev.id}/invitations/{inv['id']}", headers=h, json={"fullName": "A" * 300})
    assert r.status_code == 400, r.status_code


def test_hai_request_cung_email_cung_luc_khong_500(client: TestClient, session_test: sessionmaker[Session]) -> None:
    _, ev, h = _lead(client, session_test)
    with ThreadPoolExecutor(max_workers=4) as ex:
        kq = list(ex.map(lambda _: _them(client, h, ev.id, "dong.thoi@truong-ngoai.test").status_code, range(4)))
    assert sorted(kq).count(201) == 1 and all(c in (201, 409) for c in kq), kq


def test_dang_ky_su_kien_khac_va_vang_mat_khong_doi_trang_thai(
    client: TestClient, session_test: sessionmaker[Session],
) -> None:
    lead, ev, h = _lead(client, session_test)
    ev_khac = tao_su_kien(session_test, lead.id, is_published=True)
    a = tao_user(session_test, "Người A", "a@truong-ngoai.test")
    b = tao_user(session_test, "Người B", "b@truong-ngoai.test")
    _them(client, h, ev.id, a.email)
    _them(client, h, ev.id, b.email)
    tao_dang_ky(session_test, ev_khac.id, a.id)  # đăng ký sự kiện KHÁC
    tao_dang_ky(session_test, ev.id, b.id)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tao_attendance(session_test, phien.id, b.id, status=ATTENDANCE_STATUS_ABSENT)  # vắng
    tt = _trang_thai(client, h, ev.id)
    assert tt == {a.email: "INVITED", b.email: "REGISTERED"}


def test_sua_email_cung_dia_chi_khac_hoa_thuong_khong_409(
    client: TestClient, session_test: sessionmaker[Session],
) -> None:
    _, ev, h = _lead(client, session_test)
    inv = _them(client, h, ev.id, "giu@truong-ngoai.test").json()
    r = client.patch(f"/api/events/{ev.id}/invitations/{inv['id']}", headers=h, json={"email": "GIU@truong-ngoai.test"})
    assert r.status_code == 200 and r.json()["email"] == "giu@truong-ngoai.test"
    assert client.patch(f"/api/events/{ev.id}/invitations/{inv['id']}", headers=h, json={"fullName": "  "}).status_code == 400
    assert client.patch(f"/api/events/{ev.id}/invitations/{inv['id']}", headers=h, json={"email": "sai"}).status_code == 400


def test_xoa_ban_nhap_co_khach_moi(client: TestClient, session_test: sessionmaker[Session]) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    nhap = tao_su_kien(session_test, lead.id, is_published=False)
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, lead.email)}"}
    assert _them(client, h, nhap.id, "nhap@truong-ngoai.test").status_code == 201
    assert client.delete(f"/api/events/{nhap.id}", headers=h).status_code == 204


def test_nhap_dung_200_dong_va_guests_tao_duoc(client: TestClient, session_test: sessionmaker[Session]) -> None:
    lead, ev, _ = _lead(client, session_test)
    g = tao_user(session_test, "Mời Khách", "guests@dau.edu.vn", roles=ORG)
    tao_thanh_vien(session_test, ev.id, g.id, EVENT_TEAM_GUESTS, lead.id)
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, g.email)}"}
    rows = [{"fullName": f"Khách {i}", "email": f"k{i}@truong-ngoai.test", "organization": "Viện"} for i in range(200)]
    r = client.post(f"/api/events/{ev.id}/invitations/import", headers=h, json={"rows": rows})
    assert r.status_code == 200 and r.json() == {"created": 200, "skipped": []}
    assert len(client.get(f"/api/events/{ev.id}/invitations", headers=h).json()) == 200


def test_nhap_dong_sai_kieu_khong_hong_ca_lo(client: TestClient, session_test: sessionmaker[Session]) -> None:
    _, ev, h = _lead(client, session_test)
    r = client.post(f"/api/events/{ev.id}/invitations/import", headers=h, json={"rows": [
        {"fullName": "Thiếu Email", "organization": "Viện"},
        {"fullName": "Đủ", "email": "du@truong-ngoai.test", "organization": "Viện", "note": ""},
    ]})
    assert r.status_code == 200
    assert r.json()["created"] == 1 and r.json()["skipped"][0]["index"] == 1
