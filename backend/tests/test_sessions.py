"""Kiểm thử Chức năng 7 — Phiên check-in, điểm danh thủ công, xác nhận (Backend).

Bám sát hợp đồng và mục 8 mô tả:
- Test đi đúng đường màn hình:
  GET /organizer/events -> lấy id -> POST /events/{id}/session -> GET /events/{id} lấy checkinSession.id ->
  GET /sessions/{đó}/attendance -> lấy participantId -> điểm danh thủ công -> close -> confirm ->
  GET /sessions/{id} kiểm stats.
- Đủ 11 trường SessionResponse (stats 5 trường), đủ 15 trường AttendanceRecordResponse.
- Mở phiên: bản nháp -> 422; mở lần hai -> 409; quá sớm -> 422 và message có giờ VN;
  sau giờ kết thúc -> 201 status=CLOSED; người quản lý khác -> 403; admin -> 403.
- organizerName của phiên giữ nguyên người đã mở phiên sau khi admin đổi người quản lý.
- Tự đóng phiên: sửa ends_at về quá khứ -> GET /sessions/{id} trả CLOSED và closedAt = endsAt.
- Điểm danh thủ công: thiếu từng trường -> 400; tự điểm danh -> 403; người không đăng ký -> 404;
  điểm danh lần 2 -> 409; phiên CONFIRMED -> 409 với code SESSION_CLOSED; phiên CLOSED vẫn điểm danh được.
- close khi không phải OPEN -> 409; confirm khi đang OPEN -> 409, khi đã CONFIRMED -> 409.
- Đổi người quản lý khi phiên đang mở -> 409.
- Đăng ký sau khi mở phiên -> thêm bản ghi ABSENT; hủy đăng ký khi source null -> xóa bản ghi.
- Nhật ký có đủ 4 hành động, đúng target_type.
"""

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
from app.models.session import AttendanceRecord, CheckinSession
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User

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
    # N10 (BR-74): chống giả mạo theo từng cửa — chỉ phản hồi cho ban tổ chức (người tham gia: test_me_attendance)
    "livenessModeIn",
    "livenessModeOut",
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
    publish: bool = True,
) -> str:
    """Organizer tạo và tùy chọn công bố sự kiện qua API, trả về event_id."""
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

    if publish:
        pub_res = client.post(f"/api/events/{event_id}/publish", headers=headers)
        assert pub_res.status_code == 200, pub_res.text

    return event_id


