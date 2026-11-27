"""Kiểm thử Chức năng 9 — Sửa kết quả sau khi xác nhận, lịch sử sửa (BR-18, BR-19).

Bao gồm:
- Test đi đúng đường màn hình đi: xác nhận phiên -> GET /sessions/{id}/attendance ->
  lấy id của một dòng từ phản hồi -> PATCH /attendance/{id} -> GET /attendance/{id}/changes
  bằng chính id đó -> thấy các dòng lịch sử.
- Test TEST-01 (bắt buộc): sau khi sửa, gọi GET /audit-logs?action=ATTENDANCE_UPDATE ->
  lấy targetId từ phản hồi -> GET /attendance/{targetId}/changes phải trả 200 và đúng lịch sử.
- Đủ 9 trường của AttendanceChange. Bản ghi trả về có hasCorrections = true.
- Phiên OPEN và phiên CLOSED -> 409.
- Tự sửa bản ghi của mình -> 403. Người quản lý khác -> 403. Admin gọi PATCH -> 403; admin gọi GET lịch sử -> 200.
- Thiếu lý do -> 422; lý do 4 ký tự -> 422; lý do 301 ký tự -> 400 details.reason.
- Vắng -> Có mặt (chưa có nguồn): thiếu manualReason -> 400; đủ -> 200, có 3 dòng lịch sử cùng changedAt, bản ghi thành MANUAL.
- Có mặt -> Vắng với bản ghi MANUAL: gửi kèm faceCorrectionKind -> 400; không gửi -> 200, source vẫn là MANUAL.
- Có mặt -> Vắng với bản ghi FACE: tạo bản ghi FACE trực tiếp trong DB; thiếu faceCorrectionKind -> 400; đủ -> 200, dòng status mang đúng loại.
- Gửi status trùng trạng thái hiện tại -> 400 "Chưa thay đổi trường nào."
- Bị từ chối thì bản ghi không đổi (so sánh mọi trường) và không có dòng lịch sử nào.
- Trigger: UPDATE attendance_changes trực tiếp bằng SQL -> lỗi.
- Thống kê phiên (GET /sessions/{id}) phản ánh đúng sau khi sửa.
"""

from datetime import timedelta
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import hash_password
from app.core.time import utcnow
from app.models.event import AUDIENCE_PUBLIC, VENUE_TYPE_INDOOR, Event
from app.models.session import (
    AttendanceChange,
    AttendanceRecord,
    CheckinSession,
    FACE_CORRECTION_LEFT_AFTER_CHECKIN,
    FACE_CORRECTION_MISIDENTIFIED,
    MANUAL_REASON_CAMERA_ERROR,
    MANUAL_REASON_RECOGNITION_FAILED,
)
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User

CHIN_TRUONG_ATTENDANCE_CHANGE = {
    "id",
    "recordId",
    "field",
    "oldValue",
    "newValue",
    "reason",
    "faceCorrectionKind",
    "changedByName",
    "changedAt",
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
            s.execute(
                text("TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, face_verifications, face_consents, face_profiles, attendance_changes, attendance_records, checkin_sessions, registrations, events CASCADE")
            )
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
    """Organizer tạo và công bố sự kiện qua API, trả về event_id."""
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


def tao_phien_confirmed(
    session_test: sessionmaker[Session],
    client: TestClient,
    org: User,
    p1: User,
    p2: User,
) -> tuple[str, str, str, str, str]:
    """Helper tạo phiên đã CONFIRMED và trả về:
    (token_org, event_id, session_id, p1_record_id, p2_record_id)
    Trong đó p1 là vắng (source null), p2 đã được điểm danh thủ công (source MANUAL).
    """
    token_org = dang_nhap_lay_token(client, org.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)
    token_p2 = dang_nhap_lay_token(client, p2.email)

    headers_org = {"Authorization": f"Bearer {token_org}"}
    headers_p1 = {"Authorization": f"Bearer {token_p1}"}
    headers_p2 = {"Authorization": f"Bearer {token_p2}"}

    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=15.0)

    # Đăng ký
    res_reg1 = client.post(f"/api/events/{event_id}/registrations", headers=headers_p1)
    assert res_reg1.status_code == 201, res_reg1.text
    res_reg2 = client.post(f"/api/events/{event_id}/registrations", headers=headers_p2)
    assert res_reg2.status_code == 201, res_reg2.text

    # Mở phiên
    res_session = client.post(f"/api/events/{event_id}/session", headers=headers_org)
    assert res_session.status_code == 201, res_session.text
    session_id = res_session.json()["id"]

    # Điểm danh thủ công cho p2
    res_manual = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        headers=headers_org,
        json={
            "participantId": p2.id,
            "manualReason": MANUAL_REASON_CAMERA_ERROR,
            "reasonNote": "Điểm danh hộ do camera hỏng",
        },
    )
    assert res_manual.status_code == 200, res_manual.text

    # Đóng phiên
    res_close = client.post(f"/api/sessions/{session_id}/close", headers=headers_org)
    assert res_close.status_code == 200, res_close.text

    # Xác nhận danh sách
    res_confirm = client.post(f"/api/sessions/{session_id}/confirm", headers=headers_org)
    assert res_confirm.status_code == 200, res_confirm.text

    # Lấy id bản ghi của p1 và p2
    res_att = client.get(f"/api/sessions/{session_id}/attendance", headers=headers_org)
    assert res_att.status_code == 200, res_att.text
    items = res_att.json()

    p1_record_id = next(it["id"] for it in items if it["participantId"] == p1.id)
    p2_record_id = next(it["id"] for it in items if it["participantId"] == p2.id)

    return token_org, event_id, session_id, p1_record_id, p2_record_id


