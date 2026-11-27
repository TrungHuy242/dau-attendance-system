"""Kiểm thử Chức năng 8 — Lịch sử tham gia của tôi (Backend).

Bám sát yêu cầu mục 3:
- Test đi đúng đường màn hình:
  Organizer mở phiên -> điểm danh thủ công cho P1 -> kết thúc phiên -> P1 gọi GET /me/attendance ->
  lấy session.id từ phản hồi -> gọi GET /me/sessions/{id} -> kiểm tra record.source = 'MANUAL', record.status = 'PRESENT'.
- Phiên đang OPEN thì GET /me/attendance trả rỗng; đóng phiên xong thì có bản ghi.
- P2 không thấy bản ghi của P1. P2 gọi GET /me/sessions/{id} của phiên không đăng ký -> 404.
- Đủ trường: 15 trường của record, 6 trường của session trong danh sách, 11 trường của session trong chi tiết (có stats 5 trường).
- Admin gọi -> 403.
- Tự động đóng phiên khi quá giờ kết thúc trước khi lọc trong GET /me/attendance.
"""

from datetime import timedelta
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import hash_password
from app.core.time import utcnow
from app.models.event import AUDIENCE_PUBLIC, VENUE_TYPE_INDOOR, Event
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User

SAU_TRUONG_SESSION_BRIEF = {
    "id",
    "eventId",
    "eventCode",
    "eventName",
    "openedAt",
    "status",
}

MUOI_LAM_TRUONG_ATTENDANCE = {
    "id",
    "sessionId",
    "participantId",
    "fullName",
    "organization",
    "studentCode",
    "status",
    "source",
    "manualReason",
    "reasonNote",
    "similarityScore",
    "livenessPassed",
    "recordedAt",
    "hasCorrections",
    "identityVerified",
    # Ra / vào (docs/09 mục 2)
    "inside",
    "lastOutAt",
    "movementCount",
    "presenceSeconds",
    "presenceEstimated",
    "earlyLeave",
    "noCheckout",
    "enoughPresence",
}

MUOI_MOT_TRUONG_SESSION = {
    "id",
    "eventId",
    "eventCode",
    "eventName",
    "organizerId",
    "organizerName",
    "status",
    "openedAt",
    "closedAt",
    "confirmedAt",
    "stats",
}