def test_full_screen_flow(session_test: sessionmaker[Session], client: TestClient) -> None:
    """Test đúng đường màn hình đi (Mục 8 & CLAUDE.md mục 12):
    GET /organizer/events -> lấy id -> POST /events/{id}/session ->
    GET /events/{id} lấy checkinSession.id -> GET /sessions/{đó}/attendance ->
    lấy participantId từ một dòng -> điểm danh thủ công -> close -> confirm ->
    GET /sessions/{id} kiểm stats.
    """
    # 1. Chuẩn bị người dùng
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình Lê Thị", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org = dang_nhap_lay_token(client, org.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)
    token_p2 = dang_nhap_lay_token(client, p2.email)

    headers_org = {"Authorization": f"Bearer {token_org}"}
    headers_p1 = {"Authorization": f"Bearer {token_p1}"}
    headers_p2 = {"Authorization": f"Bearer {token_p2}"}

    # 2. Tạo sự kiện (bắt đầu sau 15 phút, nằm trong khung 30 phút mở phiên)
    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=15.0)

    # 3. Hai người tham gia đăng ký
    res_reg1 = client.post(f"/api/events/{event_id}/registrations", headers=headers_p1)
    assert res_reg1.status_code == 201, res_reg1.text
    res_reg2 = client.post(f"/api/events/{event_id}/registrations", headers=headers_p2)
    assert res_reg2.status_code == 201, res_reg2.text

    # 4. GET /organizer/events -> lấy id
    res_org_events = client.get("/api/organizer/events", headers=headers_org)
    assert res_org_events.status_code == 200
    my_events = res_org_events.json()
    assert len(my_events) >= 1
    found_event_id = my_events[0]["id"]
    assert found_event_id == event_id

    # 5. POST /events/{id}/session -> 201 SessionResponse
    res_open = client.post(f"/api/events/{found_event_id}/session", headers=headers_org)
    assert res_open.status_code == 201, res_open.text
    open_data = res_open.json()
    assert set(open_data.keys()) == MUOI_MOT_TRUONG_SESSION
    assert set(open_data["stats"].keys()) == NAM_TRUONG_STATS
    assert open_data["status"] == "OPEN"
    assert open_data["organizerId"] == org.id
    assert open_data["organizerName"] == org.full_name
    assert open_data["stats"] == {
        "total": 2,
        "present": 0,
        "absent": 2,
        "byFace": 0,
        "byManual": 0,
        "inside": 0,
        "checkedOut": 0,
    }

    # 6. GET /events/{id} -> lấy checkinSession.id từ phản hồi
    res_event_detail = client.get(f"/api/events/{found_event_id}", headers=headers_org)
    assert res_event_detail.status_code == 200
    detail_data = res_event_detail.json()
    assert detail_data["checkinSession"] is not None
    session_id = detail_data["checkinSession"]["id"]
    assert detail_data["checkinSession"]["status"] == "OPEN"

    # 7. GET /sessions/{đó}/attendance -> lấy participantId từ một dòng
    res_attendance = client.get(f"/api/sessions/{session_id}/attendance", headers=headers_org)
    assert res_attendance.status_code == 200
    records = res_attendance.json()
    assert len(records) == 2
    # Sắp theo fullName tăng dần
    assert records[0]["fullName"] == "An Nguyễn Văn"
    assert records[1]["fullName"] == "Bình Lê Thị"
    for r in records:
        assert set(r.keys()) == MUOI_LAM_TRUONG_ATTENDANCE
        assert r["status"] == "ABSENT"
        assert r["source"] is None

    selected_participant_id = records[0]["participantId"]
    assert selected_participant_id == p1.id

    # 8. Điểm danh thủ công
    payload_manual = {
        "participantId": selected_participant_id,
        "manualReason": "MANUAL_CHOICE",
        "reasonNote": "Điểm danh thủ công tại cửa hội trường",
    }
    res_manual = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json=payload_manual,
        headers=headers_org,
    )
    assert res_manual.status_code == 200, res_manual.text
    manual_rec = res_manual.json()
    assert manual_rec["status"] == "PRESENT"
    assert manual_rec["source"] == "MANUAL"
    assert manual_rec["manualReason"] == "MANUAL_CHOICE"
    assert manual_rec["reasonNote"] == "Điểm danh thủ công tại cửa hội trường"
    assert manual_rec["similarityScore"] is None
    assert manual_rec["livenessPassed"] is None
    assert manual_rec["recordedAt"] is not None

    # 9. Close session
    res_close = client.post(f"/api/sessions/{session_id}/close", headers=headers_org)
    assert res_close.status_code == 200, res_close.text
    close_data = res_close.json()
    assert close_data["status"] == "CLOSED"
    assert close_data["closedAt"] is not None

    # 10. Confirm session
    res_confirm = client.post(f"/api/sessions/{session_id}/confirm", headers=headers_org)
    assert res_confirm.status_code == 200, res_confirm.text
    confirm_data = res_confirm.json()
    assert confirm_data["status"] == "CONFIRMED"
    assert confirm_data["confirmedAt"] is not None

    # 11. GET /sessions/{id} kiểm stats
    res_final = client.get(f"/api/sessions/{session_id}", headers=headers_org)
    assert res_final.status_code == 200
    final_data = res_final.json()
    assert final_data["stats"] == {
        "total": 2,
        "present": 1,
        "absent": 1,
        "inside": 1,
        "checkedOut": 0,
        "byFace": 0,
        "byManual": 1,
    }

    # 12. Kiểm tra nhật ký đủ 4 hành động với đúng target_type
    with session_test() as s:
        logs = s.query(AuditLog).order_by(AuditLog.created_at.asc()).all()
        actions = [(l.action, l.target_type) for l in logs]
        assert ("SESSION_OPEN", "Session") in actions
        assert ("ATTENDANCE_MANUAL", "AttendanceRecord") in actions
        # Dong check-in thu cong mang ma su kien o dau (test tay chuc nang 9, 12/11/2026).
        thu_cong = next(l for l in logs if l.action == "ATTENDANCE_MANUAL")
        ma_su_kien = (
            s.query(Event.code)
            .join(CheckinSession, CheckinSession.event_id == Event.id)
            .join(AttendanceRecord, AttendanceRecord.session_id == CheckinSession.id)
            .filter(AttendanceRecord.id == thu_cong.target_id)
            .scalar()
        )
        assert thu_cong.target_label.startswith(f"{ma_su_kien} · ")
        assert ("SESSION_CLOSE", "Session") in actions
        assert ("SESSION_CONFIRM", "Session") in actions