def test_full_screen_flow(session_test: sessionmaker[Session], client: TestClient) -> None:
    """Test đúng đường màn hình đi (Mục 5 & CLAUDE.md mục 12):
    xác nhận phiên -> GET /sessions/{id}/attendance -> lấy id của một dòng từ phản hồi ->
    PATCH /attendance/{id} -> GET /attendance/{id}/changes bằng chính id đó -> thấy dòng status.
    Đủ 9 trường của AttendanceChange. Bản ghi trả về có hasCorrections = true.
    """
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình Lê Thị", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org, event_id, session_id, p1_record_id, p2_record_id = tao_phien_confirmed(
        session_test, client, org, p1, p2
    )
    headers_org = {"Authorization": f"Bearer {token_org}"}

    # 1. GET /sessions/{id}/attendance lấy id của một dòng
    res_att = client.get(f"/api/sessions/{session_id}/attendance", headers=headers_org)
    assert res_att.status_code == 200
    row_p1 = next(r for r in res_att.json() if r["id"] == p1_record_id)
    assert row_p1["status"] == "ABSENT"
    assert row_p1["hasCorrections"] is False

    # 2. PATCH /attendance/{p1_record_id} sửa Vắng -> Có mặt
    patch_payload = {
        "status": "PRESENT",
        "manualReason": MANUAL_REASON_CAMERA_ERROR,
        "reason": "Bổ sung điểm danh sau xác nhận do sinh viên có mặt nhưng máy lag",
    }
    res_patch = client.patch(f"/api/attendance/{p1_record_id}", headers=headers_org, json=patch_payload)
    assert res_patch.status_code == 200, res_patch.text

    rec_data = res_patch.json()
    assert set(rec_data.keys()) == MUOI_LAM_TRUONG_ATTENDANCE
    assert rec_data["id"] == p1_record_id
    assert rec_data["status"] == "PRESENT"
    assert rec_data["source"] == "MANUAL"
    assert rec_data["manualReason"] == MANUAL_REASON_CAMERA_ERROR
    assert rec_data["reasonNote"] == patch_payload["reason"]
    assert rec_data["hasCorrections"] is True

    # 3. GET /attendance/{p1_record_id}/changes bằng chính id đó
    res_changes = client.get(f"/api/attendance/{p1_record_id}/changes", headers=headers_org)
    assert res_changes.status_code == 200, res_changes.text
    changes = res_changes.json()
    assert isinstance(changes, list)
    assert len(changes) == 3  # status, source, manualReason

    fields = [c["field"] for c in changes]
    assert set(fields) == {"status", "source", "manualReason"}

    for c in changes:
        assert set(c.keys()) == CHIN_TRUONG_ATTENDANCE_CHANGE
        assert c["recordId"] == p1_record_id
        assert c["changedByName"] == org.full_name
        assert c["reason"] == patch_payload["reason"]
        # Mọi dòng cùng chung một mốc changedAt
        assert c["changedAt"] == changes[0]["changedAt"]

    # Kiểm tra chi tiết dòng status
    chg_status = next(c for c in changes if c["field"] == "status")
    assert chg_status["oldValue"] == "ABSENT"
    assert chg_status["newValue"] == "PRESENT"
    assert chg_status["faceCorrectionKind"] is None


