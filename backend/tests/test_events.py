"""Bộ test tự động toàn diện cho Chức năng 5: Quản lý Sự kiện (Events)."""

from datetime import datetime, timedelta, timezone
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import hash_password
from app.core.time import utcnow
from app.models.audit_log import AuditLog
from app.models.event import (
    AUDIENCE_INTERNAL,
    AUDIENCE_PUBLIC,
    EVENT_STATUS_DRAFT,
    EVENT_STATUS_ENDED,
    EVENT_STATUS_ONGOING,
    EVENT_STATUS_PUBLISHED,
    Event,
    VENUE_TYPE_INDOOR,
    VENUE_TYPE_OUTDOOR,
)
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User
from app.services.event_service import get_event_status

HAI_MUOI_MOT_TRUONG = {
    "id", "code", "name", "description", "startsAt", "endsAt",
    "venueName", "venueType", "capacity", "registrationDeadline",
    "audience", "status", "publishedAt", "organizerId", "organizerName",
    "registeredCount", "checkinSession", "createdAt",
    "myAccess", "hasGifts", "giftQuantity", "minPresencePercent", "registrationForm",
}


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    """Dọn dẹp DB trước và sau mỗi test."""
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(text("TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, face_verifications, face_consents, face_profiles, attendance_records, checkin_sessions, registrations, events CASCADE"))
            s.execute(text("DELETE FROM users"))
            s.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


def tao_user(
    session_test: sessionmaker[Session],
    full_name: str = "Người Dùng Test",
    email: str = "user@dau.edu.vn",
    password: str = "password123",
    roles: list[str] | None = None,
    is_active: bool = True,
) -> User:
    """Tạo người dùng mẫu trong database test."""
    with session_test() as s:
        user = User(
            full_name=full_name,
            email=email.strip().lower(),
            hashed_password=hash_password(password),
            roles=roles or [ROLE_PARTICIPANT],
            organization="Khoa CNTT",
            student_code=None,
            phone=None,
            email_verified=True,
            is_active=is_active,
            must_change_password=False,
            token_version=1,
        )
        s.add(user)
        s.commit()
        s.refresh(user)
        return user


def dang_nhap_lay_token(client: TestClient, email: str, password: str = "password123") -> str:
    """Đăng nhập và lấy accessToken."""
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["accessToken"]


def mau_event_payload(
    name: str = "Hội thảo Kiến trúc Mẫu",
    starts_in_hours: float = 24.0,
    duration_hours: float = 3.0,
    reg_offset_hours: float | None = None,
    venue_name: str = "Hội trường A",
    venue_type: str = VENUE_TYPE_INDOOR,
    capacity: int | None = 100,
    audience: str = AUDIENCE_PUBLIC,
) -> dict:
    """Tạo dữ liệu form hợp lệ có múi giờ."""
    now = utcnow()
    starts_at = now + timedelta(hours=starts_in_hours)
    ends_at = starts_at + timedelta(hours=duration_hours)
    if reg_offset_hours is None:
        reg_deadline = starts_at - timedelta(hours=1)
    else:
        reg_deadline = now + timedelta(hours=reg_offset_hours)
    return {
        "name": name,
        "description": "Mô tả sự kiện chi tiết mẫu",
        "startsAt": starts_at.isoformat(),
        "endsAt": ends_at.isoformat(),
        "venueName": venue_name,
        "venueType": venue_type,
        "capacity": capacity,
        "registrationDeadline": reg_deadline.isoformat(),
        "audience": audience,
    }


