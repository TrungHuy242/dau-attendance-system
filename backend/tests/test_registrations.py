"""Kiểm thử Chức năng 6 — Đăng ký sự kiện (Backend).

Bám sát hợp đồng và mục 7 mô tả:
- Đi đúng đường màn hình: GET /public/events -> POST /events/{id}/registrations -> GET /me/registrations
- Organizer: GET /organizer/events -> GET /events/{id}/registrations
- Đủ bộ trường: MyRegistration (3 trường, event 18 trường), RegistrationRow (9 trường)
- Kiểm tra các nhánh lỗi, chạy song song giành chỗ và chống trùng lặp
- Hủy đăng ký (BR-34), chặn hạ capacity (BR-33), tối ưu GROUP BY tránh N+1.
"""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import hash_password
from app.core.time import utcnow
from app.models.event import (
    AUDIENCE_INTERNAL,
    AUDIENCE_PUBLIC,
    VENUE_TYPE_INDOOR,
    Event,
)
from app.models.registration import Registration
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User

HAI_MUOI_MOT_TRUONG_EVENT = {
    "id", "code", "name", "description", "startsAt", "endsAt",
    "venueName", "venueType", "capacity", "registrationDeadline",
    "audience", "status", "publishedAt", "organizerId", "organizerName",
    "registeredCount", "checkinSession", "createdAt",
    "myAccess", "hasGifts", "giftQuantity", "minPresencePercent", "registrationForm",
}

BA_TRUONG_MY_REGISTRATION = {"registrationId", "registeredAt", "event"}

MUOI_TRUONG_REGISTRATION_ROW = {
    "id", "eventId", "participantId", "fullName", "email",
    "organization", "studentCode", "registeredAt", "faceProfileStatus",
    "contactConsent", "formAnswers",
}


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    """Dọn sạch dữ liệu trước và sau mỗi test."""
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
    email_verified: bool = True,
    organization: str = "Khoa Kiến trúc",
    student_code: str | None = None,
) -> User:
    """Tạo người dùng mẫu trong database test."""
    with session_test() as s:
        user = User(
            full_name=full_name,
            email=email.strip().lower(),
            hashed_password=hash_password(password),
            roles=roles or [ROLE_PARTICIPANT],
            organization=organization,
            student_code=student_code,
            phone=None,
            email_verified=email_verified,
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
    name: str = "Sự kiện Đăng ký Mẫu",
    starts_in_hours: float = 24.0,
    duration_hours: float = 3.0,
    reg_offset_hours: float | None = None,
    venue_name: str = "Hội trường A",
    venue_type: str = VENUE_TYPE_INDOOR,
    capacity: int | None = 50,
    audience: str = AUDIENCE_PUBLIC,
) -> dict:
    """Tạo form sự kiện hợp lệ có múi giờ."""
    now = utcnow()
    starts_at = now + timedelta(hours=starts_in_hours)
    ends_at = starts_at + timedelta(hours=duration_hours)
    if reg_offset_hours is None:
        reg_deadline = starts_at - timedelta(hours=1)
    else:
        reg_deadline = now + timedelta(hours=reg_offset_hours)
    return {
        "name": name,
        "description": "Mô tả sự kiện để test chức năng 6",
        "startsAt": starts_at.isoformat(),
        "endsAt": ends_at.isoformat(),
        "venueName": venue_name,
        "venueType": venue_type,
        "capacity": capacity,
        "registrationDeadline": reg_deadline.isoformat(),
        "audience": audience,
    }