def test_test_01_audit_log_target_id(session_test: sessionmaker[Session], client: TestClient) -> None:
    """Test bắt buộc TEST-01 (Mục 5 & TODO.md):
    Sau khi sửa, gọi GET /audit-logs?action=ATTENDANCE_UPDATE -> lấy targetId từ phản hồi ->
    GET /attendance/{targetId}/changes phải trả 200 và đúng lịch sử.
    Màn Audit Log đi đúng con đường này. Nếu targetId ghi nhầm thành id người dùng thì test này bắt được.
    """
    admin = tao_user(session_test, full_name="Admin DAU", email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình Lê Thị", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_admin = dang_nhap_lay_token(client, admin.email)
    token_org, event_id, session_id, p1_record_id, p2_record_id = tao_phien_confirmed(
        session_test, client, org, p1, p2
    )

    headers_org = {"Authorization": f"Bearer {token_org}"}
    headers_admin = {"Authorization": f"Bearer {token_admin}"}

    # Sửa kết quả của p1
    reason_str = "Sửa có mặt theo yêu cầu ban tổ chức"
    res_patch = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers_org,
        json={
            "status": "PRESENT",
            "manualReason": MANUAL_REASON_RECOGNITION_FAILED,
            "reason": reason_str,
        },
    )
    assert res_patch.status_code == 200, res_patch.text

    # Gọi GET /audit-logs?action=ATTENDANCE_UPDATE bằng admin
    res_audit = client.get("/api/audit-logs?action=ATTENDANCE_UPDATE", headers=headers_admin)
    assert res_audit.status_code == 200, res_audit.text
    audit_data = res_audit.json()
    assert audit_data["total"] >= 1
    log_item = audit_data["items"][0]

    assert log_item["action"] == "ATTENDANCE_UPDATE"
    assert log_item["targetType"] == "AttendanceRecord"
    assert log_item["targetId"] == p1_record_id  # ĐÚNG LÀ id bản ghi, KHÔNG PHẢI p1.id
    assert log_item["targetId"] != p1.id
    # Ma su kien dung dau: nhieu su kien chay cung luc van biet dong nhat ky thuoc su kien nao.
    with session_test() as s:
        ma_su_kien = (
            s.query(Event.code)
            .join(CheckinSession, CheckinSession.event_id == Event.id)
            .join(AttendanceRecord, AttendanceRecord.session_id == CheckinSession.id)
            .filter(AttendanceRecord.id == p1_record_id)
            .scalar()
        )
    assert log_item["targetLabel"] == f"{ma_su_kien} · {p1.full_name} · {p1.organization}"
    assert log_item["reason"] == reason_str

    # Lấy targetId từ phản hồi gọi GET /attendance/{targetId}/changes
    target_id = log_item["targetId"]
    res_changes = client.get(f"/api/attendance/{target_id}/changes", headers=headers_admin)
    assert res_changes.status_code == 200, res_changes.text
    changes = res_changes.json()
    assert len(changes) == 3
    assert changes[0]["recordId"] == p1_record_id


def test_patch_session_open_or_closed_forbidden(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """Phiên OPEN và phiên CLOSED -> 409 ConflictException."""
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org = dang_nhap_lay_token(client, org.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)
    headers_org = {"Authorization": f"Bearer {token_org}"}
    headers_p1 = {"Authorization": f"Bearer {token_p1}"}

    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=15.0)
    client.post(f"/api/events/{event_id}/registrations", headers=headers_p1)

    # 1. Khi phiên đang OPEN
    res_open = client.post(f"/api/events/{event_id}/session", headers=headers_org)
    assert res_open.status_code == 201
    session_id = res_open.json()["id"]

    res_att = client.get(f"/api/sessions/{session_id}/attendance", headers=headers_org)
    rec_id = res_att.json()[0]["id"]

    res_patch_open = client.patch(
        f"/api/attendance/{rec_id}",
        headers=headers_org,
        json={"status": "PRESENT", "manualReason": MANUAL_REASON_CAMERA_ERROR, "reason": "Sửa khi đang mở"},
    )
    assert res_patch_open.status_code == 409, res_patch_open.text
    assert "Chỉ sửa kết quả sau khi đã xác nhận danh sách" in res_patch_open.json()["message"]

    # 2. Khi phiên đã CLOSED nhưng chưa CONFIRMED
    client.post(f"/api/sessions/{session_id}/close", headers=headers_org)

    res_patch_closed = client.patch(
        f"/api/attendance/{rec_id}",
        headers=headers_org,
        json={"status": "PRESENT", "manualReason": MANUAL_REASON_CAMERA_ERROR, "reason": "Sửa khi đang đóng"},
    )
    assert res_patch_closed.status_code == 409, res_patch_closed.text
    assert "Chỉ sửa kết quả sau khi đã xác nhận danh sách" in res_patch_closed.json()["message"]


