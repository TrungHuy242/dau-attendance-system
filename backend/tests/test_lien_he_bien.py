"""Ca biên liên hệ (T4): nhánh tài khoản trường có tick, nhật ký từng file, cột và thứ tự CSV, lỗi đầu vào khi gỡ,
gỡ hai lần, Admin/OPERATIONS với includeEmail=false vẫn như cũ.
"""

import csv
import io
from datetime import datetime, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.models.audit_log import ACTION_CONTACT_EXPORT, ACTION_REPORT_EXPORT, AuditLog
from app.models.event import AUDIENCE_PUBLIC, Event
from app.models.event_member import EVENT_TEAM_OPERATIONS
from app.models.registration import Registration
from app.models.session import ATTENDANCE_STATUS_PRESENT, SESSION_STATUS_OPEN
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User
from tests.test_ban_to_chuc import (  # noqa: F401 — clean_db là fixture autouse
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


def _san_sang(session_test: sessionmaker[Session], client: TestClient):
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=2)
    with session_test() as s:
        s.get(Event, ev.id).audience = AUDIENCE_PUBLIC
        s.commit()
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, lead.email)}"}
    return lead, ev, h


def _dong_y(session_test: sessionmaker[Session], event_id: str, user_id: str, luc: datetime) -> str:
    with session_test() as s:
        r = s.query(Registration).filter(
            Registration.event_id == event_id, Registration.participant_id == user_id).one()
        r.contact_consent, r.contact_consented_at = True, luc
        s.commit()
        return r.id


def _doc_csv(noi_dung: bytes) -> list[list[str]]:
    return list(csv.reader(io.StringIO(noi_dung.decode("utf-8").lstrip("﻿"))))


def test_tai_khoan_truong_dang_ky_moi_co_tick_thi_luu_dong_y(
    client: TestClient, session_test: sessionmaker[Session],
) -> None:
    _, ev, h = _san_sang(session_test, client)
    sv = tao_user(session_test, "Sinh Viên Trường", "sv.truong@dau.edu.vn")
    r = client.post(f"/api/public/events/{ev.id}/guest-registrations", json={
        "fullName": "Sinh Viên Trường", "email": sv.email, "organization": "Khoa Kiến trúc", "contactConsent": True})
    assert r.status_code == 201
    assert r.json()["outcome"] == "REGISTERED"
    dong = next(d for d in client.get(f"/api/events/{ev.id}/registrations", headers=h).json() if d["participantId"] == sv.id)
    assert dong["contactConsent"] is True
    with session_test() as s:
        reg = s.query(Registration).filter(Registration.id == dong["id"]).one()
        assert reg.contact_consented_at is not None


def test_moi_file_ghi_dung_mot_loai_nhat_ky(client: TestClient, session_test: sessionmaker[Session]) -> None:
    _, ev, h = _san_sang(session_test, client)

    def dem(action: str) -> int:
        with session_test() as s:
            return s.query(AuditLog).filter(AuditLog.action == action, AuditLog.target_id == ev.id).count()

    assert client.get(f"/api/reports/events/{ev.id}/contacts", headers=h).status_code == 200
    assert (dem(ACTION_CONTACT_EXPORT), dem(ACTION_REPORT_EXPORT)) == (1, 0)
    assert client.get(f"/api/reports/events/{ev.id}/export?includeEmail=true", headers=h).status_code == 200
    assert (dem(ACTION_CONTACT_EXPORT), dem(ACTION_REPORT_EXPORT)) == (2, 0)
    assert client.get(f"/api/reports/events/{ev.id}/export?includeEmail=false", headers=h).status_code == 200
    assert (dem(ACTION_CONTACT_EXPORT), dem(ACTION_REPORT_EXPORT)) == (2, 1)


