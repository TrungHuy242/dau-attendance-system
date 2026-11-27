"""Bộ test tự động toàn diện cho Ban tổ chức sự kiện (T1 - docs/08).

Kiểm tra:
- Ma trận phân quyền đủ endpoint: xem tests/test_ban_to_chuc_ma_tran.py.
- Tình huống 1: Sự kiện không có thành viên, luồng cũ giữ nguyên.
- Tình huống 2: GUESTS gọi recognize -> 403.
- Tình huống 3: OPERATIONS gọi confirm_session, patch_attendance -> 403.
- Tình huống 4: Bỏ thành viên khi đang đăng nhập -> request kế tiếp 403.
- Tình huống 5: Thu quyền Người quản lý khi còn là thành viên sự kiện chưa kết thúc -> bị chặn.
- Tình huống 6: Đổi Trưởng ban sang thành viên -> người đó là Trưởng ban, xóa dòng thành viên.
- Tình huống 7: Thành viên tự check-in thủ công, tự xác minh, tự sửa kết quả -> 403 (BR-53).
- Tình huống 8: OPERATIONS đọc danh sách đăng ký -> email is None.
- Tình huống 18: Quyền tài khoản dau_app_quyen trên bảng event_members.
- Tình huống 19: Đi đúng đường màn hình: /organizer/events -> lấy id từ phản hồi -> GET detail -> GET members.
- Các API thành viên (members, candidates, add, update, remove).
- myAccess trong EventResponse.
"""

from datetime import timedelta
from typing import Generator
import uuid

import pytest
from fastapi.testclient import TestClient
from psycopg import sql
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.security import hash_password
from app.core.time import utcnow
from app.models.event import (
    AUDIENCE_INTERNAL,
    Event,
    VENUE_TYPE_INDOOR,
)
from app.models.event_member import (
    EVENT_TEAM_GUESTS,
    EVENT_TEAM_OPERATIONS,
    EventMember,
)
from app.models.face_profile import FACE_PROFILE_ACTIVE, FaceProfile
from app.models.identity_verification import (
    IDENTITY_VERIFICATION_STATUS_PENDING,
    IdentityVerification,
)
from app.models.registration import Registration
from app.models.session import (
    ATTENDANCE_SOURCE_MANUAL,
    ATTENDANCE_STATUS_ABSENT,
    ATTENDANCE_STATUS_PRESENT,
    AttendanceRecord,
    CheckinSession,
    SESSION_STATUS_CLOSED,
    SESSION_STATUS_CONFIRMED,
    SESSION_STATUS_OPEN,
)
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User

NHOM_QUYEN_APP = "dau_app_quyen"


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    """Dọn dẹp DB trước và sau mỗi test."""
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(text(
                "TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, "
                "face_verifications, face_consents, face_profiles, attendance_changes, "
                "attendance_records, checkin_sessions, event_gift_receipts, event_invitations, event_members, registrations, events CASCADE"
            ))
            s.execute(text("DELETE FROM users"))
            s.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


# ---------------------------------------------------------------------------
# Helpers tạo dữ liệu mẫu
# ---------------------------------------------------------------------------