def test_permission_and_br18_self_edit_forbidden(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """Quy tắc phân quyền và BR-18:
    - Tự sửa bản ghi của chính mình (BR-18) -> 403.
    - Người quản lý khác -> 403.
    - Admin gọi PATCH -> 403 (bị require_roles([ORGANIZER]) chặn).
    - Admin gọi GET /changes -> 200.
    """
    admin = tao_user(session_test, full_name="Admin DAU", email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    other_org = tao_user(session_test, full_name="Lê Quản Lý Khác", email="other_org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_admin = dang_nhap_lay_token(client, admin.email)
    token_org = dang_nhap_lay_token(client, org.email)
    token_other_org = dang_nhap_lay_token(client, other_org.email)
    token_p1 = dang_nhap_lay_token(client, p1.email)

    headers_admin = {"Authorization": f"Bearer {token_admin}"}
    headers_org = {"Authorization": f"Bearer {token_org}"}
    headers_other_org = {"Authorization": f"Bearer {token_other_org}"}

    event_id = tao_su_kien_nhanh(client, token_org, starts_in_minutes=15.0)

    # Cả org và p1 đều đăng ký sự kiện này
    client.post(f"/api/events/{event_id}/registrations", headers=headers_org)
    client.post(f"/api/events/{event_id}/registrations", headers={"Authorization": f"Bearer {token_p1}"})

    # Mở -> Đóng -> Confirm
    res_sess = client.post(f"/api/events/{event_id}/session", headers=headers_org)
    session_id = res_sess.json()["id"]
    client.post(f"/api/sessions/{session_id}/close", headers=headers_org)
    client.post(f"/api/sessions/{session_id}/confirm", headers=headers_org)

    res_att = client.get(f"/api/sessions/{session_id}/attendance", headers=headers_org)
    rec_org = next(r for r in res_att.json() if r["participantId"] == org.id)
    rec_p1 = next(r for r in res_att.json() if r["participantId"] == p1.id)

    # 1. BR-18: Tự sửa bản ghi của chính mình -> 403
    res_self = client.patch(
        f"/api/attendance/{rec_org['id']}",
        headers=headers_org,
        json={"status": "PRESENT", "manualReason": MANUAL_REASON_CAMERA_ERROR, "reason": "Tự điểm danh cho mình"},
    )
    assert res_self.status_code == 403, res_self.text
    assert "Không tự sửa kết quả của chính mình ở sự kiện mình quản lý" in res_self.json()["message"]

    # 2. Người quản lý khác gọi PATCH -> 403
    res_other = client.patch(
        f"/api/attendance/{rec_p1['id']}",
        headers=headers_other_org,
        json={"status": "PRESENT", "manualReason": MANUAL_REASON_CAMERA_ERROR, "reason": "Quản lý khác sửa kết quả"},
    )
    assert res_other.status_code == 403, res_other.text

    # Người quản lý khác gọi GET /changes -> 403
    res_other_get = client.get(f"/api/attendance/{rec_p1['id']}/changes", headers=headers_other_org)
    assert res_other_get.status_code == 403, res_other_get.text

    # 3. Admin gọi PATCH -> 403
    res_admin_patch = client.patch(
        f"/api/attendance/{rec_p1['id']}",
        headers=headers_admin,
        json={"status": "PRESENT", "manualReason": MANUAL_REASON_CAMERA_ERROR, "reason": "Admin sửa kết quả"},
    )
    assert res_admin_patch.status_code == 403, res_admin_patch.text

    # 4. Admin gọi GET /changes -> 200
    res_admin_get = client.get(f"/api/attendance/{rec_p1['id']}/changes", headers=headers_admin)
    assert res_admin_get.status_code == 200, res_admin_get.text


def test_reason_validation_br19(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """Kiểm tra BR-19 và độ dài lý do:
    - Thiếu lý do -> 422
    - Lý do 4 ký tự -> 422
    - Lý do 301 ký tự -> 400 details.reason
    """
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình Lê Thị", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org, event_id, session_id, p1_record_id, _ = tao_phien_confirmed(
        session_test, client, org, p1, p2
    )
    headers = {"Authorization": f"Bearer {token_org}"}

    # 1. Thiếu lý do hoàn toàn -> 422
    res_no_reason = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={"status": "PRESENT", "manualReason": MANUAL_REASON_CAMERA_ERROR},
    )
    assert res_no_reason.status_code == 422, res_no_reason.text
    assert "BR-19" in res_no_reason.json()["message"]

    # 2. Lý do rỗng hoặc chỉ khoảng trắng -> 422
    res_empty_reason = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={"status": "PRESENT", "manualReason": MANUAL_REASON_CAMERA_ERROR, "reason": "   "},
    )
    assert res_empty_reason.status_code == 422, res_empty_reason.text
    assert "BR-19" in res_empty_reason.json()["message"]

    # 3. Lý do 4 ký tự -> 422
    res_short_reason = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={"status": "PRESENT", "manualReason": MANUAL_REASON_CAMERA_ERROR, "reason": "1234"},
    )
    assert res_short_reason.status_code == 422, res_short_reason.text
    assert "BR-19" in res_short_reason.json()["message"]

    # 4. Lý do 301 ký tự -> 400 details.reason
    long_reason = "a" * 301
    res_long_reason = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={"status": "PRESENT", "manualReason": MANUAL_REASON_CAMERA_ERROR, "reason": long_reason},
    )
    assert res_long_reason.status_code == 400, res_long_reason.text
    assert "reason" in res_long_reason.json().get("details", {})