# ===========================================================================
# 1. TEST ĐI ĐÚNG ĐƯỜNG MÀN HÌNH (CLAUDE.md mục 12)
# ===========================================================================
def test_luong_man_hinh_public_va_organizer(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, full_name="Quản Lý 1", email="ql1@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    token_org = dang_nhap_lay_token(client, org.email)
    h_org = {"Authorization": f"Bearer {token_org}"}

    # 1. Organizer tạo sự kiện bản nháp
    res_create = client.post("/api/events", headers=h_org, json=mau_event_payload("Hội thảo Màn hình"))
    assert res_create.status_code == 201
    created_id = res_create.json()["id"]

    # 2. Organizer lấy danh sách của mình -> lấy ID từ phản hồi -> lấy chi tiết
    res_org_list = client.get("/api/organizer/events", headers=h_org)
    assert res_org_list.status_code == 200
    items_org = res_org_list.json()
    assert len(items_org) >= 1
    id_from_org = items_org[0]["id"]
    assert id_from_org == created_id

    res_detail = client.get(f"/api/events/{id_from_org}", headers=h_org)
    assert res_detail.status_code == 200
    assert res_detail.json()["id"] == id_from_org

    # 3. Organizer công bố sự kiện
    res_pub = client.post(f"/api/events/{id_from_org}/publish", headers=h_org)
    assert res_pub.status_code == 200

    # 4. Khách gọi GET /public/events -> lấy ID từ phản hồi -> gọi GET /public/events/{id}
    res_public = client.get("/api/public/events")
    assert res_public.status_code == 200
    public_items = res_public.json()
    assert len(public_items) >= 1
    public_id = public_items[0]["id"]
    assert public_id == created_id

    res_public_detail = client.get(f"/api/public/events/{public_id}")
    assert res_public_detail.status_code == 200
    assert res_public_detail.json()["name"] == "Hội thảo Màn hình"


# ===========================================================================
# 2. ĐỦ BỘ 18 TRƯỜNG VÀ CÁC KIỂU DỮ LIỆU
# ===========================================================================
def test_bo_18_truong_va_cac_kieu_du_lieu(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, full_name="Trần Quản Lý", email="ql@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    token = dang_nhap_lay_token(client, org.email)

    res = client.post("/api/events", headers={"Authorization": f"Bearer {token}"}, json=mau_event_payload("Test 18 trường"))
    assert res.status_code == 201
    data = res.json()
    assert set(data.keys()) == HAI_MUOI_MOT_TRUONG
    assert data["organizerName"] == "Trần Quản Lý"
    assert data["registeredCount"] == 0
    assert data["checkinSession"] is None
    assert data["status"] == "DRAFT"
    assert data["publishedAt"] is None
    assert data["myAccess"] == "LEAD"
    assert data["hasGifts"] is False
    assert data["giftQuantity"] is None


# ===========================================================================
# 3. BẢN NHÁP KHÔNG HIỆN Ở DANH SÁCH CÔNG KHAI
# ===========================================================================
def test_ban_nhap_khong_hien_cong_khai(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, email="ql@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    token = dang_nhap_lay_token(client, org.email)

    res_create = client.post("/api/events", headers={"Authorization": f"Bearer {token}"}, json=mau_event_payload("Bản Nháp Tuyệt Mật"))
    nhap_id = res_create.json()["id"]

    # Không có trong GET /public/events
    res_pub = client.get("/api/public/events")
    assert res_pub.status_code == 200
    assert all(e["id"] != nhap_id for e in res_pub.json())

    # GET /public/events/{id} -> 404
    res_pub_detail = client.get(f"/api/public/events/{nhap_id}")
    assert res_pub_detail.status_code == 404
    assert res_pub_detail.json()["message"] == "Không tìm thấy sự kiện."


# ===========================================================================
# 4. LỌC UPCOMING, VENUE TYPE VÀ THỨ TỰ SẮP XẾP
# ===========================================================================
def test_loc_upcoming_venue_type_va_thu_tu_sap_xep(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, email="ql@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    token = dang_nhap_lay_token(client, org.email)
    h = {"Authorization": f"Bearer {token}"}

    now = utcnow()

    # 1. Sự kiện A: chưa kết thúc, INDOOR, bắt đầu sau 2h
    payload_a = mau_event_payload("Sự kiện A", starts_in_hours=2, duration_hours=3, venue_type=VENUE_TYPE_INDOOR)
    id_a = client.post("/api/events", headers=h, json=payload_a).json()["id"]
    client.post(f"/api/events/{id_a}/publish", headers=h)

    # 2. Sự kiện B: chưa kết thúc, OUTDOOR, bắt đầu sau 1h (gần hơn A)
    payload_b = mau_event_payload("Sự kiện B", starts_in_hours=1, duration_hours=3, venue_type=VENUE_TYPE_OUTDOOR)
    id_b = client.post("/api/events", headers=h, json=payload_b).json()["id"]
    client.post(f"/api/events/{id_b}/publish", headers=h)

    # 3. Sự kiện C: đã kết thúc hôm qua (ENDED), INDOOR
    with session_test() as s:
        ev_c = Event(
            code="SK-2026-999",
            name="Sự kiện C Đã Hết",
            description="",
            starts_at=now - timedelta(days=2),
            ends_at=now - timedelta(days=1),
            registration_deadline=now - timedelta(days=3),
            venue_name="Sân C",
            venue_type=VENUE_TYPE_INDOOR,
            capacity=100,
            audience=AUDIENCE_PUBLIC,
            published_at=now - timedelta(days=5),
            organizer_id=org.id,
        )
        s.add(ev_c)
        s.commit()
        id_c = ev_c.id

    # Thứ tự: Sự kiện chưa kết thúc lên trước (B bắt đầu 1h trước A bắt đầu 2h), C xuống cuối (ENDED)
    res = client.get("/api/public/events")
    items = res.json()
    ids = [e["id"] for e in items]
    assert ids == [id_b, id_a, id_c]

    # Lọc upcoming=true -> chỉ giữ PUBLISHED (A và B)
    res_up = client.get("/api/public/events?upcoming=true")
    ids_up = [e["id"] for e in res_up.json()]
    assert ids_up == [id_b, id_a]

    # Lọc venueType=INDOOR -> A và C
    res_in = client.get("/api/public/events?venueType=INDOOR")
    ids_in = [e["id"] for e in res_in.json()]
    assert ids_in == [id_a, id_c]


# ===========================================================================
# 5. TÍNH TRẠNG THÁI SỰ KIỆN THEO GIỜ THỰC
# ===========================================================================
def test_tinh_trang_thai_draft_published_ongoing_ended() -> None:
    now = utcnow()
    # 1. DRAFT
    e_draft = Event(published_at=None, starts_at=now + timedelta(hours=1), ends_at=now + timedelta(hours=2))
    assert get_event_status(e_draft, now) == EVENT_STATUS_DRAFT

    # 2. PUBLISHED (now < starts_at)
    e_pub = Event(published_at=now - timedelta(hours=1), starts_at=now + timedelta(hours=1), ends_at=now + timedelta(hours=3))
    assert get_event_status(e_pub, now) == EVENT_STATUS_PUBLISHED

    # 3. ONGOING (starts_at <= now < ends_at)
    e_ong = Event(published_at=now - timedelta(hours=2), starts_at=now - timedelta(hours=1), ends_at=now + timedelta(hours=1))
    assert get_event_status(e_ong, now) == EVENT_STATUS_ONGOING

    # 4. ENDED (now >= ends_at)
    e_end = Event(published_at=now - timedelta(hours=3), starts_at=now - timedelta(hours=2), ends_at=now - timedelta(hours=1))
    assert get_event_status(e_end, now) == EVENT_STATUS_ENDED


# ===========================================================================
# 6. POST /events: PHÂN QUYỀN, VALIDATION VÀ CODE TĂNG DẦN
# ===========================================================================
def test_post_events_phan_quyen_va_validation(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    part = tao_user(session_test, email="part@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    org = tao_user(session_test, email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])

    token_admin = dang_nhap_lay_token(client, admin.email)
    token_part = dang_nhap_lay_token(client, part.email)
    token_org = dang_nhap_lay_token(client, org.email)

    payload = mau_event_payload("Test Tạo")

    # A. Admin không có vai trò ORGANIZER -> 403
    res_admin = client.post("/api/events", headers={"Authorization": f"Bearer {token_admin}"}, json=payload)
    assert res_admin.status_code == 403

    # B. Participant -> 403
    res_part = client.post("/api/events", headers={"Authorization": f"Bearer {token_part}"}, json=payload)
    assert res_part.status_code == 403

    # C. Organizer -> 201
    res_org = client.post("/api/events", headers={"Authorization": f"Bearer {token_org}"}, json=payload)
    assert res_org.status_code == 201
    code1 = res_org.json()["code"]

    # D. Sinh code tăng dần
    res_org2 = client.post("/api/events", headers={"Authorization": f"Bearer {token_org}"}, json=payload)
    code2 = res_org2.json()["code"]
    assert code1 < code2

    # E. Lỗi endsAt <= startsAt
    bad_time1 = mau_event_payload()
    bad_time1["endsAt"] = bad_time1["startsAt"]
    res_err1 = client.post("/api/events", headers={"Authorization": f"Bearer {token_org}"}, json=bad_time1)
    assert res_err1.status_code == 400
    assert res_err1.json()["details"]["endsAt"] == "Giờ kết thúc phải sau giờ bắt đầu"

    # F. Lỗi registrationDeadline > endsAt
    now = utcnow()
    bad_time2 = mau_event_payload()
    bad_time2["registrationDeadline"] = (now + timedelta(hours=50)).isoformat()
    res_err2 = client.post("/api/events", headers={"Authorization": f"Bearer {token_org}"}, json=bad_time2)
    assert res_err2.status_code == 400
    assert res_err2.json()["details"]["registrationDeadline"] == "Hạn đăng ký không được sau giờ kết thúc"

    # G. Thiếu múi giờ -> 400
    bad_tz = mau_event_payload()
    bad_tz["startsAt"] = "2026-10-20T10:00:00"  # Không có Z hay +07:00
    res_err3 = client.post("/api/events", headers={"Authorization": f"Bearer {token_org}"}, json=bad_tz)
    assert res_err3.status_code == 400
    assert "startsAt" in res_err3.json()["details"]


# ===========================================================================
# 7. PHẠM VI XEM VÀ SỬA SỰ KIỆN (MỤC 5)
# ===========================================================================
def test_pham_vi_xem_va_sua_su_kien(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    org1 = tao_user(session_test, email="org1@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    org2 = tao_user(session_test, email="org2@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])

    token_admin = dang_nhap_lay_token(client, admin.email)
    token_org1 = dang_nhap_lay_token(client, org1.email)
    token_org2 = dang_nhap_lay_token(client, org2.email)

    h_org1 = {"Authorization": f"Bearer {token_org1}"}
    h_org2 = {"Authorization": f"Bearer {token_org2}"}
    h_admin = {"Authorization": f"Bearer {token_admin}"}

    # Org1 tạo bản nháp E1
    id_e1 = client.post("/api/events", headers=h_org1, json=mau_event_payload("E1 Nháp")).json()["id"]

    # Org1 tạo E2 và công bố
    id_e2 = client.post("/api/events", headers=h_org1, json=mau_event_payload("E2 Công Bố")).json()["id"]
    client.post(f"/api/events/{id_e2}/publish", headers=h_org1)

    # 1. Org2 xem bản nháp E1 -> 404 (coi như không tồn tại)
    res_o2_e1 = client.get(f"/api/events/{id_e1}", headers=h_org2)
    assert res_o2_e1.status_code == 404

    # 2. Org2 xem sự kiện đã công bố E2 -> 403 ("Bạn không quản lý sự kiện này.")
    res_o2_e2 = client.get(f"/api/events/{id_e2}", headers=h_org2)
    assert res_o2_e2.status_code == 403
    assert res_o2_e2.json()["message"] == "Bạn không quản lý sự kiện này."

    # 3. Admin xem được cả E1 và E2
    assert client.get(f"/api/events/{id_e1}", headers=h_admin).status_code == 200
    assert client.get(f"/api/events/{id_e2}", headers=h_admin).status_code == 200

    # 4. Sửa (PATCH): Org2 sửa E2 -> 403
    patch_body = {"values": mau_event_payload("Sửa Tên"), "reason": "Lý do cập nhật"}
    assert client.patch(f"/api/events/{id_e2}", headers=h_org2, json=patch_body).status_code == 403

    # 5. Sửa (PATCH): Admin sửa E2 -> 403 (chỉ chủ sự kiện mới sửa được)
    assert client.patch(f"/api/events/{id_e2}", headers=h_admin, json=patch_body).status_code == 403


# ===========================================================================
# 8. QUY TẮC PATCH (BR-33): LÝ DO, ĐÃ CÔNG BỐ, ENDED
# ===========================================================================
def test_patch_events_quy_tac_ly_do_va_ended(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    token = dang_nhap_lay_token(client, org.email)
    h = {"Authorization": f"Bearer {token}"}

    # 1. Bản nháp: đổi thời gian không cần lý do -> 200
    id_ev = client.post("/api/events", headers=h, json=mau_event_payload("Sự kiện Test Patch")).json()["id"]
    new_form = mau_event_payload("Sự kiện Đổi Giờ", starts_in_hours=30)
    res_patch_draft = client.patch(f"/api/events/{id_ev}", headers=h, json={"values": new_form, "reason": ""})
    assert res_patch_draft.status_code == 200

    # 2. Công bố sự kiện
    client.post(f"/api/events/{id_ev}/publish", headers=h)

    # 3. Đã công bố: đổi giờ không có lý do -> 400
    form_change_time = mau_event_payload("Đổi Giờ Đã Công Bố", starts_in_hours=40)
    res_no_reason = client.patch(f"/api/events/{id_ev}", headers=h, json={"values": form_change_time, "reason": ""})
    assert res_no_reason.status_code == 400
    assert res_no_reason.json()["details"]["reason"] == "Nhập lý do, tối thiểu 5 ký tự"

    # 4. Đã công bố: đổi địa điểm không có lý do -> 400
    form_change_venue = mau_event_payload("Đổi Địa Điểm", starts_in_hours=30, venue_name="Hội trường Mới Khác")
    res_no_reason_v = client.patch(f"/api/events/{id_ev}", headers=h, json={"values": form_change_venue, "reason": "123"})
    assert res_no_reason_v.status_code == 400

    # 5. Đã công bố: có lý do hợp lệ -> 200 và có nhật ký EVENT_UPDATE
    res_ok = client.patch(
        f"/api/events/{id_ev}",
        headers=h,
        json={"values": form_change_venue, "reason": "Thay đổi do hội trường cũ bảo trì"},
    )
    assert res_ok.status_code == 200
    with session_test() as s:
        log = s.query(AuditLog).filter(AuditLog.action == "EVENT_UPDATE", AuditLog.target_id == id_ev).order_by(AuditLog.created_at.desc()).first()
        assert log is not None
        assert log.reason == "Thay đổi do hội trường cũ bảo trì"

    # 6. Đã công bố: chỉ đổi tên / mô tả (không đổi giờ, không đổi địa điểm) -> không bắt buộc lý do, reason trong log là None
    saved_event = res_ok.json()
    form_only_name = {
        "name": "Tên Mới Hoàn Toàn",
        "description": "Mô tả mới",
        "startsAt": saved_event["startsAt"],
        "endsAt": saved_event["endsAt"],
        "registrationDeadline": saved_event["registrationDeadline"],
        "venueName": saved_event["venueName"],
        "venueType": saved_event["venueType"],
        "capacity": saved_event["capacity"],
        "audience": saved_event["audience"],
    }
    res_name = client.patch(f"/api/events/{id_ev}", headers=h, json={"values": form_only_name})
    assert res_name.status_code == 200
    with session_test() as s:
        log_name = s.query(AuditLog).filter(AuditLog.action == "EVENT_UPDATE", AuditLog.target_id == id_ev).order_by(AuditLog.created_at.desc()).first()
        assert log_name is not None
        assert log_name.reason is None

    # 7. Sự kiện ENDED -> 409
    now = utcnow()
    with session_test() as s:
        ev = s.get(Event, id_ev)
        assert ev is not None
        ev.published_at = now - timedelta(days=5)
        ev.starts_at = now - timedelta(days=2)
        ev.ends_at = now - timedelta(days=1)
        s.commit()

    res_ended = client.patch(f"/api/events/{id_ev}", headers=h, json={"values": form_only_name})
    assert res_ended.status_code == 409
    assert res_ended.json()["message"] == "Sự kiện đã kết thúc, không sửa được nữa."


# ===========================================================================
# 9. PUBLISH EVENT: CÔNG BỐ 2 LẦN VÀ GIỜ BẮT ĐẦU ĐÃ QUA
# ===========================================================================
def test_publish_event_quy_tac(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    token = dang_nhap_lay_token(client, org.email)
    h = {"Authorization": f"Bearer {token}"}

    id_ev = client.post("/api/events", headers=h, json=mau_event_payload("Test Publish")).json()["id"]

    # 1. Công bố lần đầu -> 200
    res1 = client.post(f"/api/events/{id_ev}/publish", headers=h)
    assert res1.status_code == 200
    assert res1.json()["publishedAt"] is not None

    # 2. Công bố lần 2 -> 409
    res2 = client.post(f"/api/events/{id_ev}/publish", headers=h)
    assert res2.status_code == 409
    assert res2.json()["message"] == "Sự kiện đã được công bố."

    # 3. Sự kiện có starts_at trong quá khứ -> 422
    now = utcnow()
    with session_test() as s:
        ev_past = Event(
            code="SK-2026-888",
            name="Sự kiện Quá Giờ",
            description="",
            starts_at=now - timedelta(hours=1),
            ends_at=now + timedelta(hours=2),
            registration_deadline=now - timedelta(hours=2),
            venue_name="Hội trường B",
            venue_type=VENUE_TYPE_INDOOR,
            audience=AUDIENCE_PUBLIC,
            published_at=None,
            organizer_id=org.id,
        )
        s.add(ev_past)
        s.commit()
        id_past = ev_past.id

    res_past = client.post(f"/api/events/{id_past}/publish", headers=h)
    assert res_past.status_code == 422
    assert "Giờ bắt đầu đã qua." in res_past.json()["message"]


# ===========================================================================
# 10. ĐỔI NGƯỜI QUẢN LÝ SỰ KIỆN (BR-05, BR-09)
# ===========================================================================
def test_doi_nguoi_quan_ly_su_kien(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    org1 = tao_user(session_test, email="org1@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    org2 = tao_user(session_test, email="org2@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    part = tao_user(session_test, email="part@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    locked_org = tao_user(session_test, email="locked@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER], is_active=False)

    token_admin = dang_nhap_lay_token(client, admin.email)
    h_admin = {"Authorization": f"Bearer {token_admin}"}

    token_org1 = dang_nhap_lay_token(client, org1.email)
    id_ev = client.post("/api/events", headers={"Authorization": f"Bearer {token_org1}"}, json=mau_event_payload()).json()["id"]

    # 1. Thiếu lý do -> 400
    res_no_r = client.put(f"/api/events/{id_ev}/organizer", headers=h_admin, json={"organizerId": org2.id, "reason": "   "})
    assert res_no_r.status_code == 400
    assert res_no_r.json()["details"]["reason"] == "Nhập lý do, tối thiểu 5 ký tự"

    # 2. Người mới không phải ORGANIZER -> 400
    res_bad_role = client.put(f"/api/events/{id_ev}/organizer", headers=h_admin, json={"organizerId": part.id, "reason": "Đổi sang người tham gia"})
    assert res_bad_role.status_code == 400
    assert res_bad_role.json()["details"]["organizerId"] == "Chọn một người quản lý sự kiện"

    # 3. Người mới bị khóa -> 400
    res_locked = client.put(f"/api/events/{id_ev}/organizer", headers=h_admin, json={"organizerId": locked_org.id, "reason": "Đổi sang người bị khóa"})
    assert res_locked.status_code == 400

    # 4. Đổi hợp lệ -> 200, có nhật ký
    res_ok = client.put(f"/api/events/{id_ev}/organizer", headers=h_admin, json={"organizerId": org2.id, "reason": "Bàn giao nhiệm vụ quản lý"})
    assert res_ok.status_code == 200
    assert res_ok.json()["organizerId"] == org2.id
    with session_test() as s:
        log = s.query(AuditLog).filter(AuditLog.action == "EVENT_ORGANIZER_CHANGE", AuditLog.target_id == id_ev).first()
        assert log is not None
        assert log.reason == "Bàn giao nhiệm vụ quản lý"

    # 5. Sự kiện ENDED -> 409
    now = utcnow()
    with session_test() as s:
        ev = s.get(Event, id_ev)
        assert ev is not None
        ev.published_at = now - timedelta(days=5)
        ev.starts_at = now - timedelta(days=2)
        ev.ends_at = now - timedelta(days=1)
        s.commit()

    res_ended = client.put(f"/api/events/{id_ev}/organizer", headers=h_admin, json={"organizerId": org1.id, "reason": "Đổi người khi đã xong"})
    assert res_ended.status_code == 409
    assert res_ended.json()["message"] == "Sự kiện đã kết thúc, không đổi người quản lý nữa."


# ===========================================================================
# 11. THU QUYỀN ORGANIZER KHI ĐANG QUẢN LÝ SỰ KIỆN CHƯA KẾT THÚC
# ===========================================================================
def test_thu_quyen_organizer_khi_dang_quan_ly_su_kien_chua_ket_thuc(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    org = tao_user(session_test, email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])

    token_admin = dang_nhap_lay_token(client, admin.email)
    h_admin = {"Authorization": f"Bearer {token_admin}"}

    # Org tạo sự kiện chưa kết thúc
    now = utcnow()
    with session_test() as s:
        ev = Event(
            code="SK-2026-777",
            name="Sự kiện Chưa Xong",
            description="",
            starts_at=now + timedelta(hours=1),
            ends_at=now + timedelta(hours=3),
            registration_deadline=now + timedelta(minutes=30),
            venue_name="Hội trường",
            venue_type=VENUE_TYPE_INDOOR,
            audience=AUDIENCE_PUBLIC,
            published_at=now,
            organizer_id=org.id,
        )
        s.add(ev)
        s.commit()
        ev_id = ev.id

    # Admin thu quyền organizer của org -> 422
    res_revoke = client.post(
        f"/api/users/{org.id}/organizer",
        headers=h_admin,
        json={"grant": False, "reason": "Thu quyền người quản lý này"},
    )
    assert res_revoke.status_code == 422
    assert "Người này đang quản lý sự kiện chưa kết thúc." in res_revoke.json()["message"]

    # Đổi sự kiện sang trạng thái đã kết thúc
    with session_test() as s:
        e = s.get(Event, ev_id)
        assert e is not None
        e.ends_at = now - timedelta(hours=1)
        s.commit()

    # Thu quyền lại -> 200 thành công!
    res_revoke_ok = client.post(
        f"/api/users/{org.id}/organizer",
        headers=h_admin,
        json={"grant": False, "reason": "Thu quyền sau khi sự kiện đã kết thúc"},
    )
    assert res_revoke_ok.status_code == 200
    assert res_revoke_ok.json()["roles"] == [ROLE_PARTICIPANT]


# ===========================================================================
# 12. ADMIN EVENTS: PHÂN TRANG VÀ SEARCH ESCAPE
# ===========================================================================
def test_admin_events_phan_trang_va_search_escape(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    org = tao_user(session_test, email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    token_admin = dang_nhap_lay_token(client, admin.email)
    h_admin = {"Authorization": f"Bearer {token_admin}"}

    now = utcnow()

    # Tạo 15 sự kiện có cùng starts_at
    with session_test() as s:
        for i in range(15):
            e = Event(
                code=f"SK-2026-{100 + i:03d}",
                name=f"Sự kiện Cùng Giờ {i:02d}",
                description="",
                starts_at=now + timedelta(days=1),
                ends_at=now + timedelta(days=1, hours=2),
                registration_deadline=now + timedelta(hours=12),
                venue_name="Địa điểm A",
                venue_type=VENUE_TYPE_INDOOR,
                audience=AUDIENCE_PUBLIC,
                published_at=now,
                organizer_id=org.id,
            )
            s.add(e)

        # Thêm sự kiện có chứa ký tự đặc biệt %
        e_special = Event(
            code="SK-2026-999",
            name="Kiến trúc 100% Xanh",
            description="",
            starts_at=now + timedelta(days=2),
            ends_at=now + timedelta(days=2, hours=2),
            registration_deadline=now + timedelta(hours=12),
            venue_name="Địa điểm B",
            venue_type=VENUE_TYPE_INDOOR,
            audience=AUDIENCE_PUBLIC,
            published_at=now,
            organizer_id=org.id,
        )
        s.add(e_special)
        s.commit()

    # 1. Phân trang trang 1 và trang 2 không trùng, không sót
    res1 = client.get("/api/admin/events?page=1&pageSize=10", headers=h_admin)
    assert res1.status_code == 200
    ids_p1 = {e["id"] for e in res1.json()["items"]}
    assert len(ids_p1) == 10

    res2 = client.get("/api/admin/events?page=2&pageSize=10", headers=h_admin)
    assert res2.status_code == 200
    ids_p2 = {e["id"] for e in res2.json()["items"]}
    assert len(ids_p2) == 6  # 16 sự kiện tổng cộng

    assert ids_p1.isdisjoint(ids_p2)

    # 2. Search có ký tự % không trả về tất cả
    res_search_pct = client.get("/api/admin/events?search=%", headers=h_admin)
    assert res_search_pct.status_code == 200
    items_pct = res_search_pct.json()["items"]
    assert len(items_pct) == 1
    assert items_pct[0]["name"] == "Kiến trúc 100% Xanh"


# ===========================================================================
# 13. SINH MÃ: VƯỢT 999 VÀ TẠO SONG SONG
def test_sinh_ma_vuot_999_van_tang_dung(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, email="ma999@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, org.email)}"}
    nam = utcnow().year
    with session_test() as s:
        s.add(Event(
            code=f"SK-{nam}-999", name="Mốc 999", description="",
            starts_at=utcnow() + timedelta(days=1), ends_at=utcnow() + timedelta(days=2),
            registration_deadline=utcnow() + timedelta(hours=12), venue_name="A",
            venue_type=VENUE_TYPE_INDOOR, audience=AUDIENCE_PUBLIC, organizer_id=org.id,
        ))
        s.commit()
    ma = [client.post("/api/events", headers=h, json=mau_event_payload()).json()["code"] for _ in range(2)]
    assert ma == [f"SK-{nam}-1000", f"SK-{nam}-1001"]


def test_tao_song_song_khong_trung_ma_khong_500(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    from concurrent.futures import ThreadPoolExecutor

    org = tao_user(session_test, email="songsong@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, org.email)}"}

    def tao(_: int) -> tuple[int, str]:
        res = client.post("/api/events", headers=h, json=mau_event_payload())
        return res.status_code, res.json().get("code", "")

    with ThreadPoolExecutor(max_workers=6) as ex:
        ket_qua = list(ex.map(tao, range(6)))
    assert [st for st, _ in ket_qua] == [201] * 6
    assert len({ma for _, ma in ket_qua}) == 6


def test_form_kieu_chat_va_ly_do_toi_da_300(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, email="kieuchat@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, org.email)}"}
    for truong, gia_tri in (("capacity", "5"), ("venueType", "indoor"), ("audience", "public")):
        p = mau_event_payload()
        p[truong] = gia_tri
        res = client.post("/api/events", headers=h, json=p)
        assert res.status_code == 400, truong
        assert truong in res.json()["details"]

    eid = client.post("/api/events", headers=h, json=mau_event_payload()).json()["id"]
    assert client.post(f"/api/events/{eid}/publish", headers=h).status_code == 200
    res = client.patch(
        f"/api/events/{eid}", headers=h,
        json={"values": mau_event_payload(venue_name="Nơi khác"), "reason": "x" * 301},
    )
    assert res.status_code == 400
    assert "reason" in res.json()["details"]


def test_dia_diem_dai_qua_cot_bi_400_khong_500(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Cột venue_name là String(255): dài hơn phải báo 400 dưới ô, không lọt xuống CSDL thành lỗi 500."""
    org = tao_user(session_test, email="org.dd@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, org.email)}"}
    res = client.post("/api/events", headers=h, json=mau_event_payload(venue_name="A" * 256))
    assert res.status_code == 400 and "venueName" in res.json()["details"]
    assert client.post("/api/events", headers=h, json=mau_event_payload(venue_name="A" * 255)).status_code == 201