def test_danh_sach_lien_he_chi_nguoi_dong_y_dung_cot_dung_thu_tu(
    client: TestClient, session_test: sessionmaker[Session],
) -> None:
    _, ev, h = _san_sang(session_test, client)
    khach = tao_user(session_test, "Khách Đến Sau", "khach@truong-ngoai.test")
    with session_test() as s:
        s.get(User, khach.id).is_guest = True
        s.commit()
    sv = tao_user(session_test, "Sinh Viên Đến Trước", "sv1@dau.edu.vn")
    khong = tao_user(session_test, "Không Đồng Ý", "khong@dau.edu.vn")
    for u in (khach, sv, khong):
        tao_dang_ky(session_test, ev.id, u.id)
    _dong_y(session_test, ev.id, khach.id, datetime(2026, 11, 14, 3, 0, tzinfo=timezone.utc))
    _dong_y(session_test, ev.id, sv.id, datetime(2026, 11, 14, 2, 0, tzinfo=timezone.utc))

    r = client.get(f"/api/reports/events/{ev.id}/contacts", headers=h)
    assert r.status_code == 200
    assert r.content.startswith("﻿".encode("utf-8"))
    assert f"lien-he-{ev.code}.csv" in r.headers["content-disposition"]
    dong = _doc_csv(r.content)
    assert dong[0] == ["Họ tên", "Email", "Đơn vị", "Loại tài khoản", "Đồng ý lúc"]
    assert [d[0] for d in dong[1:]] == ["Sinh Viên Đến Trước", "Khách Đến Sau"]
    assert [d[1] for d in dong[1:]] == ["sv1@dau.edu.vn", "khach@truong-ngoai.test"]
    assert [d[3] for d in dong[1:]] == ["Tài khoản trường", "Khách"]
    assert "khong@dau.edu.vn" not in r.content.decode("utf-8")


def test_xuat_co_email_cot_email_sau_ho_ten_dung_nguoi(
    client: TestClient, session_test: sessionmaker[Session],
) -> None:
    _, ev, h = _san_sang(session_test, client)
    a = tao_user(session_test, "Người A", "a@dau.edu.vn")
    b = tao_user(session_test, "Người B", "b@dau.edu.vn")
    tao_dang_ky(session_test, ev.id, a.id)
    tao_dang_ky(session_test, ev.id, b.id)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    for u in (a, b):  # dòng của file xuất là bản ghi điểm danh (hành vi cũ)
        tao_attendance(session_test, phien.id, u.id, status=ATTENDANCE_STATUS_PRESENT)
    r = client.get(f"/api/reports/events/{ev.id}/export?includeEmail=true", headers=h)
    assert r.status_code == 200
    dong = _doc_csv(r.content)
    assert dong[0][:3] == ["Họ tên", "Email", "Đơn vị"]
    theo_ten = {d[0]: d[1] for d in dong[1:]}
    assert theo_ten == {"Người A": "a@dau.edu.vn", "Người B": "b@dau.edu.vn"}


def test_go_dong_y_dau_vao_sai_va_go_hai_lan(client: TestClient, session_test: sessionmaker[Session]) -> None:
    _, ev, h = _san_sang(session_test, client)
    sv = tao_user(session_test, "Sinh Viên Gỡ", "sv.go@dau.edu.vn")
    tao_dang_ky(session_test, ev.id, sv.id)
    reg_id = _dong_y(session_test, ev.id, sv.id, datetime(2026, 11, 14, 1, 0, tzinfo=timezone.utc))
    url = f"/api/events/{ev.id}/registrations/{reg_id}/contact-consent"
    assert client.request("DELETE", url, headers=h, json={}).status_code == 400
    assert client.request("DELETE", url, headers=h, json={"reason": "A" * 300}).status_code == 400
    assert client.request("DELETE", f"/api/events/{ev.id}/registrations/khong-co/contact-consent",
                          headers=h, json={"reason": "Theo yêu cầu"}).status_code == 404
    assert client.request("DELETE", url, headers=h, json={"reason": "Theo yêu cầu"}).status_code == 204
    assert client.request("DELETE", url, headers=h, json={"reason": "Theo yêu cầu"}).status_code == 409


def test_include_email_false_giu_nguyen_cho_admin_va_ops(
    client: TestClient, session_test: sessionmaker[Session],
) -> None:
    lead, ev, _ = _san_sang(session_test, client)
    ops = tao_user(session_test, "Vận Hành", "ops@dau.edu.vn", roles=ORG)
    tao_thanh_vien(session_test, ev.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)
    admin = tao_user(session_test, "Quản Trị", "admin@dau.edu.vn", roles=[ROLE_ADMIN])
    for u in (ops, admin):
        h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, u.email)}"}
        r = client.get(f"/api/reports/events/{ev.id}/export?includeEmail=false", headers=h)
        assert r.status_code == 200, u.email
        assert "Email" not in _doc_csv(r.content)[0]
        assert client.get(f"/api/reports/events/{ev.id}/export?includeEmail=true", headers=h).status_code == 403
        assert client.get(f"/api/reports/events/{ev.id}/contacts", headers=h).status_code == 403