def test_patch_absent_to_present_manual(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """Vắng -> Có mặt (bản ghi chưa có nguồn):
    - Thiếu manualReason -> 400 details.manualReason
    - manualReason không hợp lệ -> 400 details.manualReason
    - Đủ -> 200, có 3 dòng lịch sử cùng changedAt, bản ghi thành MANUAL
    """
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình Lê Thị", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org, event_id, session_id, p1_record_id, _ = tao_phien_confirmed(
        session_test, client, org, p1, p2
    )
    headers = {"Authorization": f"Bearer {token_org}"}

    # 1. Thiếu manualReason -> 400
    res_missing_manual = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={"status": "PRESENT", "reason": "Lý do hợp lệ đủ dài"},
    )
    assert res_missing_manual.status_code == 400, res_missing_manual.text
    assert res_missing_manual.json()["details"]["manualReason"] == "Chọn một trong 6 nguyên nhân"

    # 2. Sai manualReason -> 400
    res_bad_manual = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={"status": "PRESENT", "manualReason": "KHONG_TON_TAI", "reason": "Lý do hợp lệ đủ dài"},
    )
    assert res_bad_manual.status_code == 400, res_bad_manual.text
    assert res_bad_manual.json()["details"]["manualReason"] == "Chọn một trong 6 nguyên nhân"

    # 3. Đủ và hợp lệ -> 200
    valid_reason = "Xác nhận sinh viên có mặt bằng thẻ giấy tờ"
    res_ok = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={
            "status": "PRESENT",
            "manualReason": MANUAL_REASON_RECOGNITION_FAILED,
            "reason": valid_reason,
        },
    )
    assert res_ok.status_code == 200, res_ok.text
    data = res_ok.json()
    assert data["status"] == "PRESENT"
    assert data["source"] == "MANUAL"
    assert data["manualReason"] == MANUAL_REASON_RECOGNITION_FAILED
    assert data["reasonNote"] == valid_reason
    assert data["hasCorrections"] is True
    assert data["similarityScore"] is None
    assert data["livenessPassed"] is None
    assert data["recordedAt"] is not None

    # Kiểm tra 3 dòng lịch sử
    res_chg = client.get(f"/api/attendance/{p1_record_id}/changes", headers=headers)
    assert res_chg.status_code == 200
    chgs = res_chg.json()
    assert len(chgs) == 3
    chg_map = {c["field"]: c for c in chgs}
    assert set(chg_map.keys()) == {"status", "source", "manualReason"}
    assert chgs[0]["changedAt"] == chgs[1]["changedAt"] == chgs[2]["changedAt"]
    assert chg_map["source"]["oldValue"] is None
    assert chg_map["source"]["newValue"] == "MANUAL"
    assert chg_map["manualReason"]["oldValue"] is None
    assert chg_map["manualReason"]["newValue"] == MANUAL_REASON_RECOGNITION_FAILED


