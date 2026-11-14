"""Kiểm thử Chức năng Quà tặng sự kiện và Xóa khách mời hết hạn (T3 - BR-53, BR-54, BR-55, BR-57)."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import uuid

from fastapi.testclient import TestClient
from psycopg import sql
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.time import lui_thang, utcnow
from app.main import app as fastapi_app
from app.models.audit_log import (
    ACTION_GIFT_GIVE,
    ACTION_GIFT_REVOKE,
    TARGET_TYPE_EVENT,
    AuditLog,
)
from app.models.event import Event, VENUE_TYPE_INDOOR
from app.models.event_gift_receipt import EventGiftReceipt
from app.models.event_invitation import (
    EventInvitation,
    INVITATION_STATUS_ATTENDED,
    INVITATION_STATUS_GIFT_RECEIVED,
    INVITATION_STATUS_INVITED,
    INVITATION_STATUS_REGISTERED,
)
from app.models.event_member import EVENT_TEAM_GUESTS
from app.models.session import (
    ATTENDANCE_STATUS_ABSENT,
    ATTENDANCE_STATUS_PRESENT,
    SESSION_STATUS_OPEN,
)
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT
from app.services.invitation_retention_service import don_khach_moi_het_han
from tests.test_ban_to_chuc import (  # noqa: F401
    NHOM_QUYEN_APP,
    clean_db,
    dang_nhap_lay_token,
    tao_attendance,
    tao_dang_ky,
    tao_phien,
    tao_su_kien,
    tao_thanh_vien,
    tao_user,
)

NOW = datetime(2026, 11, 20, 10, 0, 0, tzinfo=timezone.utc)


def _bat_qua_su_kien(session_test: sessionmaker[Session], event_id: str, gift_quantity: int | None = None) -> None:
    with session_test() as s:
        ev = s.query(Event).filter(Event.id == event_id).first()
        assert ev is not None
        ev.has_gifts = True
        ev.gift_quantity = gift_quantity
        s.commit()


# ===========================================================================
# 1. TÌNH HUỐNG 7: Thành viên GUESTS tự phát quà cho mình -> 403 (BR-53)
# ===========================================================================
def test_tinh_huong_7_thanh_vien_tu_phat_qua_cho_minh(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Thành viên ban tổ chức (GUESTS) có mặt tại sự kiện tự phát quà cho mình -> 403."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.th7@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    guests = tao_user(session_test, "Mời Khách", "guests.th7@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    _bat_qua_su_kien(session_test, ev.id, gift_quantity=50)

    tao_thanh_vien(session_test, ev.id, guests.id, EVENT_TEAM_GUESTS, lead.id)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tao_dang_ky(session_test, ev.id, guests.id)
    tao_attendance(session_test, phien.id, guests.id, status=ATTENDANCE_STATUS_PRESENT)

    tok_g = dang_nhap_lay_token(client, guests.email)
    res = client.post(
        f"/api/events/{ev.id}/gifts",
        headers={"Authorization": f"Bearer {tok_g}"},
        json={"participantId": guests.id},
    )
    assert res.status_code == 403
    assert "Không được tự phát quà cho chính mình" in res.json().get("message", "")


# ===========================================================================
# 2. TÌNH HUỐNG 9: Mốc thứ 4 GIFT_RECEIVED của khách mời
# ===========================================================================
def test_tinh_huong_9_moc_thu_4_gift_received(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Khách mời đi đủ 4 mốc: INVITED -> REGISTERED -> ATTENDED -> GIFT_RECEIVED."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.th9@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    guests = tao_user(session_test, "Mời Khách", "guests.th9@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    _bat_qua_su_kien(session_test, ev.id, gift_quantity=50)
    tao_thanh_vien(session_test, ev.id, guests.id, EVENT_TEAM_GUESTS, lead.id)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)

    tok_g = dang_nhap_lay_token(client, guests.email)
    h_g = {"Authorization": f"Bearer {tok_g}"}

    # Bước 1: Mời khách (email chữ thường)
    email_moi = "khach.vip@truong-ngoai.test"
    with session_test() as s:
        inv = EventInvitation(
            id=str(uuid.uuid4()),
            event_id=ev.id,
            full_name="Khách VIP",
            email=email_moi,
            organization="Đơn Vị Khách",
            created_by_id=lead.id,
            created_at=utcnow(),
            updated_at=utcnow(),
        )
        s.add(inv)
        s.commit()
        inv_id = inv.id

    # Đọc lại mốc 1 -> INVITED
    res1 = client.get(f"/api/events/{ev.id}/invitations", headers=h_g)
    assert res1.status_code == 200
    row1 = next(r for r in res1.json() if r["id"] == inv_id)
    assert row1["status"] == INVITATION_STATUS_INVITED

    # Bước 2: Khách đăng ký với email viết HOA khác biệt (BR-54 so khớp lower)
    email_dang_ky = "Khach.Vip@truong-ngoai.test"
    u_khach = tao_user(session_test, "Khách VIP ĐK", email_dang_ky, roles=[ROLE_PARTICIPANT])
    tao_dang_ky(session_test, ev.id, u_khach.id)

    # Đọc lại mốc 2 -> REGISTERED
    res2 = client.get(f"/api/events/{ev.id}/invitations", headers=h_g)
    assert res2.status_code == 200
    row2 = next(r for r in res2.json() if r["id"] == inv_id)
    assert row2["status"] == INVITATION_STATUS_REGISTERED

    # Bước 3: Check-in thủ công -> ATTENDED
    tao_attendance(session_test, phien.id, u_khach.id, status=ATTENDANCE_STATUS_PRESENT)

    # Đọc lại mốc 3 -> ATTENDED
    res3 = client.get(f"/api/events/{ev.id}/invitations", headers=h_g)
    assert res3.status_code == 200
    row3 = next(r for r in res3.json() if r["id"] == inv_id)
    assert row3["status"] == INVITATION_STATUS_ATTENDED

    # Bước 4: Phát quà -> GIFT_RECEIVED
    res_phat = client.post(
        f"/api/events/{ev.id}/gifts",
        headers=h_g,
        json={"participantId": u_khach.id},
    )
    assert res_phat.status_code == 201

    # Đọc lại mốc 4 -> GIFT_RECEIVED
    res4 = client.get(f"/api/events/{ev.id}/invitations", headers=h_g)
    assert res4.status_code == 200
    row4 = next(r for r in res4.json() if r["id"] == inv_id)
    assert row4["status"] == INVITATION_STATUS_GIFT_RECEIVED


# ===========================================================================
# 3. TÌNH HUỐNG 11: Người ABSENT, sự kiện chưa bật quà, nhận lần hai
# ===========================================================================
def test_tinh_huong_11_nguoi_absent(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Người có trạng thái ABSENT (chưa check-in) -> 422."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.th11a@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    sv = tao_user(session_test, "Sinh Viên Vắng", "sv.absent@dau.test", roles=[ROLE_PARTICIPANT])
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    _bat_qua_su_kien(session_test, ev.id, gift_quantity=50)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tao_dang_ky(session_test, ev.id, sv.id)
    tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_ABSENT)

    tok = dang_nhap_lay_token(client, lead.email)
    res = client.post(
        f"/api/events/{ev.id}/gifts",
        headers={"Authorization": f"Bearer {tok}"},
        json={"participantId": sv.id},
    )
    assert res.status_code == 422
    assert "chưa check-in" in res.json().get("message", "")


def test_tinh_huong_11_chua_bat_qua(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Sự kiện chưa bật tính năng quà tặng -> 422."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.th11b@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    sv = tao_user(session_test, "Sinh Viên Có Mặt", "sv.present@dau.test", roles=[ROLE_PARTICIPANT])
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    # Chưa bật quà: has_gifts = False mặc định
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tao_dang_ky(session_test, ev.id, sv.id)
    tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)

    tok = dang_nhap_lay_token(client, lead.email)
    res = client.post(
        f"/api/events/{ev.id}/gifts",
        headers={"Authorization": f"Bearer {tok}"},
        json={"participantId": sv.id},
    )
    assert res.status_code == 422
    assert "chưa bật" in res.json().get("message", "")


def test_tinh_huong_11_nhan_lan_hai(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Người đã nhận quà gọi phát quà lần hai -> 409 kèm giờ nhận."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.th11c@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    sv = tao_user(session_test, "Sinh Viên", "sv.double@dau.test", roles=[ROLE_PARTICIPANT])
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    _bat_qua_su_kien(session_test, ev.id, gift_quantity=50)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tao_dang_ky(session_test, ev.id, sv.id)
    tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)

    tok = dang_nhap_lay_token(client, lead.email)
    h = {"Authorization": f"Bearer {tok}"}
    res1 = client.post(f"/api/events/{ev.id}/gifts", headers=h, json={"participantId": sv.id})
    assert res1.status_code == 201

    res2 = client.post(f"/api/events/{ev.id}/gifts", headers=h, json={"participantId": sv.id})
    assert res2.status_code == 409
    msg = res2.json().get("message", "")
    assert "Đã nhận quà lúc" in msg


# ===========================================================================
# 4. TÌNH HUỐNG 12: Còn 1 quà, 4 request đồng thời -> 1 cái 201, 3 cái 409
# ===========================================================================
def test_tinh_huong_12_con_1_qua_bon_request_dong_thoi(
    session_test: sessionmaker[Session],
) -> None:
    """Còn 1 quà, 4 request phát quà đồng thời cho 4 người khác nhau: 1 201, 3 409, CSDL đúng 1 dòng."""
    lead = tao_user(session_test, "Trưởng Ban", f"lead.th12.{uuid.uuid4().hex[:6]}@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    _bat_qua_su_kien(session_test, ev.id, gift_quantity=1)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)

    users = [
        tao_user(session_test, f"SV {i}", f"sv.th12.{i}.{uuid.uuid4().hex[:6]}@dau.test", roles=[ROLE_PARTICIPANT])
        for i in range(4)
    ]
    for u in users:
        tao_dang_ky(session_test, ev.id, u.id)
        tao_attendance(session_test, phien.id, u.id, status=ATTENDANCE_STATUS_PRESENT)

    with TestClient(fastapi_app) as init_client:
        tok = dang_nhap_lay_token(init_client, lead.email)
    h = {"Authorization": f"Bearer {tok}"}

    def _goi_phat(idx: int) -> int:
        with TestClient(fastapi_app) as cl:
            r = cl.post(
                f"/api/events/{ev.id}/gifts",
                headers=h,
                json={"participantId": users[idx].id},
            )
            return r.status_code

    with ThreadPoolExecutor(max_workers=4) as ex:
        statuses = list(ex.map(_goi_phat, range(4)))

    assert statuses.count(201) == 1
    assert statuses.count(409) == 3

    with session_test() as s:
        so_receipt = s.query(EventGiftReceipt).filter(EventGiftReceipt.event_id == ev.id).count()
        assert so_receipt == 1


# ===========================================================================
# 5. TÌNH HUỐNG 13: Hạ số lượng dưới số đã phát, tắt quà khi đã phát
# ===========================================================================
def test_tinh_huong_13_ha_so_luong_va_tat_qua(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Đã phát 2 quà: sửa giftQuantity = 1 -> 422; sửa giftQuantity = 2 -> 200; tắt quà -> 422."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.th13@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    _bat_qua_su_kien(session_test, ev.id, gift_quantity=10)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)

    sv1 = tao_user(session_test, "SV 1", "sv1.th13@dau.test", roles=[ROLE_PARTICIPANT])
    sv2 = tao_user(session_test, "SV 2", "sv2.th13@dau.test", roles=[ROLE_PARTICIPANT])
    for sv in (sv1, sv2):
        tao_dang_ky(session_test, ev.id, sv.id)
        tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)

    tok = dang_nhap_lay_token(client, lead.email)
    h = {"Authorization": f"Bearer {tok}"}
    client.post(f"/api/events/{ev.id}/gifts", headers=h, json={"participantId": sv1.id})
    client.post(f"/api/events/{ev.id}/gifts", headers=h, json={"participantId": sv2.id})

    # Base payload để PATCH event
    def _payload(has_gifts: bool, gift_quantity: int | None) -> dict:
        return {
            "values": {
                "name": ev.name,
                "startsAt": ev.starts_at.isoformat(),
                "endsAt": ev.ends_at.isoformat(),
                "venueName": ev.venue_name,
                "venueType": ev.venue_type,
                "capacity": ev.capacity,
                "registrationDeadline": ev.registration_deadline.isoformat(),
                "audience": ev.audience,
                "hasGifts": has_gifts,
                "giftQuantity": gift_quantity,
            }
        }

    # 1. Hạ số lượng thành 1 (nhỏ hơn 2 đã phát) -> 422
    res_ha = client.patch(f"/api/events/{ev.id}", headers=h, json=_payload(True, 1))
    assert res_ha.status_code == 422
    assert "không được nhỏ hơn" in res_ha.json().get("message", "")

    # 2. Hạ số lượng thành 2 (bằng số đã phát) -> 200
    res_bang = client.patch(f"/api/events/{ev.id}", headers=h, json=_payload(True, 2))
    assert res_bang.status_code == 200

    # 3. Tắt quà khi đã phát -> 422
    res_tat = client.patch(f"/api/events/{ev.id}", headers=h, json=_payload(False, None))
    assert res_tat.status_code == 422
    assert "Đã phát quà, không tắt được" in res_tat.json().get("message", "")


# ===========================================================================
# 6. TÌNH HUỐNG 14: Phát quà xong, kết quả bị sửa thành vắng -> dòng vẫn hiện
# ===========================================================================
def test_tinh_huong_14_phat_qua_roi_sua_thanh_absent(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Đã phát quà, sau đó Trưởng ban sửa kết quả thành ABSENT: dòng vẫn ở rows, status=ABSENT, giftReceived=True."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.th14@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    sv = tao_user(session_test, "Sinh Viên 14", "sv.th14@dau.test", roles=[ROLE_PARTICIPANT])
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    _bat_qua_su_kien(session_test, ev.id, gift_quantity=20)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tao_dang_ky(session_test, ev.id, sv.id)
    rec = tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)

    tok = dang_nhap_lay_token(client, lead.email)
    h = {"Authorization": f"Bearer {tok}"}

    # Phát quà thành công
    res_phat = client.post(f"/api/events/{ev.id}/gifts", headers=h, json={"participantId": sv.id})
    assert res_phat.status_code == 201

    # Đóng phiên, xác nhận phiên
    client.post(f"/api/sessions/{phien.id}/close", headers=h)
    client.post(f"/api/sessions/{phien.id}/confirm", headers=h)

    # Sửa kết quả điểm danh thành ABSENT
    res_sua = client.patch(
        f"/api/attendance/{rec.id}",
        headers=h,
        json={"status": ATTENDANCE_STATUS_ABSENT, "reason": "Sửa thành vắng do phát hiện nhầm"},
    )
    assert res_sua.status_code == 200

    # GET /events/:id/gifts -> dòng vẫn hiện trong rows
    res_list = client.get(f"/api/events/{ev.id}/gifts", headers=h)
    assert res_list.status_code == 200
    rows = res_list.json()["rows"]
    row = next(r for r in rows if r["participantId"] == sv.id)
    assert row["attendanceStatus"] == ATTENDANCE_STATUS_ABSENT
    assert row["giftReceived"] is True
    assert row["givenByName"] == lead.full_name


# ===========================================================================
# 7. TÌNH HUỐNG 17: Dọn dẹp khách mời hết hạn và dry-run (BR-57)
# ===========================================================================
def test_tinh_huong_17_don_khach_moi_het_han_va_dry_run(
    session_test: sessionmaker[Session],
) -> None:
    """Khách mời của sự kiện kết thúc 13 tháng trước bị xóa, 11 tháng trước còn nguyên; dry-run không xóa."""
    with session_test() as s:
        lead = tao_user(session_test, "Trưởng Ban", f"lead.th17.{uuid.uuid4().hex[:6]}@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
        ev_13 = Event(
            code=f"EV-13-{uuid.uuid4().hex[:6].upper()}",
            name="Sự kiện 13 tháng trước",
            starts_at=NOW - timedelta(days=400),
            ends_at=lui_thang(NOW, 13) - timedelta(days=1),
            venue_name="Hội trường",
            venue_type=VENUE_TYPE_INDOOR,
            capacity=100,
            registration_deadline=NOW - timedelta(days=401),
            audience="INTERNAL",
            organizer_id=lead.id,
            published_at=NOW - timedelta(days=405),
        )
        ev_11 = Event(
            code=f"EV-11-{uuid.uuid4().hex[:6].upper()}",
            name="Sự kiện 11 tháng trước",
            starts_at=NOW - timedelta(days=340),
            ends_at=lui_thang(NOW, 11) - timedelta(days=1),
            venue_name="Hội trường",
            venue_type=VENUE_TYPE_INDOOR,
            capacity=100,
            registration_deadline=NOW - timedelta(days=341),
            audience="INTERNAL",
            organizer_id=lead.id,
            published_at=NOW - timedelta(days=345),
        )
        s.add_all([ev_13, ev_11])
        s.flush()

        inv13 = EventInvitation(
            id=str(uuid.uuid4()),
            event_id=ev_13.id,
            full_name="Khách Cũ 13 Tháng",
            email="cu13@truong-ngoai.test",
            organization="Đơn Vị Cũ",
            created_by_id=lead.id,
            created_at=ev_13.starts_at,
            updated_at=ev_13.starts_at,
        )
        inv11 = EventInvitation(
            id=str(uuid.uuid4()),
            event_id=ev_11.id,
            full_name="Khách Mới 11 Tháng",
            email="moi11@truong-ngoai.test",
            organization="Đơn Vị Mới",
            created_by_id=lead.id,
            created_at=ev_11.starts_at,
            updated_at=ev_11.starts_at,
        )
        s.add_all([inv13, inv11])
        s.commit()
        inv13_id = inv13.id
        inv11_id = inv11.id
        ev13_id = ev_13.id

    # 1. Chạy dry-run -> trả số dòng = 1, nhưng CSDL không đổi
    with session_test() as s:
        kq_dry = don_khach_moi_het_han(db=s, now=NOW, dry_run=True)
        assert kq_dry.dry_run is True
        assert kq_dry.so_dong == 1
        assert ev13_id in kq_dry.event_ids

        # CSDL vẫn còn cả 2 khách mời
        assert s.query(EventInvitation).filter(EventInvitation.id == inv13_id).first() is not None
        assert s.query(EventInvitation).filter(EventInvitation.id == inv11_id).first() is not None

    # 2. Chạy thật -> xóa khách mời 13 tháng, giữ khách mời 11 tháng
    with session_test() as s:
        kq_that = don_khach_moi_het_han(db=s, now=NOW, dry_run=False)
        assert kq_that.dry_run is False
        assert kq_that.so_dong == 1
        assert ev13_id in kq_that.event_ids

        # inv13 đã bị xóa
        assert s.query(EventInvitation).filter(EventInvitation.id == inv13_id).first() is None
        # inv11 vẫn còn nguyên
        assert s.query(EventInvitation).filter(EventInvitation.id == inv11_id).first() is not None


# ===========================================================================
# 8. TÌNH HUỐNG 18: Quyền tài khoản dau_app_quyen trên bảng event_gift_receipts
# ===========================================================================
def test_tinh_huong_18_dau_app_quyen_tren_event_gift_receipts(engine_test: Engine) -> None:
    """Tài khoản thuộc nhóm dau_app_quyen được SELECT, INSERT, UPDATE, DELETE nhưng KHÔNG TRUNCATE trên event_gift_receipts."""
    ten = f"test_role_gift_{uuid.uuid4().hex[:8]}"
    mat_khau = "MatKhau123!gift"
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
            c.execute(text("SELECT count(*) FROM event_gift_receipts"))
            # 2. INSERT được (WHERE false để không vỡ FK)
            c.execute(text("INSERT INTO event_gift_receipts SELECT * FROM event_gift_receipts WHERE false"))
            # 3. UPDATE được
            c.execute(text("UPDATE event_gift_receipts SET given_by_name = given_by_name WHERE false"))
            # 4. DELETE được
            c.execute(text("DELETE FROM event_gift_receipts WHERE false"))

            # 5. TRUNCATE bị từ chối
            truncate_bi_tu_choi = False
            try:
                c.execute(text("TRUNCATE event_gift_receipts"))
            except ProgrammingError as e:
                truncate_bi_tu_choi = (
                    "permission denied" in str(e.orig).lower() or "must be owner" in str(e.orig).lower()
                )
            assert truncate_bi_tu_choi is True
    finally:
        engine_app.dispose()
        with engine_test.connect() as c:
            c.execute(text(f'REVOKE CONNECT ON DATABASE "{ten_csdl}" FROM "{ten}"'))
            c.execute(text(f'DROP ROLE IF EXISTS "{ten}"'))
            c.commit()


# ===========================================================================
# 9. TÌNH HUỐNG 19: Nhánh quà đi đúng đường màn hình
# ===========================================================================
def test_tinh_huong_19_nhanh_qua_di_dung_duong_man_hinh(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """GUESTS: GET /organizer/events -> id -> GET /events/:id -> GET /events/:id/gifts -> participantId -> POST -> DELETE kèm reason."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.th19@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    guests = tao_user(session_test, "Mời Khách", "guests.th19@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    sv = tao_user(session_test, "Sinh Viên Nhận", "sv.th19@dau.test", roles=[ROLE_PARTICIPANT])
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    _bat_qua_su_kien(session_test, ev.id, gift_quantity=30)
    tao_thanh_vien(session_test, ev.id, guests.id, EVENT_TEAM_GUESTS, lead.id)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tao_dang_ky(session_test, ev.id, sv.id)
    tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)

    tok_g = dang_nhap_lay_token(client, guests.email)
    h_g = {"Authorization": f"Bearer {tok_g}"}

    # 1. GET /organizer/events -> lấy id từ phản hồi
    res_my_events = client.get("/api/organizer/events", headers=h_g)
    assert res_my_events.status_code == 200
    events_data = res_my_events.json()
    assert len(events_data) > 0
    target_event = next(e for e in events_data if e["id"] == ev.id)
    event_id = target_event["id"]

    # 2. GET /events/:id -> xem chi tiết
    res_detail = client.get(f"/api/events/{event_id}", headers=h_g)
    assert res_detail.status_code == 200
    assert res_detail.json()["hasGifts"] is True

    # 3. GET /events/:id/gifts -> lấy participantId từ phản hồi
    res_gifts = client.get(f"/api/events/{event_id}/gifts", headers=h_g)
    assert res_gifts.status_code == 200
    gifts_data = res_gifts.json()
    assert gifts_data["summary"]["quantity"] == 30
    assert gifts_data["summary"]["given"] == 0
    assert gifts_data["summary"]["remaining"] == 30
    rows = gifts_data["rows"]
    target_row = next(r for r in rows if r["participantId"] == sv.id)
    assert target_row["giftReceived"] is False
    participant_id = target_row["participantId"]

    # 4. POST /events/:id/gifts -> phát quà
    res_give = client.post(
        f"/api/events/{event_id}/gifts",
        headers=h_g,
        json={"participantId": participant_id},
    )
    assert res_give.status_code == 201

    # Kiểm tra sau khi phát: summary và row đã đổi
    res_gifts_after = client.get(f"/api/events/{event_id}/gifts", headers=h_g)
    assert res_gifts_after.json()["summary"]["given"] == 1
    assert res_gifts_after.json()["summary"]["remaining"] == 29
    row_after = next(r for r in res_gifts_after.json()["rows"] if r["participantId"] == sv.id)
    assert row_after["giftReceived"] is True
    assert row_after["givenByName"] == guests.full_name

    # 5. DELETE /events/:id/gifts/:participantId kèm reason -> thu hồi quà
    res_revoke = client.request(
        "DELETE",
        f"/api/events/{event_id}/gifts/{participant_id}",
        headers=h_g,
        json={"reason": "Thu hồi quà thử nghiệm đường màn hình"},
    )
    assert res_revoke.status_code == 204

    # Kiểm tra sau khi thu hồi: given = 0
    res_gifts_final = client.get(f"/api/events/{event_id}/gifts", headers=h_g)
    assert res_gifts_final.json()["summary"]["given"] == 0
    row_final = next(r for r in res_gifts_final.json()["rows"] if r["participantId"] == sv.id)
    assert row_final["giftReceived"] is False