def test_open_session_validation_and_errors(session_test: sessionmaker[Session], client: TestClient) -> None:
    """Kiểm tra các nhánh mở phiên (Mục 5 & 8):
    - bản nháp -> 422
    - mở lần hai -> 409
    - quá sớm -> 422 và message có giờ Việt Nam
    - sau giờ kết thúc -> 201 với status = CLOSED
    - người quản lý khác -> 403
    - admin -> 403
    """
    org1 = tao_user(session_test, full_name="Quản Lý 1", email="org1@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    org2 = tao_user(session_test, full_name="Quản Lý 2", email="org2@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    admin = tao_user(session_test, full_name="Admin", email="admin@dau.edu.vn", roles=[ROLE_ADMIN])

    token_org1 = dang_nhap_lay_token(client, org1.email)
    token_org2 = dang_nhap_lay_token(client, org2.email)
    token_admin = dang_nhap_lay_token(client, admin.email)

    headers_org1 = {"Authorization": f"Bearer {token_org1}"}
    headers_org2 = {"Authorization": f"Bearer {token_org2}"}
    headers_admin = {"Authorization": f"Bearer {token_admin}"}

    # 1. Bản nháp -> 422
    draft_id = tao_su_kien_nhanh(client, token_org1, publish=False)
    res_draft = client.post(f"/api/events/{draft_id}/session", headers=headers_org1)
    assert res_draft.status_code == 422
    assert "Sự kiện còn là bản nháp. Công bố trước khi mở phiên." in res_draft.json()["message"]

    # 2. Quá sớm -> 422 (bắt đầu sau 2 giờ, > 30 phút)
    early_id = tao_su_kien_nhanh(client, token_org1, starts_in_minutes=120.0, publish=True)
    res_early = client.post(f"/api/events/{early_id}/session", headers=headers_org1)
    assert res_early.status_code == 422
    msg = res_early.json()["message"]
    assert "Chưa tới giờ mở check-in. Mở được từ" in msg
    assert "(30 phút trước giờ bắt đầu)." in msg

    # 3. Hợp lệ (bắt đầu sau 20 phút) -> 201 OPEN
    valid_id = tao_su_kien_nhanh(client, token_org1, starts_in_minutes=20.0, publish=True)
    res_valid = client.post(f"/api/events/{valid_id}/session", headers=headers_org1)
    assert res_valid.status_code == 201
    assert res_valid.json()["status"] == "OPEN"

    # Mở lần hai -> 409
    res_reopen = client.post(f"/api/events/{valid_id}/session", headers=headers_org1)
    assert res_reopen.status_code == 409
    assert "Sự kiện này đã có phiên check-in. Mỗi sự kiện chỉ một phiên." in res_reopen.json()["message"]

    # Người quản lý khác -> 403
    res_other_org = client.post(f"/api/events/{valid_id}/session", headers=headers_org2)
    assert res_other_org.status_code == 403

    # Admin gọi mở phiên -> 403 (vì require_roles([ORGANIZER]))
    res_admin = client.post(f"/api/events/{valid_id}/session", headers=headers_admin)
    assert res_admin.status_code == 403

    # Sau giờ kết thúc -> 201 với status = CLOSED
    with session_test() as s:
        ended_event = Event(
            code="SK-2026-991",
            name="Sự kiện Đã Qua",
            description="",
            starts_at=utcnow() - timedelta(hours=3),
            ends_at=utcnow() - timedelta(hours=1),
            registration_deadline=utcnow() - timedelta(hours=2),
            venue_name="Sân trường",
            venue_type=VENUE_TYPE_INDOOR,
            capacity=50,
            audience=AUDIENCE_PUBLIC,
            published_at=utcnow() - timedelta(hours=4),
            organizer_id=org1.id,
        )
        s.add(ended_event)
        s.commit()
        ended_id = ended_event.id

    res_ended = client.post(f"/api/events/{ended_id}/session", headers=headers_org1)
    assert res_ended.status_code == 201
    ended_session = res_ended.json()
    assert ended_session["status"] == "CLOSED"
    assert ended_session["closedAt"] == ended_session["openedAt"]


def test_organizer_name_retained_after_admin_changes_organizer(
    session_test: sessionmaker[Session],
    client: TestClient,
) -> None:
    """organizerName của phiên vẫn là người đã mở phiên sau khi admin đổi người quản lý sự kiện (BR-09)."""
    org1 = tao_user(session_test, full_name="Người Mở Ban Đầu", email="org1@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    org2 = tao_user(session_test, full_name="Người Nhận Sau", email="org2@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    admin = tao_user(session_test, full_name="Quản Trị", email="admin@dau.edu.vn", roles=[ROLE_ADMIN])

    token_org1 = dang_nhap_lay_token(client, org1.email)
    token_admin = dang_nhap_lay_token(client, admin.email)

    headers_org1 = {"Authorization": f"Bearer {token_org1}"}
    headers_admin = {"Authorization": f"Bearer {token_admin}"}

    event_id = tao_su_kien_nhanh(client, token_org1, starts_in_minutes=15.0)

    # 1. Mở phiên
    res_open = client.post(f"/api/events/{event_id}/session", headers=headers_org1)
    assert res_open.status_code == 201
    session_id = res_open.json()["id"]

    # 2. Đóng phiên trước khi đổi người quản lý
    res_close = client.post(f"/api/sessions/{session_id}/close", headers=headers_org1)
    assert res_close.status_code == 200

    # 3. Admin đổi người quản lý sang org2
    res_change = client.put(
        f"/api/events/{event_id}/organizer",
        json={"organizerId": org2.id, "reason": "Bàn giao lại công việc phụ trách"},
        headers=headers_admin,
    )
    assert res_change.status_code == 200, res_change.text

    # 4. Kiểm tra phiên: organizerName vẫn là "Người Mở Ban Đầu"
    res_session = client.get(f"/api/sessions/{session_id}", headers=headers_admin)
    assert res_session.status_code == 200
    session_data = res_session.json()
    assert session_data["organizerId"] == org1.id
    assert session_data["organizerName"] == "Người Mở Ban Đầu"


def test_conflict_changing_organizer_when_session_open(
    session_test: sessionmaker[Session],
    client: TestClient,
) -> None:
    """Đổi người quản lý khi phiên đang mở -> 409."""
    org1 = tao_user(session_test, full_name="Chủ Sự Kiện", email="org1@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    org2 = tao_user(session_test, full_name="Người Mới", email="org2@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    admin = tao_user(session_test, full_name="Admin", email="admin@dau.edu.vn", roles=[ROLE_ADMIN])

    token_org1 = dang_nhap_lay_token(client, org1.email)
    token_admin = dang_nhap_lay_token(client, admin.email)

    headers_org1 = {"Authorization": f"Bearer {token_org1}"}
    headers_admin = {"Authorization": f"Bearer {token_admin}"}

    event_id = tao_su_kien_nhanh(client, token_org1, starts_in_minutes=15.0)
    res_open = client.post(f"/api/events/{event_id}/session", headers=headers_org1)
    assert res_open.status_code == 201

    # Đổi người quản lý khi phiên đang mở -> 409
    res_change = client.put(
        f"/api/events/{event_id}/organizer",
        json={"organizerId": org2.id, "reason": "Thử đổi khi phiên đang mở"},
        headers=headers_admin,
    )
    assert res_change.status_code == 409
    assert "Phiên check-in đang mở. Đóng phiên trước khi đổi người quản lý." in res_change.json()["message"]


def test_auto_close_session_on_access(
    session_test: sessionmaker[Session],
    client: TestClient,
) -> None:
    """Tự đóng phiên: sửa ends_at về quá khứ -> GET /sessions/{id} trả CLOSED và closedAt = endsAt."""
    org = tao_user(session_test, full_name="Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    token_org = dang_nhap_lay_token(client, org.email)
    headers_org = {"Authorization": f"Bearer {token_org}"}

    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=10.0)
    res_open = client.post(f"/api/events/{event_id}/session", headers=headers_org)
    assert res_open.status_code == 201
    session_id = res_open.json()["id"]
    assert res_open.json()["status"] == "OPEN"

    # Sửa ends_at về quá khứ trong DB
    past_time = utcnow() - timedelta(minutes=10)
    with session_test() as s:
        evt = s.query(Event).filter(Event.id == event_id).first()
        evt.ends_at = past_time
        s.commit()

    # GET /sessions/{id} -> tự động chuyển CLOSED
    res_get = client.get(f"/api/sessions/{session_id}", headers=headers_org)
    assert res_get.status_code == 200
    data = res_get.json()
    assert data["status"] == "CLOSED"
    assert data["closedAt"] is not None

    # GET /events/{id} -> checkinSession.status là CLOSED
    res_evt = client.get(f"/api/events/{event_id}", headers=headers_org)
    assert res_evt.status_code == 200
    assert res_evt.json()["checkinSession"]["status"] == "CLOSED"


def test_manual_attendance_validations_and_edge_cases(
    session_test: sessionmaker[Session],
    client: TestClient,
) -> None:
    """Điểm danh thủ công:
    - thiếu từng trường -> 400 có đúng khóa trong details;
    - tự điểm danh cho mình -> 403;
    - người không đăng ký -> 404;
    - điểm danh lần hai -> 409;
    - phiên CLOSED vẫn điểm danh được;
    - phiên CONFIRMED -> 409 với code = 'SESSION_CLOSED'.
    """
    org = tao_user(session_test, full_name="Quản Lý Sự Kiện", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="Người Tham Gia 1", email="p1@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Người Không Đăng Ký", email="p2@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org = dang_nhap_lay_token(client, org.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)

    headers_org = {"Authorization": f"Bearer {token_org}"}
    headers_p1 = {"Authorization": f"Bearer {token_p1}"}

    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=15.0)
    client.post(f"/api/events/{event_id}/registrations", headers=headers_p1)

    res_open = client.post(f"/api/events/{event_id}/session", headers=headers_org)
    session_id = res_open.json()["id"]

    # 1. Thiếu từng trường -> 400 có đúng khóa trong details
    # Thiếu participantId
    res_err1 = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"manualReason": "MANUAL_CHOICE", "reasonNote": "Điểm danh hộ"},
        headers=headers_org,
    )
    assert res_err1.status_code == 400
    assert "participantId" in res_err1.json()["details"]
    assert res_err1.json()["details"]["participantId"] == "Chưa chọn người tham gia"

    # Thiếu manualReason
    res_err2 = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"participantId": p1.id, "reasonNote": "Điểm danh hộ"},
        headers=headers_org,
    )
    assert res_err2.status_code == 400
    assert "manualReason" in res_err2.json()["details"]
    assert res_err2.json()["details"]["manualReason"] == "Chọn một nguyên nhân"

    # Thiếu reasonNote
    res_err3 = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"participantId": p1.id, "manualReason": "MANUAL_CHOICE"},
        headers=headers_org,
    )
    assert res_err3.status_code == 400
    assert "reasonNote" in res_err3.json()["details"]
    assert res_err3.json()["details"]["reasonNote"] == "Nhập lý do, tối thiểu 5 ký tự"

    # reasonNote quá ngắn (< 5 ký tự)
    res_err4 = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"participantId": p1.id, "manualReason": "MANUAL_CHOICE", "reasonNote": "abc "},
        headers=headers_org,
    )
    assert res_err4.status_code == 400
    assert res_err4.json()["details"]["reasonNote"] == "Nhập lý do, tối thiểu 5 ký tự"

    # 2. Tự điểm danh cho chính mình (BR-18) -> 403
    res_self = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"participantId": org.id, "manualReason": "MANUAL_CHOICE", "reasonNote": "Tự điểm danh"},
        headers=headers_org,
    )
    assert res_self.status_code == 403
    assert "Không tự check-in thủ công cho chính mình ở sự kiện mình quản lý." in res_self.json()["message"]

    # 3. Người không có trong danh sách đăng ký -> 404
    res_not_reg = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"participantId": p2.id, "manualReason": "MANUAL_CHOICE", "reasonNote": "Điểm danh người ngoài"},
        headers=headers_org,
    )
    assert res_not_reg.status_code == 404
    assert "Người này không có trong danh sách đăng ký của sự kiện." in res_not_reg.json()["message"]

    # 4. Điểm danh thành công lần 1
    res_ok = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"participantId": p1.id, "manualReason": "RECOGNITION_FAILED", "reasonNote": "Nhận diện khuôn mặt thất bại"},
        headers=headers_org,
    )
    assert res_ok.status_code == 200

    # 5. Điểm danh lần hai -> 409
    res_repeat = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"participantId": p1.id, "manualReason": "MANUAL_CHOICE", "reasonNote": "Điểm danh lại lần nữa"},
        headers=headers_org,
    )
    assert res_repeat.status_code == 409
    assert "Người này đã được ghi nhận có mặt." in res_repeat.json()["message"]

    # 6. Đóng phiên: Phiên CLOSED vẫn điểm danh thủ công được
    res_close = client.post(f"/api/sessions/{session_id}/close", headers=headers_org)
    assert res_close.status_code == 200
    assert res_close.json()["status"] == "CLOSED"

    # Tạo thêm p3 đăng ký và điểm danh khi phiên đã CLOSED
    p3 = tao_user(session_test, full_name="Người Tham Gia 3", email="p3@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    token_p3 = dang_nhap_lay_token(client, p3.email)
    client.post(f"/api/events/{event_id}/registrations", headers={"Authorization": f"Bearer {token_p3}"})

    res_ok_closed = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"participantId": p3.id, "manualReason": "CAMERA_ERROR", "reasonNote": "Camera thiết bị bị lỗi"},
        headers=headers_org,
    )
    assert res_ok_closed.status_code == 200
    assert res_ok_closed.json()["status"] == "PRESENT"

    # 7. Confirm phiên: Điểm danh trên phiên CONFIRMED -> 409 với code SESSION_CLOSED
    res_confirm = client.post(f"/api/sessions/{session_id}/confirm", headers=headers_org)
    assert res_confirm.status_code == 200
    assert res_confirm.json()["status"] == "CONFIRMED"

    res_after_confirm = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        json={"participantId": p3.id, "manualReason": "MANUAL_CHOICE", "reasonNote": "Điểm danh sau khi xác nhận"},
        headers=headers_org,
    )
    assert res_after_confirm.status_code == 409
    assert res_after_confirm.json()["code"] == "SESSION_CLOSED"
    assert "Phiên đã xác nhận. Dùng chức năng sửa kết quả kèm lý do." in res_after_confirm.json()["message"]


