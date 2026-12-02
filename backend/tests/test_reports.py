"""Kiểm thử Chức năng 14 — Báo cáo sự kiện và xuất danh sách (UC-18, BR-20, BR-21).

Bao gồm:
- Test đi đúng đường màn hình đi: người quản lý GET /organizer/events -> lấy id từ phản hồi
  -> GET /reports/events/{id} -> số liệu khớp với GET /sessions/{checkinSession.id}
  -> GET /reports/events/{id}/export có đúng số dòng dữ liệu bằng rows.
- Đầy đủ 15 trường summary, 8 trường mỗi dòng; manualByReason luôn đủ 6 khóa.
- BR-21: 3 người đăng ký, 2 có mặt (1 khuôn mặt, 1 thủ công), 1 vắng
  -> totalParticipations = 2, manualRatePercent = 50.0. Người vắng không vào mẫu số.
- faceFalseAcceptCount: sửa một bản ghi FACE từ Có mặt sang Vắng với MISIDENTIFIED -> tăng 1;
  sửa với LEFT_AFTER_CHECKIN -> không tăng.
- Sự kiện chưa có phiên -> 200, mọi số bằng 0, manualByReason đủ 6 khóa bằng 0, rows rỗng.
- Quyền: admin xem mọi sự kiện; người quản lý khác -> 403 / 404; người tham gia -> 403.
- CSV:
  + Mở đầu bằng BOM UTF-8 (\\ufeff);
  + Đúng dòng tiêu đề tiếng Việt: Họ tên,Đơn vị,MSSV,Trạng thái,Nguồn,Nguyên nhân thủ công,Ghi nhận lúc;
  + Nhãn tiếng Việt cho trạng thái, nguồn và nguyên nhân thủ công;
  + Giờ Việt Nam định dạng dd/MM/yyyy HH:mm;
  + MSSV dạng ="...";
  + Header Content-Disposition có mã sự kiện dạng attachment; filename="danh-sach-<mã>.csv";
  + Đọc lại bằng csv.reader ra đúng 7 cột ở mọi dòng, kể cả khi họ tên có dấu phẩy và dấu ngoặc kép;
  + Chống CSV injection: ô bắt đầu bằng =, +, -, @, \\t, \\r đều được thêm dấu ' ở đầu;
  + Không chứa email hay số điện thoại;
  + Ghi nhật ký REPORT_EXPORT với target_type = "Event", target_label = "<mã> · <tên>".
"""

import csv
import io
from datetime import datetime, timedelta, timezone
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.constants import ALL_MANUAL_REASONS
from app.core.security import hash_password
from app.core.time import utcnow
from app.models.audit_log import ACTION_REPORT_EXPORT, AuditLog
from app.models.event import AUDIENCE_PUBLIC, Event, VENUE_TYPE_INDOOR
from app.models.registration import Registration
from app.models.session import (
    ATTENDANCE_SOURCE_FACE,
    ATTENDANCE_SOURCE_MANUAL,
    ATTENDANCE_STATUS_ABSENT,
    ATTENDANCE_STATUS_PRESENT,
    AttendanceChange,
    AttendanceRecord,
    CheckinSession,
    FACE_CORRECTION_LEFT_AFTER_CHECKIN,
    FACE_CORRECTION_MISIDENTIFIED,
    MANUAL_REASON_CAMERA_ERROR,
    MANUAL_REASON_MANUAL_CHOICE,
    MANUAL_REASON_RECOGNITION_FAILED,
    SESSION_STATUS_CONFIRMED,
    SESSION_STATUS_OPEN,
)
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User


VN_TZ = timezone(timedelta(hours=7))

SUMMARY_FIELDS = {
    "eventId",
    "eventCode",
    "eventName",
    "sessionStatus",
    "generatedAt",
    "registeredCount",
    "presentCount",
    "absentCount",
    "byFace",
    "byManual",
    "totalParticipations",
    "manualParticipations",
    "manualRatePercent",
    "manualByReason",
    "faceFalseAcceptCount",
    # Ra / vào (docs/09 mục 5)
    "insideCount",
    "checkedOutCount",
    "earlyLeaveCount",
    "noCheckoutCount",
    "checkoutEnabled",  # BR-79
    "avgPresenceSeconds",
    "minPresencePercent",
    "enoughPresenceCount",
}