def test_patch_present_to_absent_manual(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """Có mặt -> Vắng với bản ghi MANUAL:
    - Gửi kèm faceCorrectionKind -> 400 details.faceCorrectionKind
    - Gửi kèm manualReason -> 400 details.manualReason
    - Không gửi 2 trường đi kèm -> 200, source vẫn là MANUAL (không xóa dấu vết)
    """
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình Lê Thị", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org, event_id, session_id, _, p2_record_id = tao_phien_confirmed(
        session_test, client, org, p1, p2
    )
    headers = {"Authorization": f"Bearer {token_org}"}

    # p2 là PRESENT, source MANUAL
    # 1. Gửi faceCorrectionKind -> 400
    res_bad_face = client.patch(
        f"/api/attendance/{p2_record_id}",
        headers=headers,
        json={
            "status": "ABSENT",
            "faceCorrectionKind": FACE_CORRECTION_LEFT_AFTER_CHECKIN,
            "reason": "Hủy điểm danh do về sớm",
        },
    )
    assert res_bad_face.status_code == 400, res_bad_face.text
    assert res_bad_face.json()["details"]["faceCorrectionKind"] == "Không áp dụng cho lần sửa này"

    # 2. Gửi manualReason -> 400
    res_bad_manual = client.patch(
        f"/api/attendance/{p2_record_id}",
        headers=headers,
        json={
            "status": "ABSENT",
            "manualReason": MANUAL_REASON_CAMERA_ERROR,
            "reason": "Hủy điểm danh do nhầm",
        },
    )
    assert res_bad_manual.status_code == 400, res_bad_manual.text
    assert res_bad_manual.json()["details"]["manualReason"] == "Không áp dụng cho lần sửa này"

    # 3. Không gửi 2 trường đi kèm -> 200 OK
    res_ok = client.patch(
        f"/api/attendance/{p2_record_id}",
        headers=headers,
        json={
            "status": "ABSENT",
            "reason": "Xác minh lại thấy sinh viên không tham dự",
        },
    )
    assert res_ok.status_code == 200, res_ok.text
    rec = res_ok.json()
    assert rec["status"] == "ABSENT"
    assert rec["source"] == "MANUAL"  # Dấu vết hệ thống đã ghi nhận không được xóa
    assert rec["hasCorrections"] is True

    # 1 dòng lịch sử status
    res_chg = client.get(f"/api/attendance/{p2_record_id}/changes", headers=headers)
    assert res_chg.status_code == 200
    chgs = res_chg.json()
    assert len(chgs) == 1
    assert chgs[0]["field"] == "status"
    assert chgs[0]["oldValue"] == "PRESENT"
    assert chgs[0]["newValue"] == "ABSENT"
    assert chgs[0]["faceCorrectionKind"] is None


def test_patch_present_to_absent_face(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """Có mặt -> Vắng với bản ghi FACE:
    - Tạo bản ghi FACE trực tiếp trong database.
    - Thiếu faceCorrectionKind -> 400
    - faceCorrectionKind không hợp lệ -> 400
    - Đủ -> 200, dòng status mang đúng loại, source vẫn giữ là FACE.
    """
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình Lê Thị", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org, event_id, session_id, p1_record_id, _ = tao_phien_confirmed(
        session_test, client, org, p1, p2
    )
    headers = {"Authorization": f"Bearer {token_org}"}

    # Cập nhật trực tiếp p1 thành FACE điểm danh thành công
    with session_test() as s:
        rec = s.query(AttendanceRecord).filter(AttendanceRecord.id == p1_record_id).first()
        rec.status = "PRESENT"
        rec.source = "FACE"
        rec.similarity_score = 0.95
        rec.liveness_passed = True
        rec.recorded_at = utcnow()
        s.commit()

    # 1. Thiếu faceCorrectionKind -> 400
    res_missing_face = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={"status": "ABSENT", "reason": "Nhận nhầm người"},
    )
    assert res_missing_face.status_code == 400, res_missing_face.text
    assert res_missing_face.json()["details"]["faceCorrectionKind"] == "Chọn một trong 3 lựa chọn"

    # 2. Sai faceCorrectionKind -> 400
    res_bad_face = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={
            "status": "ABSENT",
            "faceCorrectionKind": "INVALID_KIND",
            "reason": "Nhận nhầm người do AI",
        },
    )
    assert res_bad_face.status_code == 400, res_bad_face.text
    assert res_bad_face.json()["details"]["faceCorrectionKind"] == "Chọn một trong 3 lựa chọn"

    # 3. Đủ faceCorrectionKind -> 200
    res_ok = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={
            "status": "ABSENT",
            "faceCorrectionKind": FACE_CORRECTION_MISIDENTIFIED,
            "reason": "AI nhận nhầm người khác thành bạn An",
        },
    )
    assert res_ok.status_code == 200, res_ok.text
    rec_out = res_ok.json()
    assert rec_out["status"] == "ABSENT"
    assert rec_out["source"] == "FACE"  # Không được xóa dấu vết FACE
    assert rec_out["hasCorrections"] is True

    # Kiểm tra dòng lịch sử
    res_chg = client.get(f"/api/attendance/{p1_record_id}/changes", headers=headers)
    assert res_chg.status_code == 200
    chgs = res_chg.json()
    assert len(chgs) == 1
    assert chgs[0]["field"] == "status"
    assert chgs[0]["oldValue"] == "PRESENT"
    assert chgs[0]["newValue"] == "ABSENT"
    assert chgs[0]["faceCorrectionKind"] == FACE_CORRECTION_MISIDENTIFIED