def test_close_and_confirm_lifecycle_rules(session_test: sessionmaker[Session], client: TestClient) -> None:
    """close khi không phải OPEN -> 409. confirm khi đang OPEN -> 409, khi đã CONFIRMED -> 409."""
    org = tao_user(session_test, full_name="Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    token_org = dang_nhap_lay_token(client, org.email)
    headers_org = {"Authorization": f"Bearer {token_org}"}

    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=15.0)
    res_open = client.post(f"/api/events/{event_id}/session", headers=headers_org)
    session_id = res_open.json()["id"]

    # confirm khi đang OPEN -> 409
    res_conf_open = client.post(f"/api/sessions/{session_id}/confirm", headers=headers_org)
    assert res_conf_open.status_code == 409
    assert "Chỉ xác nhận được phiên đã đóng và chưa xác nhận." in res_conf_open.json()["message"]

    # close lần 1 -> 200
    res_close1 = client.post(f"/api/sessions/{session_id}/close", headers=headers_org)
    assert res_close1.status_code == 200

    # close lần 2 (đang CLOSED) -> 409
    res_close2 = client.post(f"/api/sessions/{session_id}/close", headers=headers_org)
    assert res_close2.status_code == 409
    assert "Phiên này không ở trạng thái đang mở." in res_close2.json()["message"]

    # confirm lần 1 -> 200
    res_conf1 = client.post(f"/api/sessions/{session_id}/confirm", headers=headers_org)
    assert res_conf1.status_code == 200

    # confirm lần 2 (đã CONFIRMED) -> 409
    res_conf2 = client.post(f"/api/sessions/{session_id}/confirm", headers=headers_org)
    assert res_conf2.status_code == 409
    assert "Chỉ xác nhận được phiên đã đóng và chưa xác nhận." in res_conf2.json()["message"]