# ===========================================================================
# 1. TEST ĐI ĐÚNG ĐƯỜNG MÀN HÌNH VÀ BỘ TRƯỜNG PHẢN HỒI
# ===========================================================================
def test_luong_man_hinh_va_du_bo_truong(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    # 1. Chuẩn bị Organizer và Participant
    org = tao_user(session_test, full_name="Lê Quản Lý", email="ql@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    part = tao_user(session_test, full_name="Nguyễn Sinh Viên", email="sv01@dau.edu.vn", student_code="2100000001", roles=[ROLE_PARTICIPANT])

    token_org = dang_nhap_lay_token(client, org.email)
    h_org = {"Authorization": f"Bearer {token_org}"}
    token_part = dang_nhap_lay_token(client, part.student_code)  # sinh viên đăng nhập bằng MSSV (BR-47)
    h_part = {"Authorization": f"Bearer {token_part}"}

    # Organizer tạo và công bố sự kiện
    payload = mau_event_payload("Hội thảo AI 2026")
    res_create = client.post("/api/events", headers=h_org, json=payload)
    assert res_create.status_code == 201
    ev_id = res_create.json()["id"]
    client.post(f"/api/events/{ev_id}/publish", headers=h_org)

    # (a) Màn hình người tham gia:
    # GET /public/events -> lấy id
    res_pub = client.get("/api/public/events")
    assert res_pub.status_code == 200
    pub_events = res_pub.json()
    assert len(pub_events) >= 1
    target_event_id = next(e["id"] for e in pub_events if e["id"] == ev_id)

    # POST /events/{id}/registrations -> 201 MyRegistration
    res_reg = client.post(f"/api/events/{target_event_id}/registrations", headers=h_part)
    assert res_reg.status_code == 201
    my_reg = res_reg.json()

    # Kiểm tra bộ trường MyRegistration
    assert set(my_reg.keys()) == BA_TRUONG_MY_REGISTRATION
    assert set(my_reg["event"].keys()) == HAI_MUOI_MOT_TRUONG_EVENT
    assert my_reg["event"]["registeredCount"] == 1
    assert my_reg["registeredAt"].endswith("+00:00")

    # GET /me/registrations -> thấy đúng sự kiện đó, registeredCount = 1
    res_my_regs = client.get("/api/me/registrations", headers=h_part)
    assert res_my_regs.status_code == 200
    my_regs_list = res_my_regs.json()
    assert len(my_regs_list) == 1
    assert my_regs_list[0]["registrationId"] == my_reg["registrationId"]
    assert my_regs_list[0]["event"]["id"] == target_event_id
    assert my_regs_list[0]["event"]["registeredCount"] == 1

    # (b) Màn hình người quản lý:
    # GET /organizer/events -> lấy id từ phản hồi
    res_org_evs = client.get("/api/organizer/events", headers=h_org)
    assert res_org_evs.status_code == 200
    org_events = res_org_evs.json()
    assert any(e["id"] == target_event_id for e in org_events)

    # GET /events/{id}/registrations -> thấy đúng người vừa đăng ký
    res_ev_regs = client.get(f"/api/events/{target_event_id}/registrations", headers=h_org)
    assert res_ev_regs.status_code == 200
    rows = res_ev_regs.json()
    assert len(rows) == 1
    row0 = rows[0]
    assert set(row0.keys()) == MUOI_TRUONG_REGISTRATION_ROW
    assert row0["participantId"] == part.id
    assert row0["fullName"] == "Nguyễn Sinh Viên"
    assert row0["email"] == "sv01@dau.edu.vn"
    assert row0["studentCode"] == "2100000001"
    assert row0["faceProfileStatus"] == "NOT_ENROLLED"
    assert row0["registeredAt"].endswith("+00:00")


# ===========================================================================
# 2. GỬI KÈM PARTICIPANT_ID CỦA NGƯỜI KHÁC TRONG BODY VẪN AN TOÀN
# ===========================================================================
def test_gui_kem_participant_id_khac_trong_body_van_an_toan(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, email="ql@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    user_a = tao_user(session_test, full_name="User Thật", email="user_a@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    user_b = tao_user(session_test, full_name="Nạn Nhân Giả Mạo", email="user_b@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org = dang_nhap_lay_token(client, org.email)
    token_a = dang_nhap_lay_token(client, user_a.email)

    # Tạo và công bố sự kiện
    ev_id = client.post("/api/events", headers={"Authorization": f"Bearer {token_org}"}, json=mau_event_payload()).json()["id"]
    client.post(f"/api/events/{ev_id}/publish", headers={"Authorization": f"Bearer {token_org}"})

    # User A gửi kèm participantId của User B trong body
    body_gia_mao = {"participantId": user_b.id, "email": user_b.email}
    res = client.post(
        f"/api/events/{ev_id}/registrations",
        headers={"Authorization": f"Bearer {token_a}"},
        json=body_gia_mao,
    )
    assert res.status_code == 201

    # Kiểm tra trong danh sách đăng ký: bản ghi thuộc về user_a, hoàn toàn không phải user_b
    res_list = client.get(f"/api/events/{ev_id}/registrations", headers={"Authorization": f"Bearer {token_org}"})
    assert res_list.status_code == 200
    rows = res_list.json()
    assert len(rows) == 1
    assert rows[0]["participantId"] == user_a.id
    assert rows[0]["fullName"] == "User Thật"


# ===========================================================================
# 3. LẦN LƯỢT TỪNG NHÁNH LỖI ĐĂNG KÝ
# ===========================================================================
def test_cac_nhanh_loi_dang_ky(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    h_org = {"Authorization": f"Bearer {dang_nhap_lay_token(client, org.email)}"}

    part_dau = tao_user(session_test, email="sinhvien@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    h_dau = {"Authorization": f"Bearer {dang_nhap_lay_token(client, part_dau.email)}"}

    part_ngoai = tao_user(session_test, email="khach@ngoai.test", roles=[ROLE_PARTICIPANT])
    h_ngoai = {"Authorization": f"Bearer {dang_nhap_lay_token(client, part_ngoai.email)}"}

    part_unverified = tao_user(session_test, email="unverified@dau.edu.vn", email_verified=False, roles=[ROLE_PARTICIPANT])
    h_unverified = {"Authorization": f"Bearer {dang_nhap_lay_token(client, part_unverified.email)}"}

    now = utcnow()

    # 1. Bản nháp -> 404 "Không tìm thấy sự kiện."
    ev_draft_id = client.post("/api/events", headers=h_org, json=mau_event_payload("Sự kiện Nháp")).json()["id"]
    res_draft = client.post(f"/api/events/{ev_draft_id}/registrations", headers=h_dau)
    assert res_draft.status_code == 404
    assert res_draft.json()["message"] == "Không tìm thấy sự kiện."

    # 2. Sự kiện ENDED -> 422 "Sự kiện không còn nhận đăng ký."
    with session_test() as s:
        ev_ended = Event(
            code="SK-2026-991",
            name="Sự kiện Đã Xong",
            description="",
            starts_at=now - timedelta(days=2),
            ends_at=now - timedelta(days=1),
            registration_deadline=now - timedelta(days=3),
            venue_name="Sân trường",
            venue_type=VENUE_TYPE_INDOOR,
            capacity=100,
            audience=AUDIENCE_PUBLIC,
            published_at=now - timedelta(days=5),
            organizer_id=org.id,
        )
        s.add(ev_ended)
        s.commit()
        ev_ended_id = ev_ended.id

    res_ended = client.post(f"/api/events/{ev_ended_id}/registrations", headers=h_dau)
    assert res_ended.status_code == 422
    assert res_ended.json()["message"] == "Sự kiện không còn nhận đăng ký."

    # 3. Quá hạn đăng ký (starts_at còn ở tương lai nhưng deadline đã qua) -> 422 "Đã quá hạn đăng ký."
    with session_test() as s:
        ev_expired = Event(
            code="SK-2026-992",
            name="Sự kiện Quá Hạn ĐK",
            description="",
            starts_at=now + timedelta(days=2),
            ends_at=now + timedelta(days=2, hours=3),
            registration_deadline=now - timedelta(hours=1),
            venue_name="Hội trường",
            venue_type=VENUE_TYPE_INDOOR,
            capacity=100,
            audience=AUDIENCE_PUBLIC,
            published_at=now - timedelta(days=1),
            organizer_id=org.id,
        )
        s.add(ev_expired)
        s.commit()
        ev_expired_id = ev_expired.id

    res_expired = client.post(f"/api/events/{ev_expired_id}/registrations", headers=h_dau)
    assert res_expired.status_code == 422
    assert res_expired.json()["message"] == "Đã quá hạn đăng ký."

    # 4. Sự kiện INTERNAL: email ngoài trường -> 422
    payload_internal = mau_event_payload("Sự kiện Nội Bộ", audience=AUDIENCE_INTERNAL)
    ev_internal_id = client.post("/api/events", headers=h_org, json=payload_internal).json()["id"]
    client.post(f"/api/events/{ev_internal_id}/publish", headers=h_org)

    with session_test() as s:
        s.get(User, part_ngoai.id).is_guest = True
        s.commit()
    res_internal_ngoai = client.post(f"/api/events/{ev_internal_id}/registrations", headers=h_ngoai)
    assert res_internal_ngoai.status_code == 422
    assert "chỉ tài khoản trường cấp đăng ký được" in res_internal_ngoai.json()["message"]

    # 4b. Giảng viên do trường cấp dùng email ngoài: đăng ký được sự kiện nội bộ (BR-06 xét tài khoản, không xét đuôi email)
    giang_vien = tao_user(session_test, email="gv.ngoai@example.test", roles=[ROLE_PARTICIPANT])
    h_gv = {"Authorization": f"Bearer {dang_nhap_lay_token(client, giang_vien.email)}"}
    assert client.post(f"/api/events/{ev_internal_id}/registrations", headers=h_gv).status_code == 201

    # 5. Sự kiện INTERNAL: email chưa xác nhận -> 422
    res_internal_unv = client.post(f"/api/events/{ev_internal_id}/registrations", headers=h_unverified)
    assert res_internal_unv.status_code == 422
    assert "xác nhận email trước khi đăng ký" in res_internal_unv.json()["message"]

    # 6. Sự kiện PUBLIC: khách ngoài trường -> 201 thành công
    payload_public = mau_event_payload("Sự kiện Công Khai Cho Mọi Người", audience=AUDIENCE_PUBLIC, capacity=2)
    ev_public_id = client.post("/api/events", headers=h_org, json=payload_public).json()["id"]
    client.post(f"/api/events/{ev_public_id}/publish", headers=h_org)

    res_pub_ngoai = client.post(f"/api/events/{ev_public_id}/registrations", headers=h_ngoai)
    assert res_pub_ngoai.status_code == 201

    # 7. Đăng ký lần hai của cùng một người -> 409
    res_dup = client.post(f"/api/events/{ev_public_id}/registrations", headers=h_ngoai)
    assert res_dup.status_code == 409
    assert res_dup.json()["message"] == "Bạn đã đăng ký sự kiện này."

    # 8. Đầy chỗ (capacity = 2, thêm sinh viên đăng ký chỗ thứ 2 -> 201, người thứ 3 -> 409)
    res_slot2 = client.post(f"/api/events/{ev_public_id}/registrations", headers=h_dau)
    assert res_slot2.status_code == 201

    part3 = tao_user(session_test, email="sv3@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    h_p3 = {"Authorization": f"Bearer {dang_nhap_lay_token(client, part3.email)}"}
    res_full = client.post(f"/api/events/{ev_public_id}/registrations", headers=h_p3)
    assert res_full.status_code == 409
    assert res_full.json()["message"] == "Sự kiện đã đủ chỗ."


# ===========================================================================
# 4. SONG SONG GIÀNH CHỖ VÀ CHỐNG TRÙNG LẶP
# ===========================================================================
def test_song_song_gianh_cho_va_chong_trung_lap(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, email="org.songsong@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    h_org = {"Authorization": f"Bearer {dang_nhap_lay_token(client, org.email)}"}

    # Nhánh 1: Sự kiện còn 1 chỗ (capacity = 1), 5 người khác nhau cùng đăng ký
    ev_1slot = client.post("/api/events", headers=h_org, json=mau_event_payload("Sự kiện 1 Chỗ", capacity=1)).json()["id"]
    client.post(f"/api/events/{ev_1slot}/publish", headers=h_org)

    tokens = []
    for i in range(5):
        u = tao_user(session_test, email=f"candidate_{i}@dau.edu.vn", roles=[ROLE_PARTICIPANT])
        tokens.append(dang_nhap_lay_token(client, u.email))

    def _reg_user(idx: int) -> int:
        h = {"Authorization": f"Bearer {tokens[idx]}"}
        res = client.post(f"/api/events/{ev_1slot}/registrations", headers=h)
        return res.status_code

    with ThreadPoolExecutor(max_workers=5) as ex:
        statuses = list(ex.map(_reg_user, range(5)))

    assert statuses.count(201) == 1
    assert statuses.count(409) == 4

    # Nhánh 2: Một người gửi 5 yêu cầu cùng lúc cho một sự kiện (chống IntegrityError 500)
    ev_multi = client.post("/api/events", headers=h_org, json=mau_event_payload("Sự kiện Nhiều Chỗ", capacity=50)).json()["id"]
    client.post(f"/api/events/{ev_multi}/publish", headers=h_org)

    u_spam = tao_user(session_test, email="spam@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    token_spam = dang_nhap_lay_token(client, u_spam.email)
    h_spam = {"Authorization": f"Bearer {token_spam}"}

    def _spam_reg(_: int) -> int:
        res = client.post(f"/api/events/{ev_multi}/registrations", headers=h_spam)
        return res.status_code

    with ThreadPoolExecutor(max_workers=5) as ex:
        spam_statuses = list(ex.map(_spam_reg, range(5)))

    assert spam_statuses.count(201) == 1
    assert spam_statuses.count(409) == 4
    assert 500 not in spam_statuses


# ===========================================================================
# 5. HỦY ĐĂNG KÝ (DELETE, BR-34)
# ===========================================================================
def test_huy_dang_ky_va_cac_nhanh_loi(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, email="org.cancel@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    part = tao_user(session_test, email="sv.cancel@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org = dang_nhap_lay_token(client, org.email)
    token_part = dang_nhap_lay_token(client, part.email)
    h_org = {"Authorization": f"Bearer {token_org}"}
    h_part = {"Authorization": f"Bearer {token_part}"}

    ev_id = client.post("/api/events", headers=h_org, json=mau_event_payload("Test Hủy", capacity=1)).json()["id"]
    client.post(f"/api/events/{ev_id}/publish", headers=h_org)

    # 1. Chưa đăng ký mà gọi hủy -> 404
    res_no_reg = client.delete(f"/api/events/{ev_id}/registrations/me", headers=h_part)
    assert res_no_reg.status_code == 404
    assert res_no_reg.json()["message"] == "Bạn chưa đăng ký sự kiện này."

    # 2. Đăng ký thành công -> registeredCount = 1
    res_reg = client.post(f"/api/events/{ev_id}/registrations", headers=h_part)
    assert res_reg.status_code == 201

    # 3. Hủy đăng ký -> 204 body rỗng
    res_del = client.delete(f"/api/events/{ev_id}/registrations/me", headers=h_part)
    assert res_del.status_code == 204
    assert not res_del.content

    # Kiểm tra trong GET /me/registrations không còn
    res_my = client.get("/api/me/registrations", headers=h_part)
    assert len(res_my.json()) == 0

    # 4. Hủy xong thì đăng ký lại được (chỗ đã trả lại) -> 201
    res_re_reg = client.post(f"/api/events/{ev_id}/registrations", headers=h_part)
    assert res_re_reg.status_code == 201

    # 5. Quá hạn đăng ký -> 422 không hủy được nữa
    now = utcnow()
    with session_test() as s:
        ev = s.get(Event, ev_id)
        assert ev is not None
        ev.registration_deadline = now - timedelta(minutes=5)
        s.commit()

    res_expired_cancel = client.delete(f"/api/events/{ev_id}/registrations/me", headers=h_part)
    assert res_expired_cancel.status_code == 422
    assert res_expired_cancel.json()["message"] == "Đã quá hạn đăng ký, không hủy được nữa."


# ===========================================================================
# 6. ADMIN (KHÔNG CÓ PARTICIPANT) GỌI POST ĐĂNG KÝ -> 403
# ===========================================================================
def test_admin_khong_co_participant_goi_post_403(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin.only@dau.edu.vn", roles=[ROLE_ADMIN])
    token_admin = dang_nhap_lay_token(client, admin.email)
    h_admin = {"Authorization": f"Bearer {token_admin}"}

    org = tao_user(session_test, email="org.admincheck@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    token_org = dang_nhap_lay_token(client, org.email)
    ev_id = client.post("/api/events", headers={"Authorization": f"Bearer {token_org}"}, json=mau_event_payload()).json()["id"]
    client.post(f"/api/events/{ev_id}/publish", headers={"Authorization": f"Bearer {token_org}"})

    res_post = client.post(f"/api/events/{ev_id}/registrations", headers=h_admin)
    assert res_post.status_code == 403

    res_del = client.delete(f"/api/events/{ev_id}/registrations/me", headers=h_admin)
    assert res_del.status_code == 403

    res_me = client.get("/api/me/registrations", headers=h_admin)
    assert res_me.status_code == 403


# ===========================================================================
# 7. PHẠM VI XEM GET /events/{id}/registrations
# ===========================================================================
def test_pham_vi_xem_danh_sach_dang_ky(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    admin = tao_user(session_test, email="admin.scope@dau.edu.vn", roles=[ROLE_ADMIN])
    org1 = tao_user(session_test, email="org1.scope@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    org2 = tao_user(session_test, email="org2.scope@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    part = tao_user(session_test, email="part.scope@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_admin = dang_nhap_lay_token(client, admin.email)
    token_org1 = dang_nhap_lay_token(client, org1.email)
    token_org2 = dang_nhap_lay_token(client, org2.email)
    token_part = dang_nhap_lay_token(client, part.email)

    h_admin = {"Authorization": f"Bearer {token_admin}"}
    h_org1 = {"Authorization": f"Bearer {token_org1}"}
    h_org2 = {"Authorization": f"Bearer {token_org2}"}
    h_part = {"Authorization": f"Bearer {token_part}"}

    # Org1 tạo bản nháp E1 và công bố E2
    id_e1 = client.post("/api/events", headers=h_org1, json=mau_event_payload("Bản nháp E1")).json()["id"]
    id_e2 = client.post("/api/events", headers=h_org1, json=mau_event_payload("Công bố E2")).json()["id"]
    client.post(f"/api/events/{id_e2}/publish", headers=h_org1)

    # 1. Org2 xem bản nháp E1 của Org1 -> 404 (bản nháp của người khác coi như không tồn tại)
    res_o2_e1 = client.get(f"/api/events/{id_e1}/registrations", headers=h_org2)
    assert res_o2_e1.status_code == 404

    # 2. Org2 xem sự kiện đã công bố E2 của Org1 -> 403 ("Bạn không quản lý sự kiện này.")
    res_o2_e2 = client.get(f"/api/events/{id_e2}/registrations", headers=h_org2)
    assert res_o2_e2.status_code == 403
    assert res_o2_e2.json()["message"] == "Bạn không quản lý sự kiện này."

    # 3. Admin xem được cả E1 và E2
    assert client.get(f"/api/events/{id_e1}/registrations", headers=h_admin).status_code == 200
    assert client.get(f"/api/events/{id_e2}/registrations", headers=h_admin).status_code == 200

    # 4. Người chỉ có role PARTICIPANT gọi -> 403
    assert client.get(f"/api/events/{id_e2}/registrations", headers=h_part).status_code == 403


# ===========================================================================
# 8. HẠ CAPACITY THẤP HƠN SỐ ĐÃ ĐĂNG KÝ BỊ CHẶN 409
# ===========================================================================
def test_ha_capacity_thap_hon_so_da_dang_ky_bi_chan_409(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, email="org.cap@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, email="p1.cap@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, email="p2.cap@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org = dang_nhap_lay_token(client, org.email)
    h_org = {"Authorization": f"Bearer {token_org}"}

    ev_id = client.post("/api/events", headers=h_org, json=mau_event_payload("Test Giảm Chỗ", capacity=10)).json()["id"]
    client.post(f"/api/events/{ev_id}/publish", headers=h_org)

    # 2 người đăng ký
    client.post(f"/api/events/{ev_id}/registrations", headers={"Authorization": f"Bearer {dang_nhap_lay_token(client, p1.email)}"})
    client.post(f"/api/events/{ev_id}/registrations", headers={"Authorization": f"Bearer {dang_nhap_lay_token(client, p2.email)}"})

    # Organizer PATCH hạ capacity xuống 1 (< 2 người đã đăng ký)
    form_lower = mau_event_payload("Test Giảm Chỗ", capacity=1)
    res_patch = client.patch(
        f"/api/events/{ev_id}",
        headers=h_org,
        json={"values": form_lower},
    )
    assert res_patch.status_code == 409
    assert "Đã có 2 người đăng ký, không hạ số chỗ thấp hơn." in res_patch.json()["message"]
    assert res_patch.json()["details"]["capacity"] == "Tối thiểu 2"


# ===========================================================================
# 9. DANH SÁCH CÔNG KHAI CÓ REGISTERED_COUNT ĐÚNG CHO NHIỀU SỰ KIỆN (GROUP BY)
# ===========================================================================
def test_danh_sach_cong_khai_registered_count_dung_nhieu_su_kien(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    org = tao_user(session_test, email="org.listcount@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, email="p1.list@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, email="p2.list@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    h_org = {"Authorization": f"Bearer {dang_nhap_lay_token(client, org.email)}"}

    # Tạo 3 sự kiện
    id_a = client.post("/api/events", headers=h_org, json=mau_event_payload("Sự kiện A (2 ĐK)", starts_in_hours=10)).json()["id"]
    client.post(f"/api/events/{id_a}/publish", headers=h_org)

    id_b = client.post("/api/events", headers=h_org, json=mau_event_payload("Sự kiện B (1 ĐK)", starts_in_hours=20)).json()["id"]
    client.post(f"/api/events/{id_b}/publish", headers=h_org)

    id_c = client.post("/api/events", headers=h_org, json=mau_event_payload("Sự kiện C (0 ĐK)", starts_in_hours=30)).json()["id"]
    client.post(f"/api/events/{id_c}/publish", headers=h_org)

    # Đăng ký: A có 2 người, B có 1 người, C có 0 người
    client.post(f"/api/events/{id_a}/registrations", headers={"Authorization": f"Bearer {dang_nhap_lay_token(client, p1.email)}"})
    client.post(f"/api/events/{id_a}/registrations", headers={"Authorization": f"Bearer {dang_nhap_lay_token(client, p2.email)}"})
    client.post(f"/api/events/{id_b}/registrations", headers={"Authorization": f"Bearer {dang_nhap_lay_token(client, p1.email)}"})

    # Gọi GET /public/events
    res_pub = client.get("/api/public/events")
    assert res_pub.status_code == 200
    events_map = {e["id"]: e["registeredCount"] for e in res_pub.json()}

    assert events_map[id_a] == 2
    assert events_map[id_b] == 1
    assert events_map[id_c] == 0