def tao_user(
    session_test: sessionmaker[Session],
    full_name: str = "Người Dùng",
    email: str = "user@dau.edu.vn",
    password: str = "password123",
    roles: list[str] | None = None,
    is_active: bool = True,
    student_code: str | None = None,
    organization: str = "Khoa CNTT",
) -> User:
    with session_test() as s:
        user = User(
            full_name=full_name,
            email=email.strip().lower(),
            hashed_password=hash_password(password),
            roles=roles or [ROLE_PARTICIPANT],
            organization=organization,
            student_code=student_code,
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
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["accessToken"]


def tao_su_kien(
    session_test: sessionmaker[Session],
    organizer_id: str,
    name: str = "Sự kiện Ban tổ chức",
    code: str | None = None,
    is_published: bool = True,
    starts_in_hours: int = 2,
    duration_hours: int = 3,
) -> Event:
    now = utcnow()
    starts_at = now + timedelta(hours=starts_in_hours)
    ends_at = starts_at + timedelta(hours=duration_hours)
    deadline = starts_at - timedelta(hours=1)
    c = code or f"EVT-{uuid.uuid4().hex[:6].upper()}"

    with session_test() as s:
        event = Event(
            code=c,
            name=name,
            description="Mô tả sự kiện",
            starts_at=starts_at,
            ends_at=ends_at,
            registration_deadline=deadline,
            venue_name="Hội trường A",
            venue_type=VENUE_TYPE_INDOOR,
            capacity=100,
            audience=AUDIENCE_INTERNAL,
            organizer_id=organizer_id,
            published_at=now if is_published else None,
            created_at=now,
        )
        s.add(event)
        s.commit()
        s.refresh(event)
        return event


def tao_thanh_vien(
    session_test: sessionmaker[Session],
    event_id: str,
    user_id: str,
    team: str,
    added_by_id: str,
) -> EventMember:
    with session_test() as s:
        m = EventMember(
            event_id=event_id,
            user_id=user_id,
            team=team,
            added_by_id=added_by_id,
            added_at=utcnow(),
        )
        s.add(m)
        s.commit()
        s.refresh(m)
        return m


def tao_phien(
    session_test: sessionmaker[Session],
    event_id: str,
    status: str = SESSION_STATUS_OPEN,
    opened_by_id: str | None = None,
    opened_by_name: str | None = None,
) -> CheckinSession:
    now = utcnow()
    with session_test() as s:
        evt = s.query(Event).filter(Event.id == event_id).first()
        op_id = opened_by_id or (evt.organizer_id if evt else str(uuid.uuid4()))
        op_name = opened_by_name or "Người Mở Phiên"
        sess = CheckinSession(
            event_id=event_id,
            status=status,
            opened_by_id=op_id,
            opened_by_name=op_name,
            opened_at=now,
            closed_at=now if status in (SESSION_STATUS_CLOSED, SESSION_STATUS_CONFIRMED) else None,
            confirmed_at=now if status == SESSION_STATUS_CONFIRMED else None,
        )
        s.add(sess)
        s.commit()
        s.refresh(sess)
        return sess


def tao_dang_ky(
    session_test: sessionmaker[Session],
    event_id: str,
    participant_id: str,
) -> Registration:
    with session_test() as s:
        reg = Registration(
            event_id=event_id,
            participant_id=participant_id,
            registered_at=utcnow(),
        )
        s.add(reg)
        s.commit()
        s.refresh(reg)
        return reg


def tao_attendance(
    session_test: sessionmaker[Session],
    session_id: str,
    participant_id: str,
    status: str = ATTENDANCE_STATUS_ABSENT,
) -> AttendanceRecord:
    with session_test() as s:
        rec = AttendanceRecord(
            session_id=session_id,
            participant_id=participant_id,
            status=status,
            source=ATTENDANCE_SOURCE_MANUAL if status == ATTENDANCE_STATUS_PRESENT else None,
            recorded_at=utcnow() if status == ATTENDANCE_STATUS_PRESENT else None,
        )
        s.add(rec)
        s.commit()
        s.refresh(rec)
        return rec


# ===========================================================================
# 1. TÌNH HUỐNG 1: Sự kiện không có thành viên, các luồng cũ không đổi gì
# ===========================================================================

def test_tinh_huong_1_su_kien_khong_co_thanh_vien(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    other = tao_user(session_test, "Khác", "other@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    admin = tao_user(session_test, "Admin", "admin@dau.edu.vn", roles=[ROLE_ADMIN])

    lead_tok = dang_nhap_lay_token(client, lead.email)
    other_tok = dang_nhap_lay_token(client, other.email)
    admin_tok = dang_nhap_lay_token(client, admin.email)

    event = tao_su_kien(session_test, lead.id, is_published=True)

    # Trưởng ban xem được, myAccess = "LEAD"
    res = client.get(f"/api/events/{event.id}", headers={"Authorization": f"Bearer {lead_tok}"})
    assert res.status_code == 200
    assert res.json()["myAccess"] == "LEAD"

    # Admin xem được, myAccess = null
    res = client.get(f"/api/events/{event.id}", headers={"Authorization": f"Bearer {admin_tok}"})
    assert res.status_code == 200
    assert res.json()["myAccess"] is None

    # Người quản lý khác -> 403
    res = client.get(f"/api/events/{event.id}", headers={"Authorization": f"Bearer {other_tok}"})
    assert res.status_code == 403

    # Danh sách thành viên rỗng
    res = client.get(f"/api/events/{event.id}/members", headers={"Authorization": f"Bearer {lead_tok}"})
    assert res.status_code == 200
    assert res.json() == []


# ===========================================================================
# 2. TÌNH HUỐNG 2: GUESTS gọi recognize -> 403
# ===========================================================================

def test_tinh_huong_2_guests_goi_recognize_bi_403(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    guest_mem = tao_user(session_test, "Khách Mời BTC", "guests@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    event = tao_su_kien(session_test, lead.id, is_published=True)
    tao_thanh_vien(session_test, event.id, guest_mem.id, EVENT_TEAM_GUESTS, lead.id)
    session = tao_phien(session_test, event.id, status=SESSION_STATUS_OPEN)

    guest_tok = dang_nhap_lay_token(client, guest_mem.email)

    # GUESTS gọi recognize phải bị chặn 403
    res = client.post(
        f"/api/sessions/{session.id}/recognize",
        headers={"Authorization": f"Bearer {guest_tok}"},
        json={"imageBase64": "dummy", "clientTimestamp": 1000},
    )
    assert res.status_code == 403


# ===========================================================================
# 3. TÌNH HUỐNG 3: OPERATIONS gọi confirm_session, patch_attendance -> 403
# ===========================================================================

def test_tinh_huong_3_operations_goi_confirm_va_patch_attendance_bi_403(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ops = tao_user(session_test, "Vận Hành", "ops@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    student = tao_user(session_test, "Sinh Viên", "sv@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    event = tao_su_kien(session_test, lead.id, is_published=True)
    tao_thanh_vien(session_test, event.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)
    session = tao_phien(session_test, event.id, status=SESSION_STATUS_CLOSED)
    tao_dang_ky(session_test, event.id, student.id)
    att = tao_attendance(session_test, session.id, student.id, status=ATTENDANCE_STATUS_ABSENT)

    ops_tok = dang_nhap_lay_token(client, ops.email)

    # 1. OPERATIONS gọi confirm_session -> 403
    res = client.post(
        f"/api/sessions/{session.id}/confirm",
        headers={"Authorization": f"Bearer {ops_tok}"},
    )
    assert res.status_code == 403

    # Đặt phiên sang CONFIRMED để test patch_attendance
    with session_test() as s:
        s_obj = s.query(CheckinSession).filter(CheckinSession.id == session.id).first()
        s_obj.status = SESSION_STATUS_CONFIRMED
        s.commit()

    # 2. OPERATIONS gọi patch_attendance -> 403
    res = client.patch(
        f"/api/attendance/{att.id}",
        headers={"Authorization": f"Bearer {ops_tok}"},
        json={"status": "PRESENT", "reason": "Sửa điểm danh hộ bởi ops"},
    )
    assert res.status_code == 403


# ===========================================================================
# 4. TÌNH HUỐNG 4: Bỏ thành viên khi đang đăng nhập -> request kế tiếp 403
# ===========================================================================

def test_tinh_huong_4_bo_thanh_vien_mat_quyen_ngay_lap_tuc(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ops = tao_user(session_test, "Vận Hành", "ops@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    event = tao_su_kien(session_test, lead.id, is_published=True)
    mem = tao_thanh_vien(session_test, event.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)

    ops_tok = dang_nhap_lay_token(client, ops.email)
    lead_tok = dang_nhap_lay_token(client, lead.email)

    # Ban đầu ops xem được chi tiết sự kiện
    res = client.get(f"/api/events/{event.id}", headers={"Authorization": f"Bearer {ops_tok}"})
    assert res.status_code == 200

    # Trưởng ban xóa thành viên ops
    res_del = client.delete(
        f"/api/events/{event.id}/members/{mem.id}",
        headers={"Authorization": f"Bearer {lead_tok}"},
    )
    assert res_del.status_code == 204

    # Request kế tiếp của ops bằng token cũ lập tức bị 403
    res_next = client.get(f"/api/events/{event.id}", headers={"Authorization": f"Bearer {ops_tok}"})
    assert res_next.status_code == 403


# ===========================================================================
# 5. TÌNH HUỐNG 5: Thu quyền Người quản lý khi còn là thành viên sự kiện chưa kết thúc
#    Từ BR-51 sửa (docs/09 mục 6) thành viên không cần ORGANIZER -> thu quyền được, vẫn ở ban tổ chức.
# ===========================================================================

def test_tinh_huong_5_thu_quyen_organizer_van_la_thanh_vien(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ops = tao_user(session_test, "Vận Hành", "ops@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    admin = tao_user(session_test, "Admin", "admin@dau.edu.vn", roles=[ROLE_ADMIN])
    event = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=1, duration_hours=4)
    tao_thanh_vien(session_test, event.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)

    admin_tok = dang_nhap_lay_token(client, admin.email)
    res = client.post(
        f"/api/users/{ops.id}/organizer",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"grant": False, "reason": "Thu quyền người quản lý của ops"},
    )
    assert res.status_code == 200, res.text
    assert res.json()["roles"] == [ROLE_PARTICIPANT]

    # Vẫn là Nhóm Check-in của sự kiện: xem được, mở phiên được; không tạo được sự kiện mới.
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, ops.email)}"}
    assert client.get(f"/api/events/{event.id}", headers=h).status_code == 200
    assert client.post(f"/api/events/{event.id}/session", headers=h).status_code != 403
    assert client.post("/api/events", headers=h, json={}).status_code == 403


# ===========================================================================
# 6. TÌNH HUỐNG 6: Đổi Trưởng ban sang thành viên -> xóa dòng thành viên
# ===========================================================================

def test_tinh_huong_6_doi_truong_ban_sang_thanh_vien_xoa_dong_thanh_vien(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban Cũ", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ops = tao_user(session_test, "Vận Hành Mới", "ops@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    admin = tao_user(session_test, "Admin", "admin@dau.edu.vn", roles=[ROLE_ADMIN])
    event = tao_su_kien(session_test, lead.id, is_published=True)
    tao_thanh_vien(session_test, event.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)

    admin_tok = dang_nhap_lay_token(client, admin.email)

    # Đổi Trưởng ban sang ops
    res = client.put(
        f"/api/events/{event.id}/organizer",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"organizerId": ops.id, "reason": "Bàn giao chức Trưởng ban cho thành viên"},
    )
    assert res.status_code == 200
    assert res.json()["organizerId"] == ops.id

    # Kiểm tra trong DB: ops không còn dòng trong event_members
    with session_test() as s:
        cnt = s.query(EventMember).filter(EventMember.event_id == event.id, EventMember.user_id == ops.id).count()
        assert cnt == 0


# ===========================================================================
# 7. TÌNH HUỐNG 7: Thành viên tự check-in thủ công, tự xác minh, tự sửa -> 403
# ===========================================================================

def test_tinh_huong_7_thanh_vien_tu_checkin_tu_xac_minh_tu_sua_bi_403(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ops = tao_user(session_test, "Vận Hành Có ĐK", "ops@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    event = tao_su_kien(session_test, lead.id, is_published=True)
    tao_thanh_vien(session_test, event.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)
    session = tao_phien(session_test, event.id, status=SESSION_STATUS_OPEN)
    tao_dang_ky(session_test, event.id, ops.id)
    att = tao_attendance(session_test, session.id, ops.id, status=ATTENDANCE_STATUS_ABSENT)

    ops_tok = dang_nhap_lay_token(client, ops.email)

    # 1. Thành viên tự check-in thủ công cho chính mình -> 403 (BR-53)
    res_manual = client.post(
        f"/api/sessions/{session.id}/attendance/manual",
        headers={"Authorization": f"Bearer {ops_tok}"},
        json={"participantId": ops.id, "manualReason": "MANUAL_CHOICE", "reasonNote": "Tự điểm danh"},
    )
    assert res_manual.status_code == 403

    # Tạo ca xác minh danh tính cho ops
    with session_test() as s:
        # Cần FaceProfile để không vỡ _kiem_tra_chung_xac_minh
        fp = FaceProfile(
            user_id=ops.id,
            status=FACE_PROFILE_ACTIVE,
            version=1,
            has_consent=True,
            updated_at=utcnow(),
        )
        s.add(fp)
        ver = IdentityVerification(
            session_id=session.id,
            participant_id=ops.id,
            similarity=0.3,
            status=IDENTITY_VERIFICATION_STATUS_PENDING,
            created_at=utcnow(),
        )
        s.add(ver)
        s.commit()
        ver_id = ver.id

    # 2. Thành viên tự xác minh match cho chính mình -> 403 (BR-53)
    res_match = client.post(
        f"/api/sessions/{session.id}/verifications/{ver_id}/match",
        headers={"Authorization": f"Bearer {ops_tok}"},
    )
    assert res_match.status_code == 403

    # 3. Đóng và xác nhận phiên, thử tự sửa kết quả
    with session_test() as s:
        sess_obj = s.query(CheckinSession).filter(CheckinSession.id == session.id).first()
        sess_obj.status = SESSION_STATUS_CONFIRMED
        s.commit()

    res_patch = client.patch(
        f"/api/attendance/{att.id}",
        headers={"Authorization": f"Bearer {ops_tok}"},
        json={"status": "PRESENT", "reason": "Tự sửa kết quả của mình"},
    )
    assert res_patch.status_code == 403


# ===========================================================================
# 8. TÌNH HUỐNG 8: OPERATIONS đọc danh sách đăng ký -> email is None
# ===========================================================================

def test_tinh_huong_8_operations_doc_dang_ky_email_null(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ops = tao_user(session_test, "Vận Hành", "ops@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    guests = tao_user(session_test, "Mời Khách", "guests@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    student = tao_user(session_test, "Sinh Viên 1", "sv1@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    event = tao_su_kien(session_test, lead.id, is_published=True)
    tao_thanh_vien(session_test, event.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)
    tao_thanh_vien(session_test, event.id, guests.id, EVENT_TEAM_GUESTS, lead.id)
    tao_dang_ky(session_test, event.id, student.id)

    ops_tok = dang_nhap_lay_token(client, ops.email)
    guests_tok = dang_nhap_lay_token(client, guests.email)
    lead_tok = dang_nhap_lay_token(client, lead.email)

    # 1. OPERATIONS đọc -> email là None (bảo vệ quyền riêng tư theo BR-58 & docs/08 mục 4, 6)
    res_ops = client.get(f"/api/events/{event.id}/registrations", headers={"Authorization": f"Bearer {ops_tok}"})
    assert res_ops.status_code == 200
    items_ops = res_ops.json()
    assert len(items_ops) == 1
    assert items_ops[0]["email"] is None

    # 2. GUESTS đọc -> có email
    res_guests = client.get(f"/api/events/{event.id}/registrations", headers={"Authorization": f"Bearer {guests_tok}"})
    assert res_guests.status_code == 200
    items_guests = res_guests.json()
    assert len(items_guests) == 1
    assert items_guests[0]["email"] == "sv1@dau.edu.vn"

    # 3. Trưởng ban đọc -> có email
    res_lead = client.get(f"/api/events/{event.id}/registrations", headers={"Authorization": f"Bearer {lead_tok}"})
    assert res_lead.status_code == 200
    items_lead = res_lead.json()
    assert len(items_lead) == 1
    assert items_lead[0]["email"] == "sv1@dau.edu.vn"


# ===========================================================================
# 9. TÌNH HUỐNG 18: Quyền tài khoản dau_app_quyen trên bảng event_members
# ===========================================================================

def test_tinh_huong_18_dau_app_quyen_tren_event_members(engine_test: Engine) -> None:
    """Tài khoản thuộc nhóm dau_app_quyen được SELECT, INSERT, UPDATE, DELETE nhưng KHÔNG TRUNCATE trên event_members."""
    ten = f"dau_app_thu_{uuid.uuid4().hex[:8]}"
    mat_khau = "MatKhauTam123!"
    ten_csdl = make_url(settings.DATABASE_URL_TEST).database

    raw = engine_test.raw_connection()
    try:
        cur = raw.cursor()
        cur.execute(sql.SQL("CREATE ROLE {} LOGIN PASSWORD {} IN ROLE {}").format(
            sql.Identifier(ten), sql.Literal(mat_khau), sql.Identifier(NHOM_QUYEN_APP)))
        cur.execute(sql.SQL("GRANT CONNECT ON DATABASE {} TO {}").format(
            sql.Identifier(ten_csdl), sql.Identifier(ten)))
        raw.commit()
    finally:
        raw.close()

    engine_app = create_engine(make_url(settings.DATABASE_URL_TEST).set(username=ten, password=mat_khau))

    try:
        with engine_app.connect() as c:
            # 1. SELECT được
            c.execute(text("SELECT count(*) FROM event_members"))
            # 2. INSERT được (kiểm tra kế hoạch query với WHERE false)
            c.execute(text("INSERT INTO event_members SELECT * FROM event_members WHERE false"))
            # 3. UPDATE được
            c.execute(text("UPDATE event_members SET team = team WHERE false"))
            # 4. DELETE được
            c.execute(text("DELETE FROM event_members WHERE false"))

            # 5. TRUNCATE bị từ chối
            truncate_bi_tu_choi = False
            try:
                c.execute(text("TRUNCATE event_members"))
            except ProgrammingError as e:
                truncate_bi_tu_choi = "permission denied" in str(e.orig).lower() or "must be owner" in str(e.orig).lower()
            assert truncate_bi_tu_choi is True
    finally:
        engine_app.dispose()
        with engine_test.connect() as c:
            c.execute(text(f'REVOKE CONNECT ON DATABASE "{ten_csdl}" FROM "{ten}"'))
            c.execute(text(f'DROP ROLE IF EXISTS "{ten}"'))
            c.commit()


# ===========================================================================
# 10. TÌNH HUỐNG 19: Đi đúng đường màn hình bằng token thành viên
# ===========================================================================

def test_tinh_huong_19_di_dung_duong_man_hinh(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Đi đúng đường màn hình: /organizer/events -> lấy id từ phản hồi -> GET detail -> GET members."""
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ops = tao_user(session_test, "Thành Viên Vận Hành", "ops@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    event = tao_su_kien(session_test, lead.id, name="Sự kiện Lễ tốt nghiệp", is_published=True)
    tao_thanh_vien(session_test, event.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)

    ops_tok = dang_nhap_lay_token(client, ops.email)

    # 1. MH-20: Thành viên mở danh sách sự kiện của mình (GET /organizer/events)
    res_list = client.get("/api/organizer/events", headers={"Authorization": f"Bearer {ops_tok}"})
    assert res_list.status_code == 200
    events_data = res_list.json()
    assert len(events_data) >= 1

    # Lấy id từ chính phản hồi (không lấy trực tiếp từ CSDL)
    event_id_from_resp = events_data[0]["id"]
    assert event_id_from_resp == event.id
    assert events_data[0]["myAccess"] == "OPERATIONS"

    # 2. MH-22: Mở chi tiết sự kiện bằng id lấy được
    res_detail = client.get(f"/api/events/{event_id_from_resp}", headers={"Authorization": f"Bearer {ops_tok}"})
    assert res_detail.status_code == 200
    detail_data = res_detail.json()
    assert detail_data["name"] == "Sự kiện Lễ tốt nghiệp"
    assert detail_data["myAccess"] == "OPERATIONS"

    # 3. MH-22 Ban tổ chức: Mở thẻ Ban tổ chức
    res_members = client.get(f"/api/events/{event_id_from_resp}/members", headers={"Authorization": f"Bearer {ops_tok}"})
    assert res_members.status_code == 200
    members = res_members.json()
    assert len(members) == 1
    assert members[0]["fullName"] == "Thành Viên Vận Hành"
    assert members[0]["team"] == "OPERATIONS"


# ===========================================================================
# 11. CÁC API THÀNH VIÊN CHI TIẾT (Candidate, Add, Update, Remove)
# ===========================================================================

def test_api_thanh_vien_crud_va_candidates(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    c1 = tao_user(session_test, "Nguyễn Văn An", "an@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    c2 = tao_user(session_test, "Trần Thị Bình", "binh@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    admin = tao_user(session_test, "Admin Quản Trị", "admin@dau.edu.vn", roles=[ROLE_ADMIN])
    student = tao_user(session_test, "Sinh Viên Thuần", "sv@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    khach = tao_user(session_test, "Khách Ngoài Trường", "khach@truong-ngoai.test", roles=[ROLE_PARTICIPANT])
    with session_test() as s_:
        kh = s_.get(User, khach.id)
        assert kh is not None
        kh.is_guest = True
        s_.commit()

    lead_tok = dang_nhap_lay_token(client, lead.email)
    admin_tok = dang_nhap_lay_token(client, admin.email)

    event = tao_su_kien(session_test, lead.id, is_published=True)

    # 1. Tìm ứng viên (GET /events/{id}/member-candidates)
    res_cand = client.get(f"/api/events/{event.id}/member-candidates", headers={"Authorization": f"Bearer {lead_tok}"})
    assert res_cand.status_code == 200
    cand_data = res_cand.json()
    cand_ids = [c["id"] for c in cand_data]
    assert c1.id in cand_ids
    assert c2.id in cand_ids
    # BR-51 sửa (docs/09 mục 6): sinh viên là ứng viên; loại Admin, chính Trưởng ban, tài khoản khách
    assert student.id in cand_ids
    assert admin.id not in cand_ids
    assert lead.id not in cand_ids
    assert khach.id not in cand_ids

    # Tìm kiếm theo từ khóa
    res_search = client.get(f"/api/events/{event.id}/member-candidates?search=Bình", headers={"Authorization": f"Bearer {lead_tok}"})
    assert res_search.status_code == 200
    assert len(res_search.json()) == 1
    assert res_search.json()[0]["fullName"] == "Trần Thị Bình"

    # 2. Thêm thành viên (POST /events/{id}/members)
    # Thêm tài khoản khách -> 422
    res_bad = client.post(
        f"/api/events/{event.id}/members",
        headers={"Authorization": f"Bearer {lead_tok}"},
        json={"userId": khach.id, "team": "OPERATIONS"},
    )
    assert res_bad.status_code == 422

    # Thêm c1 vào OPERATIONS -> 201
    res_add1 = client.post(
        f"/api/events/{event.id}/members",
        headers={"Authorization": f"Bearer {lead_tok}"},
        json={"userId": c1.id, "team": "OPERATIONS"},
    )
    assert res_add1.status_code == 201
    m1 = res_add1.json()
    assert m1["userId"] == c1.id
    assert m1["team"] == "OPERATIONS"

    # Thêm lại c1 -> 409 Conflict
    res_dup = client.post(
        f"/api/events/{event.id}/members",
        headers={"Authorization": f"Bearer {lead_tok}"},
        json={"userId": c1.id, "team": "GUESTS"},
    )
    assert res_dup.status_code == 409

    # Sau khi c1 đã thêm, kiểm tra c1 biến mất khỏi member-candidates
    res_cand_after = client.get(f"/api/events/{event.id}/member-candidates", headers={"Authorization": f"Bearer {lead_tok}"})
    assert c1.id not in [c["id"] for c in res_cand_after.json()]

    # 3. Sửa nhóm thành viên (PATCH /events/{id}/members/{id})
    res_patch = client.patch(
        f"/api/events/{event.id}/members/{m1['id']}",
        headers={"Authorization": f"Bearer {lead_tok}"},
        json={"team": "GUESTS"},
    )
    assert res_patch.status_code == 200
    assert res_patch.json()["team"] == "GUESTS"

    # Nhóm không hợp lệ -> 422
    res_patch_invalid = client.patch(
        f"/api/events/{event.id}/members/{m1['id']}",
        headers={"Authorization": f"Bearer {lead_tok}"},
        json={"team": "INVALID_TEAM"},
    )
    assert res_patch_invalid.status_code == 422

    # 4. Xóa thành viên (DELETE /events/{id}/members/{id})
    res_del = client.delete(
        f"/api/events/{event.id}/members/{m1['id']}",
        headers={"Authorization": f"Bearer {lead_tok}"},
    )
    assert res_del.status_code == 204

    # Xóa lại -> 404
    res_del_404 = client.delete(
        f"/api/events/{event.id}/members/{m1['id']}",
        headers={"Authorization": f"Bearer {lead_tok}"},
    )
    assert res_del_404.status_code == 404


def test_su_kien_da_ket_thuc_khong_doi_thanh_vien(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """BR-50: Sự kiện đã kết thúc thì không thêm, sửa, xóa thành viên -> 422."""
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    c1 = tao_user(session_test, "Thành Viên", "c1@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    event = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=-10, duration_hours=2)
    mem = tao_thanh_vien(session_test, event.id, c1.id, EVENT_TEAM_OPERATIONS, lead.id)

    lead_tok = dang_nhap_lay_token(client, lead.email)

    # Thêm -> 422
    res_add = client.post(
        f"/api/events/{event.id}/members",
        headers={"Authorization": f"Bearer {lead_tok}"},
        json={"userId": c1.id, "team": "GUESTS"},
    )
    assert res_add.status_code == 422

    # Sửa -> 422
    res_update = client.patch(
        f"/api/events/{event.id}/members/{mem.id}",
        headers={"Authorization": f"Bearer {lead_tok}"},
        json={"team": "GUESTS"},
    )
    assert res_update.status_code == 422

    # Xóa -> 422
    res_del = client.delete(
        f"/api/events/{event.id}/members/{mem.id}",
        headers={"Authorization": f"Bearer {lead_tok}"},
    )
    assert res_del.status_code == 422


# Ma trận quyền đủ endpoint docs/08 mục 6 + 5 endpoint thành viên: tests/test_ban_to_chuc_ma_tran.py