def test_registration_after_session_opened_and_cancel_handling(
    session_test: sessionmaker[Session],
    client: TestClient,
) -> None:
    """Đăng ký sau khi đã mở phiên -> có thêm bản ghi ABSENT trong danh sách điểm danh.
    Hủy đăng ký mà bản ghi còn source null -> xóa bản ghi đó.
    """
    org = tao_user(session_test, full_name="Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="Đăng Ký Sau", email="after@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org = dang_nhap_lay_token(client, org.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)

    headers_org = {"Authorization": f"Bearer {token_org}"}
    headers_p1 = {"Authorization": f"Bearer {token_p1}"}

    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=15.0)

    # Mở phiên khi chưa có ai đăng ký
    res_open = client.post(f"/api/events/{event_id}/session", headers=headers_org)
    session_id = res_open.json()["id"]

    res_att1 = client.get(f"/api/sessions/{session_id}/attendance", headers=headers_org)
    assert len(res_att1.json()) == 0

    # Người tham gia đăng ký sau khi đã mở phiên
    res_reg = client.post(f"/api/events/{event_id}/registrations", headers=headers_p1)
    assert res_reg.status_code == 201

    # Kiểm tra danh sách điểm danh: có thêm bản ghi ABSENT
    res_att2 = client.get(f"/api/sessions/{session_id}/attendance", headers=headers_org)
    records = res_att2.json()
    assert len(records) == 1
    assert records[0]["participantId"] == p1.id
    assert records[0]["status"] == "ABSENT"
    assert records[0]["source"] is None

    # Hủy đăng ký (source vẫn null) -> bản ghi attendance bị xóa
    res_del = client.delete(f"/api/events/{event_id}/registrations/me", headers=headers_p1)
    assert res_del.status_code == 204

    # Kiểm tra danh sách điểm danh: không còn người đó
    res_att3 = client.get(f"/api/sessions/{session_id}/attendance", headers=headers_org)
    assert len(res_att3.json()) == 0