# ===========================================================================
# 10. KIỂM THỬ BỔ SUNG: Nhật ký thao tác, Schema validation, 400/404 và bảo mật dữ liệu
# ===========================================================================
def test_nhat_ky_gift_give_va_gift_revoke(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Ghi nhật ký GIFT_GIVE và GIFT_REVOKE đúng targetType=Event, targetId, targetLabel và reason."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.log@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    sv = tao_user(session_test, "Sinh Viên Nhật Ký", "sv.log@dau.test", roles=[ROLE_PARTICIPANT])
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    _bat_qua_su_kien(session_test, ev.id, gift_quantity=10)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tao_dang_ky(session_test, ev.id, sv.id)
    tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)

    tok = dang_nhap_lay_token(client, lead.email)
    h = {"Authorization": f"Bearer {tok}"}

    client.post(f"/api/events/{ev.id}/gifts", headers=h, json={"participantId": sv.id})
    client.request(
        "DELETE",
        f"/api/events/{ev.id}/gifts/{sv.id}",
        headers=h,
        json={"reason": "Thu hồi để kiểm tra nhật ký"},
    )

    with session_test() as s:
        log_give = (
            s.query(AuditLog)
            .filter(AuditLog.action == ACTION_GIFT_GIVE, AuditLog.target_id == ev.id)
            .first()
        )
        assert log_give is not None
        assert log_give.target_type == TARGET_TYPE_EVENT
        assert log_give.target_label == f"{ev.code} · {ev.name}"
        assert sv.full_name in log_give.reason

        log_revoke = (
            s.query(AuditLog)
            .filter(AuditLog.action == ACTION_GIFT_REVOKE, AuditLog.target_id == ev.id)
            .first()
        )
        assert log_revoke is not None
        assert log_revoke.target_type == TARGET_TYPE_EVENT
        assert log_revoke.target_label == f"{ev.code} · {ev.name}"
        assert sv.full_name in log_revoke.reason
        assert "Thu hồi để kiểm tra nhật ký" in log_revoke.reason