def test_patch_no_change_and_bad_status(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """Kiểm tra:
    - status không phải PRESENT/ABSENT -> 400 details.status
    - Gửi status trùng trạng thái hiện tại -> 400 "Chưa thay đổi trường nào."
    - Không gửi status -> 400 "Chưa thay đổi trường nào."
    """
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình Lê Thị", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org, event_id, session_id, p1_record_id, _ = tao_phien_confirmed(
        session_test, client, org, p1, p2
    )
    headers = {"Authorization": f"Bearer {token_org}"}

    # 1. Status không phải PRESENT/ABSENT -> 400
    res_bad_status = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={"status": "UNKNOWN", "reason": "Lý do hợp lệ"},
    )
    assert res_bad_status.status_code == 400, res_bad_status.text
    assert res_bad_status.json()["details"]["status"] == "Chỉ Có mặt hoặc Vắng"

    # 2. Gửi status trùng trạng thái hiện tại (p1 đang ABSENT) -> 400 "Chưa thay đổi trường nào."
    res_same_status = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={"status": "ABSENT", "reason": "Lý do hợp lệ"},
    )
    assert res_same_status.status_code == 400, res_same_status.text
    assert "Chưa thay đổi trường nào" in res_same_status.json()["message"]

    # 3. Không gửi status -> 400 "Chưa thay đổi trường nào."
    res_no_status = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={"reason": "Lý do hợp lệ"},
    )
    assert res_no_status.status_code == 400, res_no_status.text
    assert "Chưa thay đổi trường nào" in res_no_status.json()["message"]


def test_rejected_patch_leaves_record_intact(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """Bị từ chối ở bất kỳ bước nào thì bản ghi phải nguyên vẹn, không có dòng lịch sử nào."""
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình Lê Thị", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org, event_id, session_id, p1_record_id, _ = tao_phien_confirmed(
        session_test, client, org, p1, p2
    )
    headers = {"Authorization": f"Bearer {token_org}"}

    # Đọc bản ghi ban đầu
    with session_test() as s:
        rec_before = s.query(AttendanceRecord).filter(AttendanceRecord.id == p1_record_id).first()
        status_before = rec_before.status
        source_before = rec_before.source
        manual_reason_before = rec_before.manual_reason
        has_corrections_before = rec_before.has_corrections

    # Gọi PATCH lỗi (ví dụ thiếu manualReason)
    res = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={"status": "PRESENT", "reason": "Lý do hợp lệ nhưng thiếu manualReason"},
    )
    assert res.status_code == 400

    # Kiểm tra lại DB: không đổi, và không có dòng lịch sử nào
    with session_test() as s:
        rec_after = s.query(AttendanceRecord).filter(AttendanceRecord.id == p1_record_id).first()
        assert rec_after.status == status_before
        assert rec_after.source == source_before
        assert rec_after.manual_reason == manual_reason_before
        assert rec_after.has_corrections == has_corrections_before

        changes_count = s.query(AttendanceChange).filter(AttendanceChange.record_id == p1_record_id).count()
        assert changes_count == 0


def test_trigger_attendance_changes_prevent_update(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """Trigger PostgreSQL: Chặn UPDATE trên bảng attendance_changes."""
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình Lê Thị", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org, event_id, session_id, p1_record_id, _ = tao_phien_confirmed(
        session_test, client, org, p1, p2
    )
    headers = {"Authorization": f"Bearer {token_org}"}

    # Sửa thành công để sinh ra dòng lịch sử
    res = client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={
            "status": "PRESENT",
            "manualReason": MANUAL_REASON_CAMERA_ERROR,
            "reason": "Điểm danh bổ sung hợp lệ",
        },
    )
    assert res.status_code == 200

    # Lấy id của dòng lịch sử vừa tạo
    with session_test() as s:
        change_row = s.query(AttendanceChange).filter(AttendanceChange.record_id == p1_record_id).first()
        assert change_row is not None
        change_id = change_row.id

        # Cố tình UPDATE trực tiếp bằng SQL
        with pytest.raises(DBAPIError) as exc_info:
            s.execute(
                text("UPDATE attendance_changes SET reason = 'Lý do bị hacker sửa' WHERE id = :cid"),
                {"cid": change_id},
            )
            s.commit()

        err_msg = str(exc_info.value).lower()
        assert "attendance_changes" in err_msg and "update" in err_msg