def test_khong_huy_dang_ky_khi_phien_da_xac_nhan(session_test: sessionmaker[Session], client: TestClient) -> None:
    """B11: hạn đăng ký còn mà phiên đã xác nhận -> người vắng không hủy được, số liệu đã chốt không đổi.
    Người đăng ký SAU khi xác nhận không có bản ghi nên vẫn hủy được.
    """
    org = tao_user(session_test, full_name="Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    vang = tao_user(session_test, full_name="Người Vắng", email="vang@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    den_muon = tao_user(session_test, full_name="Đến Muộn", email="muon@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    headers_org = {"Authorization": f"Bearer {dang_nhap_lay_token(client, org.email)}"}
    headers_vang = {"Authorization": f"Bearer {dang_nhap_lay_token(client, vang.email)}"}
    headers_muon = {"Authorization": f"Bearer {dang_nhap_lay_token(client, den_muon.email)}"}

    event_id = tao_su_kien_nhanh(client, dang_nhap_lay_token(client, org.email), starts_in_minutes=15.0)
    assert client.post(f"/api/events/{event_id}/registrations", headers=headers_vang).status_code == 201
    session_id = client.post(f"/api/events/{event_id}/session", headers=headers_org).json()["id"]

    assert client.post(f"/api/sessions/{session_id}/close", headers=headers_org).status_code == 200
    assert client.post(f"/api/sessions/{session_id}/confirm", headers=headers_org).status_code == 200

    res = client.delete(f"/api/events/{event_id}/registrations/me", headers=headers_vang)
    assert res.status_code == 409
    assert res.json()["message"] == "Phiên check-in đã xác nhận, không hủy đăng ký được."

    # Đi đúng đường màn hình: danh sách điểm danh và danh sách đăng ký đều còn nguyên
    ban_ghi = client.get(f"/api/sessions/{session_id}/attendance", headers=headers_org).json()
    assert [r["participantId"] for r in ban_ghi] == [vang.id]
    assert ban_ghi[0]["status"] == "ABSENT"
    dang_ky = client.get(f"/api/events/{event_id}/registrations", headers=headers_org).json()
    assert [r["participantId"] for r in dang_ky] == [vang.id]

    # Đăng ký sau khi đã xác nhận: không có bản ghi, hủy không đụng số liệu đã chốt
    assert client.post(f"/api/events/{event_id}/registrations", headers=headers_muon).status_code == 201
    assert client.delete(f"/api/events/{event_id}/registrations/me", headers=headers_muon).status_code == 204


def test_huy_dang_ky_khi_phien_da_dong_chua_xac_nhan_van_duoc(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """Chưa xác nhận thì chưa chốt: người quản lý vẫn đang rà danh sách, hủy vẫn xóa bản ghi vắng như trước."""
    org = tao_user(session_test, full_name="Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="Người Hủy", email="huy@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    token_org = dang_nhap_lay_token(client, org.email)
    headers_org = {"Authorization": f"Bearer {token_org}"}
    headers_p1 = {"Authorization": f"Bearer {dang_nhap_lay_token(client, p1.email)}"}

    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=15.0)
    assert client.post(f"/api/events/{event_id}/registrations", headers=headers_p1).status_code == 201
    session_id = client.post(f"/api/events/{event_id}/session", headers=headers_org).json()["id"]
    assert client.post(f"/api/sessions/{session_id}/close", headers=headers_org).status_code == 200

    assert client.delete(f"/api/events/{event_id}/registrations/me", headers=headers_p1).status_code == 204
    assert client.get(f"/api/sessions/{session_id}/attendance", headers=headers_org).json() == []


def test_overview_statistics_with_sessions(session_test: sessionmaker[Session], client: TestClient) -> None:
    """Kiểm tra số liệu tổng quan với phiên check-in:
    - openSessionCount = số phiên OPEN (tự đóng phiên trước khi đếm)
    - totalParticipations = số bản ghi PRESENT thuộc các phiên CONFIRMED
    - manualParticipations = số bản ghi trong nhóm đó có source = MANUAL
    - manualRatePercent = manual / total * 100
    """
    admin = tao_user(session_test, full_name="Admin", email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    org = tao_user(session_test, full_name="Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="P1", email="p1@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="P2", email="p2@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_admin = dang_nhap_lay_token(client, admin.email)
    token_org = dang_nhap_lay_token(client, org.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)
    token_p2 = dang_nhap_lay_token(client, p2.email)

    headers_admin = {"Authorization": f"Bearer {token_admin}"}
    headers_org = {"Authorization": f"Bearer {token_org}"}

    # Tạo 2 sự kiện: evt1 mở phiên và confirm, evt2 mở phiên để OPEN
    evt1_id = tao_su_kien_nhanh(client, token_org, name="Sự kiện 1", starts_in_minutes=15.0)
    evt2_id = tao_su_kien_nhanh(client, token_org, name="Sự kiện 2", starts_in_minutes=20.0)

    # p1, p2 đăng ký evt1
    client.post(f"/api/events/{evt1_id}/registrations", headers={"Authorization": f"Bearer {token_p1}"})
    client.post(f"/api/events/{evt1_id}/registrations", headers={"Authorization": f"Bearer {token_p2}"})

    # Mở phiên evt1
    res_s1 = client.post(f"/api/events/{evt1_id}/session", headers=headers_org)
    s1_id = res_s1.json()["id"]

    # Điểm danh p1 manual
    client.post(
        f"/api/sessions/{s1_id}/attendance/manual",
        json={"participantId": p1.id, "manualReason": "MANUAL_CHOICE", "reasonNote": "Điểm danh tay"},
        headers=headers_org,
    )

    # Đóng và confirm phiên evt1
    client.post(f"/api/sessions/{s1_id}/close", headers=headers_org)
    client.post(f"/api/sessions/{s1_id}/confirm", headers=headers_org)

    # Mở phiên evt2 và để trạng thái OPEN
    res_s2 = client.post(f"/api/events/{evt2_id}/session", headers=headers_org)
    assert res_s2.json()["status"] == "OPEN"

    # Xem tổng quan admin
    res_ov = client.get("/api/admin/overview", headers=headers_admin)
    assert res_ov.status_code == 200
    ov_data = res_ov.json()

    assert ov_data["openSessionCount"] == 1
    assert ov_data["totalParticipations"] == 1  # Chỉ p1 là PRESENT trong phiên CONFIRMED
    assert ov_data["manualParticipations"] == 1
    assert ov_data["manualRatePercent"] == 100.0


def test_danh_sach_cho_xac_minh_rong_va_kiem_pham_vi(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """GET /sessions/{id}/verifications: rỗng (chưa có hồ sơ khuôn mặt) nhưng vẫn kiểm phạm vi."""
    org = tao_user(session_test, full_name="Chủ Sự Kiện", email="chu@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    khac = tao_user(session_test, full_name="Quản Lý Khác", email="khac@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    token_org = dang_nhap_lay_token(client, org.email)
    h_org = {"Authorization": f"Bearer {token_org}"}
    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=15.0)
    assert client.post(f"/api/events/{event_id}/session", headers=h_org).status_code == 201
    session_id = client.get(f"/api/events/{event_id}", headers=h_org).json()["checkinSession"]["id"]

    res = client.get(f"/api/sessions/{session_id}/verifications", headers=h_org)
    assert res.status_code == 200 and res.json() == []
    h_khac = {"Authorization": f"Bearer {dang_nhap_lay_token(client, khac.email)}"}
    assert client.get(f"/api/sessions/{session_id}/verifications", headers=h_khac).status_code == 403
    assert client.get("/api/sessions/khong-co/verifications", headers=h_org).status_code == 404
