"""Kiểm thử Chức năng Đồng ý nhận email liên hệ, Xuất có email, Danh sách liên hệ (T4 - BR-56, docs/08)."""

from datetime import datetime, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.models.audit_log import (
    ACTION_CONTACT_CONSENT_WITHDRAW,
    ACTION_CONTACT_EXPORT,
    ACTION_REPORT_EXPORT,
    TARGET_TYPE_EVENT,
    AuditLog,
)
from app.models.event import AUDIENCE_PUBLIC, Event
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS
from app.models.registration import Registration
from app.models.session import ATTENDANCE_STATUS_PRESENT, SESSION_STATUS_OPEN
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT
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


def _tao_su_kien_public(session_test: sessionmaker[Session], organizer_id: str) -> Event:
    ev = tao_su_kien(session_test, organizer_id, is_published=True, starts_in_hours=2)
    with session_test() as s:
        e = s.query(Event).filter(Event.id == ev.id).first()
        assert e is not None
        e.audience = AUDIENCE_PUBLIC
        s.commit()
    ev.audience = AUDIENCE_PUBLIC
    return ev


# ===========================================================================
# 1. TÌNH HUỐNG 15: Biểu mẫu /dk nhận contactConsent, ALREADY_REGISTERED không đổi đồng ý
# ===========================================================================
def test_tinh_huong_15_contact_consent_va_already_registered(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Gửi /dk không tick -> false; có tick -> true; gửi lại lần hai có tick -> vẫn false."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.th15@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ev = _tao_su_kien_public(session_test, lead.id)
    tok_lead = dang_nhap_lay_token(client, lead.email)
    h_lead = {"Authorization": f"Bearer {tok_lead}"}

    # 1. Khách 1 gửi /dk không tick contactConsent -> false
    email_k1 = "khach1.th15@truong-ngoai.test"
    res1 = client.post(
        f"/api/public/events/{ev.id}/guest-registrations",
        json={
            "fullName": "Khách Một",
            "email": email_k1,
            "organization": "Đại học Ngoài",
            "contactConsent": False,
        },
    )
    assert res1.status_code == 201
    assert res1.json()["outcome"] == "REGISTERED"

    # Đọc lại qua GET /events/:id/registrations
    res_regs1 = client.get(f"/api/events/{ev.id}/registrations", headers=h_lead)
    assert res_regs1.status_code == 200
    row_k1 = next(r for r in res_regs1.json() if r["email"] == email_k1)
    assert row_k1["contactConsent"] is False

    # 2. Khách 2 gửi /dk CÓ tick contactConsent -> true
    email_k2 = "khach2.th15@truong-ngoai.test"
    res2 = client.post(
        f"/api/public/events/{ev.id}/guest-registrations",
        json={
            "fullName": "Khách Hai",
            "email": email_k2,
            "organization": "Đại học Ngoài",
            "contactConsent": True,
        },
    )
    assert res2.status_code == 201
    assert res2.json()["outcome"] == "REGISTERED"

    res_regs2 = client.get(f"/api/events/{ev.id}/registrations", headers=h_lead)
    row_k2 = next(r for r in res_regs2.json() if r["email"] == email_k2)
    assert row_k2["contactConsent"] is True

    # 3. Khách 1 gửi lại lần hai CÓ TICK contactConsent=True (lượt ALREADY_REGISTERED) -> vẫn false
    res3 = client.post(
        f"/api/public/events/{ev.id}/guest-registrations",
        json={
            "fullName": "Khách Một",
            "email": email_k1,
            "organization": "Đại học Ngoài",
            "contactConsent": True,
        },
    )
    assert res3.status_code == 201
    assert res3.json()["outcome"] == "ALREADY_REGISTERED"

    res_regs3 = client.get(f"/api/events/{ev.id}/registrations", headers=h_lead)
    row_k1_sau = next(r for r in res_regs3.json() if r["email"] == email_k1)
    assert row_k1_sau["contactConsent"] is False

    # 4. Nhánh tài khoản trường: đã đăng ký không tick, gửi lại lần hai có tick -> vẫn false
    u_truong = tao_user(session_test, "Sinh Viên Trường", "sv.truong.th15@dau.test", roles=[ROLE_PARTICIPANT])
    res_truong1 = client.post(
        f"/api/public/events/{ev.id}/guest-registrations",
        json={
            "fullName": "Sinh Viên Trường",
            "email": u_truong.email,
            "organization": "Khoa CNTT",
            "contactConsent": False,
        },
    )
    assert res_truong1.status_code == 201
    assert res_truong1.json()["outcome"] == "REGISTERED"

    res_truong2 = client.post(
        f"/api/public/events/{ev.id}/guest-registrations",
        json={
            "fullName": "Sinh Viên Trường",
            "email": u_truong.email,
            "organization": "Khoa CNTT",
            "contactConsent": True,
        },
    )
    assert res_truong2.status_code == 201
    assert res_truong2.json()["outcome"] == "ALREADY_REGISTERED"

    res_regs4 = client.get(f"/api/events/{ev.id}/registrations", headers=h_lead)
    row_truong = next(r for r in res_regs4.json() if r["email"] == u_truong.email)
    assert row_truong["contactConsent"] is False


# ===========================================================================
# 2. TÌNH HUỐNG 16: Vô hiệu hóa công thức CSV injection với họ tên và email
# ===========================================================================
def test_tinh_huong_16_sanitize_csv_cell_trong_contacts_va_export_co_email(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Khách đăng ký họ tên bắt đầu bằng = và email bắt đầu bằng =: trong file CSV bắt đầu bằng '."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.th16@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ev = _tao_su_kien_public(session_test, lead.id)
    tok_lead = dang_nhap_lay_token(client, lead.email)
    h_lead = {"Authorization": f"Bearer {tok_lead}"}

    # Đăng ký khách có họ tên và email bắt đầu bằng dấu =
    ten_doc = "=Lệnh Nguy Hiểm"
    email_doc = "=cmd@truong-ngoai.test"
    res_reg = client.post(
        f"/api/public/events/{ev.id}/guest-registrations",
        json={
            "fullName": ten_doc,
            "email": email_doc,
            "organization": "Khoa Bảo Mật",
            "contactConsent": True,
        },
    )
    assert res_reg.status_code == 201
    res_data = res_reg.json()
    part_id = res_data["user"]["id"]

    # Mở phiên và điểm danh có mặt để dòng xuất hiện trong báo cáo
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tao_attendance(session_test, phien.id, part_id, status=ATTENDANCE_STATUS_PRESENT)

    # 1. Kiểm tra file Danh sách liên hệ (GET /reports/events/:id/contacts)
    res_contacts = client.get(f"/api/reports/events/{ev.id}/contacts", headers=h_lead)
    assert res_contacts.status_code == 200
    csv_contacts = res_contacts.content.decode("utf-8")
    assert f"'{ten_doc}" in csv_contacts
    assert f"'{email_doc}" in csv_contacts

    # 2. Kiểm tra file Xuất có email (GET /reports/events/:id/export?includeEmail=true)
    res_export = client.get(f"/api/reports/events/{ev.id}/export?includeEmail=true", headers=h_lead)
    assert res_export.status_code == 200
    csv_export = res_export.content.decode("utf-8")
    assert f"'{ten_doc}" in csv_export
    assert f"'{email_doc}" in csv_export


# ===========================================================================
# 3. TÌNH HUỐNG 19: Nhánh liên hệ đi đúng đường màn hình
# ===========================================================================
def test_tinh_huong_19_nhanh_lien_he_di_dung_duong_man_hinh(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """GUESTS: /organizer/events -> id -> /events/:id/registrations -> id có contactConsent -> DELETE -> false -> mất khỏi contacts."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.th19@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    guests = tao_user(session_test, "Mời Khách", "guests.th19@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ev = _tao_su_kien_public(session_test, lead.id)
    tao_thanh_vien(session_test, ev.id, guests.id, EVENT_TEAM_GUESTS, lead.id)

    tok_g = dang_nhap_lay_token(client, guests.email)
    h_g = {"Authorization": f"Bearer {tok_g}"}

    # Đăng ký 1 khách có đồng ý
    email_khach = "khach.th19@truong-ngoai.test"
    res_reg = client.post(
        f"/api/public/events/{ev.id}/guest-registrations",
        json={
            "fullName": "Khách Mười Chín",
            "email": email_khach,
            "organization": "Đại học ABC",
            "contactConsent": True,
        },
    )
    assert res_reg.status_code == 201

    # 1. GET /organizer/events -> lấy event_id từ phản hồi
    res_evs = client.get("/api/organizer/events", headers=h_g)
    assert res_evs.status_code == 200
    ev_item = next(e for e in res_evs.json() if e["id"] == ev.id)
    event_id = ev_item["id"]

    # 2. GET /events/:id/registrations -> lấy id của dòng có contactConsent = true
    res_regs = client.get(f"/api/events/{event_id}/registrations", headers=h_g)
    assert res_regs.status_code == 200
    target_row = next(r for r in res_regs.json() if r["email"] == email_khach)
    assert target_row["contactConsent"] is True
    reg_id = target_row["id"]

    # Trước khi gỡ: người này có trong Danh sách liên hệ
    res_cnt_before = client.get(f"/api/reports/events/{event_id}/contacts", headers=h_g)
    assert res_cnt_before.status_code == 200
    assert email_khach in res_cnt_before.content.decode("utf-8")

    # 3. DELETE /events/:id/registrations/:registrationId/contact-consent -> gỡ đồng ý
    res_del = client.request(
        "DELETE",
        f"/api/events/{event_id}/registrations/{reg_id}/contact-consent",
        headers=h_g,
        json={"reason": "Người tham gia yêu cầu rút đồng ý nhận email"},
    )
    assert res_del.status_code == 204

    # 4. Đọc lại danh sách đăng ký -> contactConsent là false
    res_regs_after = client.get(f"/api/events/{event_id}/registrations", headers=h_g)
    row_after = next(r for r in res_regs_after.json() if r["id"] == reg_id)
    assert row_after["contactConsent"] is False

    # 5. Danh sách liên hệ không còn người này
    res_cnt_after = client.get(f"/api/reports/events/{event_id}/contacts", headers=h_g)
    assert res_cnt_after.status_code == 200
    assert email_khach not in res_cnt_after.content.decode("utf-8")


# ===========================================================================
# 4. KIỂM THỬ BỔ SUNG: Nhật ký, Lỗi gỡ đồng ý, Cột email và Giờ Việt Nam
# ===========================================================================
def test_nhat_ky_contact_export_va_withdraw(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Xuất có email và Danh sách liên hệ ghi CONTACT_EXPORT; xuất thường ghi REPORT_EXPORT; gỡ ghi CONTACT_CONSENT_WITHDRAW."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.nk@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ev = _tao_su_kien_public(session_test, lead.id)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tok_lead = dang_nhap_lay_token(client, lead.email)
    h_lead = {"Authorization": f"Bearer {tok_lead}"}

    # Đăng ký 1 người có đồng ý
    sv = tao_user(session_test, "Sinh Viên Nhật Ký", "sv.nk@dau.test", roles=[ROLE_PARTICIPANT])
    tao_dang_ky(session_test, ev.id, sv.id)
    tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)
    with session_test() as s:
        r = s.query(Registration).filter(Registration.event_id == ev.id, Registration.participant_id == sv.id).first()
        assert r is not None
        r.contact_consent = True
        r.contact_consented_at = datetime.now(timezone.utc)
        s.commit()
        reg_id = r.id

    # 1. Xuất thường (không tham số) -> ghi REPORT_EXPORT
    res_exp_thuong = client.get(f"/api/reports/events/{ev.id}/export", headers=h_lead)
    assert res_exp_thuong.status_code == 200
    with session_test() as s:
        log_thuong = s.query(AuditLog).filter(
            AuditLog.action == ACTION_REPORT_EXPORT,
            AuditLog.target_id == ev.id,
        ).first()
        assert log_thuong is not None
        assert log_thuong.target_type == TARGET_TYPE_EVENT
        assert log_thuong.target_label == f"{ev.code} · {ev.name}"

    # 2. Xuất có email -> ghi CONTACT_EXPORT
    res_exp_email = client.get(f"/api/reports/events/{ev.id}/export?includeEmail=true", headers=h_lead)
    assert res_exp_email.status_code == 200
    with session_test() as s:
        log_exp_email = s.query(AuditLog).filter(
            AuditLog.action == ACTION_CONTACT_EXPORT,
            AuditLog.target_id == ev.id,
        ).first()
        assert log_exp_email is not None
        assert log_exp_email.target_type == TARGET_TYPE_EVENT
        assert log_exp_email.target_label == f"{ev.code} · {ev.name}"

    # 3. Xuất Danh sách liên hệ -> ghi CONTACT_EXPORT
    res_contacts = client.get(f"/api/reports/events/{ev.id}/contacts", headers=h_lead)
    assert res_contacts.status_code == 200

    # 4. Gỡ đồng ý liên hệ -> ghi CONTACT_CONSENT_WITHDRAW
    res_withdraw = client.request(
        "DELETE",
        f"/api/events/{ev.id}/registrations/{reg_id}/contact-consent",
        headers=h_lead,
        json={"reason": "Người tham gia đổi ý"},
    )
    assert res_withdraw.status_code == 204
    with session_test() as s:
        log_withdraw = s.query(AuditLog).filter(
            AuditLog.action == ACTION_CONTACT_CONSENT_WITHDRAW,
            AuditLog.target_id == ev.id,
        ).first()
        assert log_withdraw is not None
        assert log_withdraw.target_type == TARGET_TYPE_EVENT
        assert log_withdraw.target_label == f"{ev.code} · {ev.name}"
        assert sv.full_name in log_withdraw.reason
        assert "Người tham gia đổi ý" in log_withdraw.reason


def test_cac_ca_loi_go_dong_y(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Gỡ chưa đồng ý -> 409; registrationId khác sự kiện -> 404; thiếu lý do -> 400; OPERATIONS -> 403."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.err@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ops = tao_user(session_test, "Vận Hành", "ops.err@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ev1 = _tao_su_kien_public(session_test, lead.id)
    ev2 = _tao_su_kien_public(session_test, lead.id)
    tao_thanh_vien(session_test, ev1.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)

    sv = tao_user(session_test, "Sinh Viên Lỗi", "sv.err@dau.test", roles=[ROLE_PARTICIPANT])
    tao_dang_ky(session_test, ev1.id, sv.id)
    with session_test() as s:
        r1 = s.query(Registration).filter(Registration.event_id == ev1.id, Registration.participant_id == sv.id).first()
        assert r1 is not None
        reg1_id = r1.id

    tok_lead = dang_nhap_lay_token(client, lead.email)
    h_lead = {"Authorization": f"Bearer {tok_lead}"}
    tok_ops = dang_nhap_lay_token(client, ops.email)
    h_ops = {"Authorization": f"Bearer {tok_ops}"}

    # 1. Đăng ký chưa đồng ý (contact_consent=False) -> 409
    res_409 = client.request(
        "DELETE",
        f"/api/events/{ev1.id}/registrations/{reg1_id}/contact-consent",
        headers=h_lead,
        json={"reason": "Lý do hợp lệ dài hơn 5 ký tự"},
    )
    assert res_409.status_code == 409
    assert "chưa đồng ý" in res_409.json().get("message", "")

    # Bật đồng ý cho reg1
    with session_test() as s:
        r = s.query(Registration).filter(Registration.id == reg1_id).first()
        assert r is not None
        r.contact_consent = True
        r.contact_consented_at = datetime.now(timezone.utc)
        s.commit()

    # 2. registrationId thuộc sự kiện khác -> 404
    res_404 = client.request(
        "DELETE",
        f"/api/events/{ev2.id}/registrations/{reg1_id}/contact-consent",
        headers=h_lead,
        json={"reason": "Lý do hợp lệ dài hơn 5 ký tự"},
    )
    assert res_404.status_code == 404

    # 3. Thiếu lý do hoặc lý do < 5 ký tự -> 400
    res_short = client.request(
        "DELETE",
        f"/api/events/{ev1.id}/registrations/{reg1_id}/contact-consent",
        headers=h_lead,
        json={"reason": "1234"},
    )
    assert res_short.status_code == 400

    # 4. OPERATIONS gọi gỡ đồng ý -> 403
    res_ops = client.request(
        "DELETE",
        f"/api/events/{ev1.id}/registrations/{reg1_id}/contact-consent",
        headers=h_ops,
        json={"reason": "Lý do hợp lệ dài hơn 5 ký tự"},
    )
    assert res_ops.status_code == 403


def test_xuat_thuong_khong_co_cot_email_va_khong_chua_email(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """File xuất thường (không tham số) KHÔNG có cột Email và không chứa email nào của người tham gia."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.nomail@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ev = _tao_su_kien_public(session_test, lead.id)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)

    email_sv = "sv.bi.an@dau.test"
    sv = tao_user(session_test, "Sinh Viên Bí Ẩn", email_sv, roles=[ROLE_PARTICIPANT])
    tao_dang_ky(session_test, ev.id, sv.id)
    tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)

    tok_lead = dang_nhap_lay_token(client, lead.email)
    h_lead = {"Authorization": f"Bearer {tok_lead}"}

    res = client.get(f"/api/reports/events/{ev.id}/export", headers=h_lead)
    assert res.status_code == 200
    content = res.content.decode("utf-8")

    # Kiểm tra dòng tiêu đề
    dong_dau = content.splitlines()[0]
    assert "Email" not in dong_dau
    assert email_sv not in content


def test_dong_y_luc_dung_gio_viet_nam(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Cột 'Đồng ý lúc' đúng giờ Việt Nam: đặt contact_consented_at = 01:30 UTC -> file ghi 08:30."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.time@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ev = _tao_su_kien_public(session_test, lead.id)

    sv = tao_user(session_test, "Sinh Viên Giờ", "sv.time@dau.test", roles=[ROLE_PARTICIPANT])
    tao_dang_ky(session_test, ev.id, sv.id)

    # Đặt mốc thời gian cố định 01:30 UTC ngày 20/11/2026 -> giờ VN là 08:30 ngày 20/11/2026
    dt_utc = datetime(2026, 11, 20, 1, 30, 0, tzinfo=timezone.utc)
    with session_test() as s:
        r = s.query(Registration).filter(Registration.event_id == ev.id, Registration.participant_id == sv.id).first()
        assert r is not None
        r.contact_consent = True
        r.contact_consented_at = dt_utc
        s.commit()

    tok_lead = dang_nhap_lay_token(client, lead.email)
    h_lead = {"Authorization": f"Bearer {tok_lead}"}

    res = client.get(f"/api/reports/events/{ev.id}/contacts", headers=h_lead)
    assert res.status_code == 200
    content = res.content.decode("utf-8")
    assert "20/11/2026 08:30" in content