def test_stats_reflects_changes_after_patch(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """Thống kê phiên (GET /sessions/{id}) phản ánh đúng sau khi sửa."""
    org = tao_user(session_test, full_name="Trần Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An Nguyễn Văn", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình Lê Thị", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    token_org, event_id, session_id, p1_record_id, p2_record_id = tao_phien_confirmed(
        session_test, client, org, p1, p2
    )
    headers = {"Authorization": f"Bearer {token_org}"}

    # Ban đầu: total=2, present=1 (p2), absent=1 (p1), byManual=1 (p2), byFace=0
    res_init = client.get(f"/api/sessions/{session_id}", headers=headers)
    stats_init = res_init.json()["stats"]
    assert stats_init["total"] == 2
    assert stats_init["present"] == 1
    assert stats_init["absent"] == 1
    assert stats_init["byManual"] == 1
    assert stats_init["byFace"] == 0

    # 1. Sửa p1 từ ABSENT -> PRESENT (thủ công)
    client.patch(
        f"/api/attendance/{p1_record_id}",
        headers=headers,
        json={
            "status": "PRESENT",
            "manualReason": MANUAL_REASON_CAMERA_ERROR,
            "reason": "Sửa p1 thành có mặt",
        },
    )

    # Stats mới: present=2, absent=0, byManual=2, byFace=0
    res_after_1 = client.get(f"/api/sessions/{session_id}", headers=headers)
    stats_1 = res_after_1.json()["stats"]
    assert stats_1["present"] == 2
    assert stats_1["absent"] == 0
    assert stats_1["byManual"] == 2

    # 2. Sửa p2 từ PRESENT -> ABSENT
    client.patch(
        f"/api/attendance/{p2_record_id}",
        headers=headers,
        json={
            "status": "ABSENT",
            "reason": "Sửa p2 thành vắng mặt",
        },
    )

    # Stats mới: present=1 (chỉ còn p1), absent=1 (p2), byManual=1 (p1)
    res_after_2 = client.get(f"/api/sessions/{session_id}", headers=headers)
    stats_2 = res_after_2.json()["stats"]
    assert stats_2["present"] == 1
    assert stats_2["absent"] == 1
    assert stats_2["byManual"] == 1


def test_chuoi_rong_o_truong_khong_ap_dung_bi_tu_choi(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """`"manualReason": ""` / `"faceCorrectionKind": ""` ở lần sửa không áp dụng vẫn tính là CÓ gửi -> 400."""
    org = tao_user(session_test, full_name="Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    token, _, _, r1, _ = tao_phien_confirmed(session_test, client, org, p1, p2)
    h = {"Authorization": f"Bearer {token}"}
    vao = {"status": "PRESENT", "manualReason": "CAMERA_ERROR", "reason": "Bổ sung sau xác nhận"}
    assert client.patch(f"/api/attendance/{r1}", headers=h, json=vao).status_code == 200

    for truong in ("manualReason", "faceCorrectionKind"):
        res = client.patch(
            f"/api/attendance/{r1}", headers=h,
            json={"status": "ABSENT", truong: "", "reason": "Sửa lại cho đúng thực tế"},
        )
        assert res.status_code == 400, truong
        assert res.json()["details"][truong] == "Không áp dụng cho lần sửa này"


def test_sua_song_song_khong_ghi_doi_lich_su(
    session_test: sessionmaker[Session], client: TestClient
) -> None:
    """5 yêu cầu sửa cùng một bản ghi cùng lúc: đúng 1 lần 200, đúng 3 dòng lịch sử và 1 dòng nhật ký."""
    from concurrent.futures import ThreadPoolExecutor

    org = tao_user(session_test, full_name="Quản Lý", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    p1 = tao_user(session_test, full_name="An", email="an@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    p2 = tao_user(session_test, full_name="Bình", email="binh@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    token, _, _, r1, _ = tao_phien_confirmed(session_test, client, org, p1, p2)
    h = {"Authorization": f"Bearer {token}"}
    vao = {"status": "PRESENT", "manualReason": "CAMERA_ERROR", "reason": "Bấm lưu nhiều lần liền"}

    with ThreadPoolExecutor(max_workers=5) as ex:
        ma = sorted(ex.map(lambda _: client.patch(f"/api/attendance/{r1}", headers=h, json=vao).status_code, range(5)))
    assert ma == [200, 400, 400, 400, 400]
    with session_test() as s:
        so_lich_su = s.execute(text("SELECT count(*) FROM attendance_changes WHERE record_id = :r"), {"r": r1}).scalar()
        so_nhat_ky = s.execute(text("SELECT count(*) FROM audit_logs WHERE action = 'ATTENDANCE_UPDATE'")).scalar()
    assert so_lich_su == 3
    assert so_nhat_ky == 1