NAM_TRUONG_STATS = {
    "total",
    "present",
    "absent",
    "byFace",
    "byManual",
    "inside",
    "checkedOut",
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


def tao_su_kien_nhanh(
    client: TestClient,
    organizer_token: str,
    name: str = "Sự kiện Điểm danh",
    starts_in_minutes: float = 15.0,
    duration_hours: float = 2.0,
) -> str:
    """Organizer tạo và công bố sự kiện qua API."""
    headers = {"Authorization": f"Bearer {organizer_token}"}
    now = utcnow()
    starts_at = now + timedelta(minutes=starts_in_minutes)
    ends_at = starts_at + timedelta(hours=duration_hours)
    deadline = starts_at - timedelta(minutes=5)

    payload = {
        "name": name,
        "description": "Mô tả sự kiện",
        "startsAt": starts_at.isoformat(),
        "endsAt": ends_at.isoformat(),
        "registrationDeadline": deadline.isoformat(),
        "venueName": "Hội trường lớn",
        "venueType": VENUE_TYPE_INDOOR,
        "capacity": 100,
        "audience": AUDIENCE_PUBLIC,
    }
    res = client.post("/api/events", json=payload, headers=headers)
    assert res.status_code == 201, res.text
    event_id = res.json()["id"]

    pub_res = client.post(f"/api/events/{event_id}/publish", headers=headers)
    assert pub_res.status_code == 200, pub_res.text
    return event_id


def test_full_flow_my_attendance(
    session_test: sessionmaker[Session],
    client: TestClient,
) -> None:
    """Test đúng đường màn hình đi:
    Người quản lý mở phiên -> điểm danh thủ công cho P1 -> kết thúc phiên ->
    P1 gọi GET /me/attendance -> lấy session.id từ phản hồi -> gọi GET /me/sessions/{id} ->
    record.source = "MANUAL", record.status = "PRESENT".
    """
    org = tao_user(session_test, full_name="Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="Phan Văn Một", email="p1@dau.edu.vn", roles=[ROLE_PARTICIPANT], student_code="2026000001")

    token_org = dang_nhap_lay_token(client, org.email)
    token_p1 = dang_nhap_lay_token(client, p1.student_code)  # sinh viên đăng nhập bằng MSSV (BR-47)

    headers_org = {"Authorization": f"Bearer {token_org}"}
    headers_p1 = {"Authorization": f"Bearer {token_p1}"}

    # 1. Tạo sự kiện và P1 đăng ký
    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=15.0)
    res_reg = client.post(f"/api/events/{event_id}/registrations", headers=headers_p1)
    assert res_reg.status_code == 201

    # 2. Người quản lý mở phiên
    res_open = client.post(f"/api/events/{event_id}/session", headers=headers_org)
    assert res_open.status_code == 201
    session_id = res_open.json()["id"]

    # 3. Phiên đang OPEN -> P1 gọi GET /me/attendance phải trả rỗng
    res_my_att_open = client.get("/api/me/attendance", headers=headers_p1)
    assert res_my_att_open.status_code == 200
    assert res_my_att_open.json() == []

    # 4. Người quản lý điểm danh thủ công cho P1
    res_manual = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={
            "participantId": p1.id,
            "manualReason": "MANUAL_CHOICE",
            "reasonNote": "Điểm danh trực tiếp tại bàn lễ tân",
        },
        headers=headers_org,
    )
    assert res_manual.status_code == 200

    # 5. Kết thúc phiên (close hoặc confirm)
    res_close = client.post(f"/api/sessions/{session_id}/close", headers=headers_org)
    assert res_close.status_code == 200

    # 6. P1 gọi GET /me/attendance -> lấy session.id từ phản hồi
    res_my_att = client.get("/api/me/attendance", headers=headers_p1)
    assert res_my_att.status_code == 200
    my_att_list = res_my_att.json()
    assert len(my_att_list) == 1

    item = my_att_list[0]
    assert "record" in item and "session" in item

    # Kiểm tra đủ 15 trường của record
    rec = item["record"]
    assert set(rec.keys()) == MUOI_LAM_TRUONG_ATTENDANCE
    assert rec["participantId"] == p1.id
    assert rec["fullName"] == "Phan Văn Một"
    assert rec["studentCode"] == "2026000001"
    assert rec["status"] == "PRESENT"
    assert rec["source"] == "MANUAL"
    assert rec["manualReason"] == "MANUAL_CHOICE"

    # Kiểm tra đủ 6 trường của session trong danh sách (không có stats)
    sess_brief = item["session"]
    assert set(sess_brief.keys()) == SAU_TRUONG_SESSION_BRIEF
    assert sess_brief["id"] == session_id
    assert sess_brief["status"] == "CLOSED"

    retrieved_session_id = sess_brief["id"]

    # 7. P1 gọi GET /me/sessions/{id}
    res_detail = client.get(f"/api/me/sessions/{retrieved_session_id}", headers=headers_p1)
    assert res_detail.status_code == 200
    detail_data = res_detail.json()
    assert "session" in detail_data and "record" in detail_data

    # Kiểm tra session đủ 11 trường (kể cả stats 5 trường)
    full_sess = detail_data["session"]
    assert set(full_sess.keys()) == MUOI_MOT_TRUONG_SESSION
    assert set(full_sess["stats"].keys()) == NAM_TRUONG_STATS
    assert full_sess["id"] == session_id

    # Kiểm tra record trong chi tiết
    det_rec = detail_data["record"]
    assert set(det_rec.keys()) == MUOI_LAM_TRUONG_ATTENDANCE
    assert det_rec["source"] == "MANUAL"
    assert det_rec["status"] == "PRESENT"
    assert det_rec["reasonNote"] == "Điểm danh trực tiếp tại bàn lễ tân"