def test_thu_hoi_qua_thieu_ly_do_hoac_nguoi_chua_nhan(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """Lý do thiếu hoặc dưới 5 ký tự -> 400; người chưa nhận quà -> 404."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.err@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    sv = tao_user(session_test, "Sinh Viên Lỗi", "sv.err@dau.test", roles=[ROLE_PARTICIPANT])
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    _bat_qua_su_kien(session_test, ev.id, gift_quantity=10)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tao_dang_ky(session_test, ev.id, sv.id)
    tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)

    tok = dang_nhap_lay_token(client, lead.email)
    h = {"Authorization": f"Bearer {tok}"}

    # Người chưa nhận quà -> 404
    res_404 = client.request(
        "DELETE",
        f"/api/events/{ev.id}/gifts/{sv.id}",
        headers=h,
        json={"reason": "Lý do hợp lệ trên 5 ký tự"},
    )
    assert res_404.status_code == 404

    # Phát quà
    client.post(f"/api/events/{ev.id}/gifts", headers=h, json={"participantId": sv.id})

    # Lý do rỗng hoặc dưới 5 ký tự -> 400
    res_short = client.request(
        "DELETE",
        f"/api/events/{ev.id}/gifts/{sv.id}",
        headers=h,
        json={"reason": "1234"},
    )
    assert res_short.status_code == 400

    res_empty = client.request(
        "DELETE",
        f"/api/events/{ev.id}/gifts/{sv.id}",
        headers=h,
        json={"reason": "   "},
    )
    assert res_empty.status_code == 400


def test_get_gifts_khong_lo_email_va_mssv(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    """GET /events/:id/gifts không chứa các trường email, studentCode ở bất kỳ dòng nào (đúng 8 trường)."""
    lead = tao_user(session_test, "Trưởng Ban", "lead.secure@dau.test", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    sv = tao_user(session_test, "Sinh Viên Secure", "sv.secure@dau.test", student_code="20240001", roles=[ROLE_PARTICIPANT])
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    _bat_qua_su_kien(session_test, ev.id, gift_quantity=10)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tao_dang_ky(session_test, ev.id, sv.id)
    tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)

    tok = dang_nhap_lay_token(client, lead.email)
    h = {"Authorization": f"Bearer {tok}"}

    res = client.get(f"/api/events/{ev.id}/gifts", headers=h)
    assert res.status_code == 200
    data = res.json()
    assert "rows" in data
    assert len(data["rows"]) == 1
    row = data["rows"][0]

    # Kiểm tra đúng 8 trường
    cac_truong_mong_doi = {
        "participantId",
        "fullName",
        "organization",
        "isGuest",
        "attendanceStatus",
        "giftReceived",
        "givenAt",
        "givenByName",
    }
    assert set(row.keys()) == cac_truong_mong_doi
    assert "email" not in row
    assert "studentCode" not in row