ROW_FIELDS = {
    "recordId",
    "participantId",
    "fullName",
    "organization",
    "studentCode",
    "status",
    "source",
    "manualReason",
    "recordedAt",
    # Ra / vào (docs/09 mục 5)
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
    phone: str | None = None,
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
            phone=phone,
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
    publish: bool = True,
) -> dict:
    """Organizer tạo và công bố sự kiện qua API, trả về dictionary phản hồi."""
    headers = {"Authorization": f"Bearer {organizer_token}"}
    now = utcnow()
    starts_at = now + timedelta(minutes=15)
    ends_at = starts_at + timedelta(hours=2)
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
    event_data = res.json()

    if publish:
        pub_res = client.post(f"/api/events/{event_data['id']}/publish", headers=headers)
        assert pub_res.status_code == 200, pub_res.text
        event_data = pub_res.json()

    return event_data


def test_di_dung_duong_man_hinh(session_test: sessionmaker[Session], client: TestClient):
    """Bắt buộc test đi đúng đường màn hình:
    Organizer GET /organizer/events -> lấy id -> GET /reports/events/{id}
    -> số liệu khớp GET /sessions/{checkinSession.id} -> GET /reports/events/{id}/export đúng số dòng.
    """
    org = tao_user(session_test, full_name="Trưởng ban Tổ chức", email="org@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    u1 = tao_user(session_test, full_name="Nguyễn Văn A", email="a@dau.edu.vn", student_code="2100000001")
    u2 = tao_user(session_test, full_name="Trần Thị B", email="b@dau.edu.vn", student_code="2100000002")
    org_token = dang_nhap_lay_token(client, org.email)
    headers = {"Authorization": f"Bearer {org_token}"}

    # 1. Tạo sự kiện và mở phiên
    event = tao_su_kien_nhanh(client, org_token, name="Hội thảo Kiến trúc Xanh", publish=True)
    event_id = event["id"]

    # Đăng ký 2 người
    with session_test() as s:
        s.add(Registration(event_id=event_id, participant_id=u1.id))
        s.add(Registration(event_id=event_id, participant_id=u2.id))
        s.commit()

    # Mở phiên
    res_open = client.post(f"/api/events/{event_id}/session", headers=headers)
    assert res_open.status_code == 201, res_open.text
    session_id = res_open.json()["id"]

    # u1 điểm danh FACE, u2 điểm danh MANUAL
    with session_test() as s:
        rec1 = s.query(AttendanceRecord).filter_by(session_id=session_id, participant_id=u1.id).first()
        rec1.status = ATTENDANCE_STATUS_PRESENT
        rec1.source = ATTENDANCE_SOURCE_FACE
        rec1.recorded_at = utcnow()

        rec2 = s.query(AttendanceRecord).filter_by(session_id=session_id, participant_id=u2.id).first()
        rec2.status = ATTENDANCE_STATUS_PRESENT
        rec2.source = ATTENDANCE_SOURCE_MANUAL
        rec2.manual_reason = MANUAL_REASON_CAMERA_ERROR
        rec2.recorded_at = utcnow()
        s.commit()

    # Bước 1 màn hình: Organizer vào xem danh sách sự kiện do mình quản lý
    res_org_events = client.get("/api/organizer/events", headers=headers)
    assert res_org_events.status_code == 200
    events_list = res_org_events.json()
    assert any(e["id"] == event_id for e in events_list)
    found_event = next(e for e in events_list if e["id"] == event_id)
    assert found_event["checkinSession"] is not None
    cs_id = found_event["checkinSession"]["id"]

    # Bước 2 màn hình: Vào màn Thống kê & xuất dữ liệu -> GET /reports/events/{id}
    res_report = client.get(f"/api/reports/events/{event_id}", headers=headers)
    assert res_report.status_code == 200, res_report.text
    report_data = res_report.json()
    summary = report_data["summary"]
    rows = report_data["rows"]

    # Bước 3: Kiểm tra số liệu khớp với GET /sessions/{checkinSession.id}
    res_session = client.get(f"/api/sessions/{cs_id}", headers=headers)
    assert res_session.status_code == 200, res_session.text
    session_stats = res_session.json()["stats"]

    assert summary["presentCount"] == session_stats["present"] == 2
    assert summary["absentCount"] == session_stats["absent"] == 0
    assert summary["byFace"] == session_stats["byFace"] == 1
    assert summary["byManual"] == session_stats["byManual"] == 1

    # Bước 4: Tải file xuất -> GET /reports/events/{id}/export
    res_export = client.get(f"/api/reports/events/{event_id}/export", headers=headers)
    assert res_export.status_code == 200
    assert res_export.headers["content-type"].startswith("text/csv")
    csv_text = res_export.content.decode("utf-8-sig")
    lines = [line for line in csv_text.splitlines() if line.strip()]
    # Dòng tiêu đề + 2 dòng dữ liệu
    assert len(lines) - 1 == len(rows) == 2


def test_schema_du_truong_va_du_6_khoa_manual_reasons(session_test: sessionmaker[Session], client: TestClient):
    """Kiểm tra summary có đủ 15 trường, rows đủ 8 trường, manualByReason luôn đủ 6 khóa."""
    org = tao_user(session_test, email="org2@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    org_token = dang_nhap_lay_token(client, org.email)
    headers = {"Authorization": f"Bearer {org_token}"}

    event = tao_su_kien_nhanh(client, org_token, name="Sự kiện Kiểm tra Trường")
    event_id = event["id"]

    # Mở phiên
    client.post(f"/api/events/{event_id}/session", headers=headers)

    res = client.get(f"/api/reports/events/{event_id}", headers=headers)
    assert res.status_code == 200
    data = res.json()

    assert set(data["summary"].keys()) == SUMMARY_FIELDS
    assert len(data["summary"]) == len(SUMMARY_FIELDS)

    # manualByReason phải có đủ 6 khóa
    manual_reasons = data["summary"]["manualByReason"]
    assert len(manual_reasons) == 6
    for r in ALL_MANUAL_REASONS:
        assert r in manual_reasons
        assert manual_reasons[r] == 0


def test_br21_ty_le_thu_cong_mau_so_khong_tinh_nguoi_vang(session_test: sessionmaker[Session], client: TestClient):
    """BR-21: 3 người đăng ký, 2 có mặt (1 FACE, 1 MANUAL), 1 vắng
    -> totalParticipations = 2, manualParticipations = 1, manualRatePercent = 50.0.
    Người vắng không vào mẫu số.
    """
    org = tao_user(session_test, email="org_br21@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    u1 = tao_user(session_test, full_name="User 1", email="u1@dau.edu.vn")
    u2 = tao_user(session_test, full_name="User 2", email="u2@dau.edu.vn")
    u3 = tao_user(session_test, full_name="User 3", email="u3@dau.edu.vn")
    org_token = dang_nhap_lay_token(client, org.email)
    headers = {"Authorization": f"Bearer {org_token}"}

    event = tao_su_kien_nhanh(client, org_token, name="Sự kiện BR21")
    event_id = event["id"]

    with session_test() as s:
        s.add(Registration(event_id=event_id, participant_id=u1.id))
        s.add(Registration(event_id=event_id, participant_id=u2.id))
        s.add(Registration(event_id=event_id, participant_id=u3.id))
        s.commit()

    res_open = client.post(f"/api/events/{event_id}/session", headers=headers)
    session_id = res_open.json()["id"]

    # Điểm danh: u1 (FACE, PRESENT), u2 (MANUAL, PRESENT), u3 (ABSENT)
    with session_test() as s:
        r1 = s.query(AttendanceRecord).filter_by(session_id=session_id, participant_id=u1.id).first()
        r1.status = ATTENDANCE_STATUS_PRESENT
        r1.source = ATTENDANCE_SOURCE_FACE
        r1.recorded_at = utcnow()

        r2 = s.query(AttendanceRecord).filter_by(session_id=session_id, participant_id=u2.id).first()
        r2.status = ATTENDANCE_STATUS_PRESENT
        r2.source = ATTENDANCE_SOURCE_MANUAL
        r2.manual_reason = MANUAL_REASON_RECOGNITION_FAILED
        r2.recorded_at = utcnow()

        # r3 giữ nguyên status ABSENT
        s.commit()

    res = client.get(f"/api/reports/events/{event_id}", headers=headers)
    assert res.status_code == 200
    summary = res.json()["summary"]

    assert summary["registeredCount"] == 3
    assert summary["presentCount"] == 2
    assert summary["absentCount"] == 1
    assert summary["byFace"] == 1
    assert summary["byManual"] == 1
    assert summary["totalParticipations"] == 2
    assert summary["manualParticipations"] == 1
    assert summary["manualRatePercent"] == 50.0
    assert summary["manualByReason"][MANUAL_REASON_RECOGNITION_FAILED] == 1


def test_face_false_accept_count_khi_sua_misidentified(session_test: sessionmaker[Session], client: TestClient):
    """faceFalseAcceptCount: sửa một bản ghi FACE từ Có mặt sang Vắng với MISIDENTIFIED -> tăng 1;
    sửa với LEFT_AFTER_CHECKIN -> không tăng.
    """
    org = tao_user(session_test, email="org_fa@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    u1 = tao_user(session_test, full_name="User Face 1", email="uf1@dau.edu.vn")
    u2 = tao_user(session_test, full_name="User Face 2", email="uf2@dau.edu.vn")
    org_token = dang_nhap_lay_token(client, org.email)
    headers = {"Authorization": f"Bearer {org_token}"}

    event = tao_su_kien_nhanh(client, org_token, name="Sự kiện Test Sửa")
    event_id = event["id"]

    with session_test() as s:
        s.add(Registration(event_id=event_id, participant_id=u1.id))
        s.add(Registration(event_id=event_id, participant_id=u2.id))
        s.commit()

    res_open = client.post(f"/api/events/{event_id}/session", headers=headers)
    session_id = res_open.json()["id"]

    # Đặt cả 2 là FACE PRESENT
    with session_test() as s:
        r1 = s.query(AttendanceRecord).filter_by(session_id=session_id, participant_id=u1.id).first()
        r1.status = ATTENDANCE_STATUS_PRESENT
        r1.source = ATTENDANCE_SOURCE_FACE
        r1.recorded_at = utcnow()

        r2 = s.query(AttendanceRecord).filter_by(session_id=session_id, participant_id=u2.id).first()
        r2.status = ATTENDANCE_STATUS_PRESENT
        r2.source = ATTENDANCE_SOURCE_FACE
        r2.recorded_at = utcnow()
        s.commit()

    # Đóng và xác nhận phiên để sửa kết quả
    client.post(f"/api/sessions/{session_id}/close", headers=headers)
    client.post(f"/api/sessions/{session_id}/confirm", headers=headers)

    # 1. Sửa u1 với MISIDENTIFIED
    with session_test() as s:
        r1 = s.query(AttendanceRecord).filter_by(session_id=session_id, participant_id=u1.id).first()
        r1_id = r1.id

    res_patch1 = client.patch(
        f"/api/attendance/{r1_id}",
        json={
            "status": "ABSENT",
            "faceCorrectionKind": FACE_CORRECTION_MISIDENTIFIED,
            "reason": "Phát hiện hệ thống nhận diện nhầm người",
        },
        headers=headers,
    )
    assert res_patch1.status_code == 200, res_patch1.text

    # Kiểm tra faceFalseAcceptCount = 1
    res1 = client.get(f"/api/reports/events/{event_id}", headers=headers)
    assert res1.json()["summary"]["faceFalseAcceptCount"] == 1

    # 2. Sửa u2 với LEFT_AFTER_CHECKIN
    with session_test() as s:
        r2 = s.query(AttendanceRecord).filter_by(session_id=session_id, participant_id=u2.id).first()
        r2_id = r2.id

    res_patch2 = client.patch(
        f"/api/attendance/{r2_id}",
        json={
            "status": "ABSENT",
            "faceCorrectionKind": FACE_CORRECTION_LEFT_AFTER_CHECKIN,
            "reason": "Người tham gia bỏ về ngay sau khi check-in",
        },
        headers=headers,
    )
    assert res_patch2.status_code == 200, res_patch2.text

    # Kiểm tra faceFalseAcceptCount vẫn là 1 (không tăng thêm)
    res2 = client.get(f"/api/reports/events/{event_id}", headers=headers)
    assert res2.json()["summary"]["faceFalseAcceptCount"] == 1


def test_su_kien_chua_co_phien(session_test: sessionmaker[Session], client: TestClient):
    """Sự kiện chưa có phiên -> 200, sessionStatus = null, mọi số bằng 0, rows rỗng, CSV chỉ có tiêu đề."""
    org = tao_user(session_test, email="org_no_session@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    u1 = tao_user(session_test, email="u_reg@dau.edu.vn")
    org_token = dang_nhap_lay_token(client, org.email)
    headers = {"Authorization": f"Bearer {org_token}"}

    event = tao_su_kien_nhanh(client, org_token, name="Sự kiện Chưa Có Phiên")
    event_id = event["id"]

    # Có 1 người đăng ký
    with session_test() as s:
        s.add(Registration(event_id=event_id, participant_id=u1.id))
        s.commit()

    # GET report
    res = client.get(f"/api/reports/events/{event_id}", headers=headers)
    assert res.status_code == 200, res.text
    data = res.json()
    summary = data["summary"]

    assert summary["sessionStatus"] is None
    assert summary["registeredCount"] == 1
    assert summary["presentCount"] == 0
    assert summary["absentCount"] == 0
    assert summary["byFace"] == 0
    assert summary["byManual"] == 0
    assert summary["totalParticipations"] == 0
    assert summary["manualParticipations"] == 0
    assert summary["manualRatePercent"] == 0.0
    assert summary["faceFalseAcceptCount"] == 0
    assert data["rows"] == []

    # GET export
    res_export = client.get(f"/api/reports/events/{event_id}/export", headers=headers)
    assert res_export.status_code == 200
    csv_text = res_export.content.decode("utf-8-sig")
    lines = [l for l in csv_text.splitlines() if l.strip()]
    # Chỉ có 1 dòng tiêu đề
    assert len(lines) == 1
    assert lines[0] == (
        "Họ tên,Đơn vị,MSSV,Trạng thái,Nguồn,Nguyên nhân thủ công,Ghi nhận lúc,"
        "Giờ ra cuối,Số lượt ra/vào,Thời gian có mặt (phút),Ghi chú ra/vào"
    )


def test_phan_quyen_xem_va_xuat_bao_cao(session_test: sessionmaker[Session], client: TestClient):
    """Quyền:
    - Admin xem mọi sự kiện (cả nháp và công bố của người khác) -> 200
    - Người quản lý xem sự kiện của mình -> 200
    - Người quản lý xem sự kiện của người khác:
      + Đã công bố -> 403
      + Bản nháp -> 404
    - Người tham gia thuần túy -> 403
    - Chưa đăng nhập -> 401
    """
    admin = tao_user(session_test, email="admin@dau.edu.vn", roles=[ROLE_ADMIN])
    org1 = tao_user(session_test, email="org1@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    org2 = tao_user(session_test, email="org2@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    user = tao_user(session_test, email="part@dau.edu.vn", roles=[ROLE_PARTICIPANT])

    admin_token = dang_nhap_lay_token(client, admin.email)
    org1_token = dang_nhap_lay_token(client, org1.email)
    org2_token = dang_nhap_lay_token(client, org2.email)
    user_token = dang_nhap_lay_token(client, user.email)

    # org1 tạo 1 sự kiện đã công bố và 1 sự kiện bản nháp
    e_pub = tao_su_kien_nhanh(client, org1_token, name="Sự kiện Công Bố", publish=True)
    e_draft = tao_su_kien_nhanh(client, org1_token, name="Sự kiện Bản Nháp", publish=False)

    # 1. org1 xem sự kiện của mình -> 200
    res = client.get(f"/api/reports/events/{e_pub['id']}", headers={"Authorization": f"Bearer {org1_token}"})
    assert res.status_code == 200
    res = client.get(f"/api/reports/events/{e_draft['id']}", headers={"Authorization": f"Bearer {org1_token}"})
    assert res.status_code == 200

    # 2. admin xem sự kiện của org1 -> 200
    res = client.get(f"/api/reports/events/{e_pub['id']}", headers={"Authorization": f"Bearer {admin_token}"})
    assert res.status_code == 200
    res = client.get(f"/api/reports/events/{e_draft['id']}", headers={"Authorization": f"Bearer {admin_token}"})
    assert res.status_code == 200

    # 3. org2 xem sự kiện đã công bố của org1 -> 403
    res = client.get(f"/api/reports/events/{e_pub['id']}", headers={"Authorization": f"Bearer {org2_token}"})
    assert res.status_code == 403

    # 4. org2 xem sự kiện bản nháp của org1 -> 404
    res = client.get(f"/api/reports/events/{e_draft['id']}", headers={"Authorization": f"Bearer {org2_token}"})
    assert res.status_code == 404

    # 5. user chỉ có PARTICIPANT xem -> 403
    res = client.get(f"/api/reports/events/{e_pub['id']}", headers={"Authorization": f"Bearer {user_token}"})
    assert res.status_code == 403

    # 6. chưa đăng nhập -> 401
    res = client.get(f"/api/reports/events/{e_pub['id']}")
    assert res.status_code == 401


def test_dinh_dang_csv_va_chong_injection(session_test: sessionmaker[Session], client: TestClient):
    """Kiểm tra chi tiết file CSV:
    - Có BOM UTF-8 (\ufeff)
    - Đúng dòng tiêu đề tiếng Việt
    - Nhãn tiếng Việt cho trạng thái, nguồn, lý do
    - Giờ Việt Nam định dạng dd/MM/yyyy HH:mm
    - MSSV dạng ="..."
    - Chống CSV injection: ô họ tên, đơn vị bắt đầu bằng =, +, -, @, \t, \r có thêm dấu ' ở đầu
    - Không lộ email hoặc số điện thoại
    - Ghi nhật ký REPORT_EXPORT
    - Đọc bằng csv.reader ra đúng số cột kể cả khi họ tên có dấu phẩy và ngoặc kép.
    """
    org = tao_user(session_test, email="org_csv@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    org_token = dang_nhap_lay_token(client, org.email)
    headers = {"Authorization": f"Bearer {org_token}"}

    event = tao_su_kien_nhanh(client, org_token, name="Sự kiện CSV Test")
    event_id = event["id"]
    event_code = event["code"]

    # Tạo 4 người tham gia với các trường hợp injection và dấu phẩy, ngoặc kép
    u_normal = tao_user(session_test, full_name="Lê Văn Bình", email="binh@dau.edu.vn", organization="Khoa Xây dựng", student_code="2100000010", phone="0901234567")
    u_equal = tao_user(session_test, full_name="=1+1", email="inj1@dau.edu.vn", organization="=HYPERLINK()", student_code="2100000011", phone="0901234568")
    u_plus = tao_user(session_test, full_name="+SUM(A1)", email="inj2@dau.edu.vn", organization="+Khoa CNTT", student_code="2100000012")
    u_minus = tao_user(session_test, full_name="-2", email="inj3@dau.edu.vn", organization="-Bộ môn Toán", student_code="2100000013")
    u_at = tao_user(session_test, full_name="@cmd", email="inj4@dau.edu.vn", organization="@Đoàn trường", student_code="2100000014")
    u_comma = tao_user(session_test, full_name='Nguyễn, "Văn" An', email="an@dau.edu.vn", organization='Khoa "Kiến trúc", ĐH Kiến trúc', student_code=None)

    with session_test() as s:
        for u in [u_normal, u_equal, u_plus, u_minus, u_at, u_comma]:
            s.add(Registration(event_id=event_id, participant_id=u.id))
        s.commit()

    res_open = client.post(f"/api/events/{event_id}/session", headers=headers)
    session_id = res_open.json()["id"]

    # Điểm danh:
    # u_normal: PRESENT, FACE, 2026-10-21 03:30:00 UTC -> 10:30:00 VN
    utc_time = datetime(2026, 10, 21, 3, 30, 0, tzinfo=timezone.utc)
    with session_test() as s:
        r_norm = s.query(AttendanceRecord).filter_by(session_id=session_id, participant_id=u_normal.id).first()
        r_norm.status = ATTENDANCE_STATUS_PRESENT
        r_norm.source = ATTENDANCE_SOURCE_FACE
        r_norm.recorded_at = utc_time

        r_eq = s.query(AttendanceRecord).filter_by(session_id=session_id, participant_id=u_equal.id).first()
        r_eq.status = ATTENDANCE_STATUS_PRESENT
        r_eq.source = ATTENDANCE_SOURCE_MANUAL
        r_eq.manual_reason = MANUAL_REASON_MANUAL_CHOICE
        r_eq.recorded_at = utc_time

        # u_comma: ABSENT, không có recorded_at, không có student_code
        s.commit()

    # Gọi export
    res_export = client.get(f"/api/reports/events/{event_id}/export", headers=headers)
    assert res_export.status_code == 200

    # 1. Header Content-Disposition và Content-Type
    cd = res_export.headers["content-disposition"]
    assert f'filename="danh-sach-{event_code}.csv"' in cd
    assert res_export.headers["content-type"].startswith("text/csv; charset=utf-8")

    raw_bytes = res_export.content
    # 2. BOM UTF-8
    assert raw_bytes.startswith(b"\xef\xbb\xbf")

    # 3. Không chứa email hay số điện thoại
    raw_str = raw_bytes.decode("utf-8")
    assert "binh@dau.edu.vn" not in raw_str
    assert "0901234567" not in raw_str
    assert "0901234568" not in raw_str

    # 4. Đọc bằng csv.reader
    # Bỏ BOM để đọc bằng csv.reader
    content_without_bom = raw_str[1:]
    reader = list(csv.reader(io.StringIO(content_without_bom)))
    header = reader[0]
    assert header == [
        "Họ tên", "Đơn vị", "MSSV", "Trạng thái", "Nguồn", "Nguyên nhân thủ công", "Ghi nhận lúc",
        "Giờ ra cuối", "Số lượt ra/vào", "Thời gian có mặt (phút)", "Ghi chú ra/vào",
    ]

    # 5. Kiểm tra mọi dòng đều có đủ 11 cột (7 cột gốc + 4 cột ra / vào, docs/09)
    for row in reader:
        assert len(row) == 11

    # Tìm từng người trong các dòng dữ liệu
    rows_by_name = {r[0]: r for r in reader[1:]}

    # u_normal: "Lê Văn Bình", MSSV ="2100000010", Trạng thái "Có mặt", Nguồn "Khuôn mặt", Ghi nhận "21/10/2026 10:30"
    r_norm_csv = rows_by_name["Lê Văn Bình"]
    assert r_norm_csv[1] == "Khoa Xây dựng"
    assert r_norm_csv[2] == '="2100000010"'
    assert r_norm_csv[3] == "Có mặt"
    assert r_norm_csv[4] == "Khuôn mặt"
    assert r_norm_csv[5] == ""
    assert r_norm_csv[6] == "21/10/2026 10:30"

    # CSV Injection:
    # =1+1 -> '=1+1, organization =HYPERLINK() -> '=HYPERLINK()
    assert "'=1+1" in rows_by_name
    r_eq_csv = rows_by_name["'=1+1"]
    assert r_eq_csv[1] == "'=HYPERLINK()"
    assert r_eq_csv[3] == "Có mặt"
    assert r_eq_csv[4] == "Thủ công"
    assert r_eq_csv[5] == "Người quản lý chủ động chọn"

    # +SUM(A1) -> '+SUM(A1)
    assert "'+SUM(A1)" in rows_by_name
    assert rows_by_name["'+SUM(A1)"][1] == "'+Khoa CNTT"

    # -2 -> '-2
    assert "'-2" in rows_by_name
    assert rows_by_name["'-2"][1] == "'-Bộ môn Toán"

    # @cmd -> '@cmd
    assert "'@cmd" in rows_by_name
    assert rows_by_name["'@cmd"][1] == "'@Đoàn trường"

    # u_comma: có dấu phẩy và dấu ngoặc kép
    assert 'Nguyễn, "Văn" An' in rows_by_name
    r_comma_csv = rows_by_name['Nguyễn, "Văn" An']
    assert r_comma_csv[1] == 'Khoa "Kiến trúc", ĐH Kiến trúc'
    assert r_comma_csv[2] == ""  # Không có MSSV -> để trống
    assert r_comma_csv[3] == "Vắng"
    assert r_comma_csv[4] == ""
    assert r_comma_csv[5] == ""
    assert r_comma_csv[6] == ""

    # 6. Kiểm tra nhật ký REPORT_EXPORT
    with session_test() as s:
        audit = s.query(AuditLog).filter_by(action=ACTION_REPORT_EXPORT).first()
        assert audit is not None
        assert audit.actor_id == org.id
        assert audit.actor_name == org.full_name
        assert audit.target_type == "Event"
        assert audit.target_id == event_id
        assert audit.target_label == f"{event_code} · {event['name']}"


def test_tu_dong_dong_phien_khi_tinh_bao_cao(session_test: sessionmaker[Session], client: TestClient):
    """Phiên đang OPEN mà giờ hiện tại > ends_at thì khi gọi báo cáo phiên tự động chuyển thành CLOSED."""
    org = tao_user(session_test, email="org_auto_close@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    org_token = dang_nhap_lay_token(client, org.email)
    headers = {"Authorization": f"Bearer {org_token}"}

    event = tao_su_kien_nhanh(client, org_token, name="Sự kiện Hết Giờ")
    event_id = event["id"]

    res_open = client.post(f"/api/events/{event_id}/session", headers=headers)
    session_id = res_open.json()["id"]

    # Đưa ends_at về quá khứ
    with session_test() as s:
        ev = s.query(Event).filter_by(id=event_id).first()
        ev.ends_at = utcnow() - timedelta(minutes=10)
        s.commit()

    # Gọi GET /reports/events/{id}
    res = client.get(f"/api/reports/events/{event_id}", headers=headers)
    assert res.status_code == 200
    assert res.json()["summary"]["sessionStatus"] == "CLOSED"

    # Kiểm tra trong DB phiên đã được đóng
    with session_test() as s:
        sess = s.query(CheckinSession).filter_by(id=session_id).first()
        assert sess.status == "CLOSED"
        assert sess.closed_at is not None


def test_sap_xep_ho_ten_tang_dan(session_test: sessionmaker[Session], client: TestClient):
    """Danh sách dòng rows và các dòng file CSV được sắp xếp theo họ tên tăng dần."""
    org = tao_user(session_test, email="org_sort@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    org_token = dang_nhap_lay_token(client, org.email)
    headers = {"Authorization": f"Bearer {org_token}"}

    u_vu = tao_user(session_test, full_name="Vũ Đức Đam", email="dam@dau.edu.vn")
    u_an = tao_user(session_test, full_name="An Bình Minh", email="an@dau.edu.vn")
    u_binh = tao_user(session_test, full_name="Bình Trọng", email="binh_t@dau.edu.vn")

    event = tao_su_kien_nhanh(client, org_token, name="Sự kiện Sắp Xếp Tên")
    event_id = event["id"]

    with session_test() as s:
        # Thêm theo thứ tự không sắp xếp: Vũ -> Bình -> An
        s.add(Registration(event_id=event_id, participant_id=u_vu.id))
        s.add(Registration(event_id=event_id, participant_id=u_binh.id))
        s.add(Registration(event_id=event_id, participant_id=u_an.id))
        s.commit()

    client.post(f"/api/events/{event_id}/session", headers=headers)

    # 1. Kiểm tra rows của báo cáo
    res_rep = client.get(f"/api/reports/events/{event_id}", headers=headers)
    assert res_rep.status_code == 200
    rows = res_rep.json()["rows"]
    names = [r["fullName"] for r in rows]
    assert names == ["An Bình Minh", "Bình Trọng", "Vũ Đức Đam"]

    # 2. Kiểm tra các dòng trong file CSV
    res_exp = client.get(f"/api/reports/events/{event_id}/export", headers=headers)
    assert res_exp.status_code == 200
    csv_text = res_exp.content.decode("utf-8-sig")
    reader = list(csv.reader(io.StringIO(csv_text)))
    csv_names = [r[0] for r in reader[1:]]
    assert csv_names == ["An Bình Minh", "Bình Trọng", "Vũ Đức Đam"]