def test_isolation_between_participants_and_not_found(
    session_test: sessionmaker[Session],
    client: TestClient,
) -> None:
    """P2 không thấy bản ghi của P1. P2 gọi GET /me/sessions/{id} của phiên mà mình không đăng ký -> 404."""
    org = tao_user(session_test, full_name="Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="Người Một", email="p1@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Người Hai", email="p2@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org = dang_nhap_lay_token(client, org.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)
    token_p2 = dang_nhap_lay_token(client, p2.email)

    headers_org = {"Authorization": f"Bearer {token_org}"}
    headers_p1 = {"Authorization": f"Bearer {token_p1}"}
    headers_p2 = {"Authorization": f"Bearer {token_p2}"}

    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=15.0)

    # Chỉ có P1 đăng ký
    client.post(f"/api/events/{event_id}/registrations", headers=headers_p1)

    res_open = client.post(f"/api/events/{event_id}/session", headers=headers_org)
    session_id = res_open.json()["id"]

    # Điểm danh P1 và đóng phiên
    client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"participantId": p1.id, "manualReason": "MANUAL_CHOICE", "reasonNote": "Điểm danh P1"},
        headers=headers_org,
    )
    client.post(f"/api/sessions/{session_id}/close", headers=headers_org)

    # P1 thấy 1 bản ghi
    res_p1 = client.get("/api/me/attendance", headers=headers_p1)
    assert len(res_p1.json()) == 1

    # P2 không thấy bản ghi nào của P1
    res_p2 = client.get("/api/me/attendance", headers=headers_p2)
    assert res_p2.status_code == 200
    assert len(res_p2.json()) == 0

    # P2 gọi GET /me/sessions/{id} của phiên mình không đăng ký -> 404
    res_p2_sess = client.get(f"/api/me/sessions/{session_id}", headers=headers_p2)
    assert res_p2_sess.status_code == 404
    assert res_p2_sess.json()["message"] == "Không tìm thấy kết quả của bạn ở sự kiện này."

    # Phiên không tồn tại -> 404
    res_fake = client.get("/api/me/sessions/00000000-0000-0000-0000-000000000000", headers=headers_p1)
    assert res_fake.status_code == 404
    assert res_fake.json()["message"] == "Không tìm thấy kết quả của bạn ở sự kiện này."


def test_admin_cannot_access_me_endpoints(
    session_test: sessionmaker[Session],
    client: TestClient,
) -> None:
    """Admin (không có vai trò PARTICIPANT) gọi -> 403."""
    admin = tao_user(session_test, full_name="Admin Tối Cao", email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    token_admin = dang_nhap_lay_token(client, admin.email)
    headers_admin = {"Authorization": f"Bearer {token_admin}"}

    res_att = client.get("/api/me/attendance", headers=headers_admin)
    assert res_att.status_code == 403

    res_sess = client.get("/api/me/sessions/any-id", headers=headers_admin)
    assert res_sess.status_code == 403


def test_auto_close_session_on_get_my_attendance(
    session_test: sessionmaker[Session],
    client: TestClient,
) -> None:
    """Phiên đang OPEN nhưng đã quá giờ kết thúc: khi P1 gọi GET /me/attendance thì tự đóng và hiển thị."""
    org = tao_user(session_test, full_name="Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="Người Chờ", email="p1@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org = dang_nhap_lay_token(client, org.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)

    headers_org = {"Authorization": f"Bearer {token_org}"}
    headers_p1 = {"Authorization": f"Bearer {token_p1}"}

    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=10.0)
    client.post(f"/api/events/{event_id}/registrations", headers=headers_p1)

    res_open = client.post(f"/api/events/{event_id}/session", headers=headers_org)
    session_id = res_open.json()["id"]

    # Điểm danh P1
    client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"participantId": p1.id, "manualReason": "MANUAL_CHOICE", "reasonNote": "Điểm danh P1"},
        headers=headers_org,
    )

    # Đang OPEN và chưa hết giờ -> GET /me/attendance trả rỗng
    res_before = client.get("/api/me/attendance", headers=headers_p1)
    assert len(res_before.json()) == 0

    # Chỉnh sửa giờ kết thúc của sự kiện về quá khứ trong DB
    past = utcnow() - timedelta(minutes=5)
    with session_test() as s:
        evt = s.query(Event).filter(Event.id == event_id).first()
        evt.ends_at = past
        s.commit()

    # Gọi lại GET /me/attendance -> phiên tự chuyển CLOSED và trả về bản ghi
    res_after = client.get("/api/me/attendance", headers=headers_p1)
    assert res_after.status_code == 200
    data = res_after.json()
    assert len(data) == 1
    assert data[0]["session"]["status"] == "CLOSED"
    assert data[0]["record"]["status"] == "PRESENT"
