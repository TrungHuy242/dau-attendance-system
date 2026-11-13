"""Kiểm thử Chức năng Khách mời sự kiện (docs/08 mục 5, 7, 10 - T2).

Bao gồm:
- Tình huống 8 (phần khách mời): OPERATIONS đọc danh sách email null, GUESTS và Trưởng ban thấy email.
- Tình huống 9 (3 mốc đầu): INVITED -> REGISTERED -> ATTENDED (đọc lại qua GET) và Hủy đăng ký -> quay về INVITED.
- Tình huống 10: Khách mời chưa đăng ký không đổi registeredCount và không nhận diện ACCEPTED.
- Tình huống 18: Quyền tài khoản dau_app_quyen trên bảng event_invitations.
- Tình huống 19: GUESTS đi đúng đường màn hình từ danh sách sự kiện tới xóa khách mời.
- Nhập danh sách: đủ nhánh dòng hợp lệ, sai, trùng trong lô, trùng CSDL, và vượt quá 200 dòng -> 422.
- Các ca lỗi nghiệp vụ khác: trùng email 409, khách mời sự kiện khác 404.
"""

import uuid

from fastapi.testclient import TestClient
from psycopg import sql
from sqlalchemy import create_engine, func, text
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.time import utcnow
from app.models.event import AUDIENCE_PUBLIC, Event
from app.models.event_invitation import (
    EventInvitation,
    INVITATION_STATUS_ATTENDED,
    INVITATION_STATUS_INVITED,
    INVITATION_STATUS_REGISTERED,
)
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS
from app.models.face_profile import FACE_PROFILE_ACTIVE
from app.models.session import (
    AttendanceRecord,
    SESSION_STATUS_OPEN,
)
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT, User
from tests.test_ban_to_chuc import (
    NHOM_QUYEN_APP,
    clean_db,  # noqa: F401
    dang_nhap_lay_token,
    tao_dang_ky,
    tao_phien,
    tao_su_kien,
    tao_thanh_vien,
    tao_user,
)
from tests.test_recognize import (
    FakeFaceEngine,
    FakeLivenessEngine,
    fake_face_engine,  # noqa: F401
    fake_liveness_engine,  # noqa: F401
    gan_ho_so_khuon_mat,
    sample_image_base64,
    tao_vector,
)


# ===========================================================================
# 1. TÌNH HUỐNG 8: OPERATIONS đọc danh sách email null, GUESTS & LEAD thấy email
# ===========================================================================
def test_tinh_huong_8_phan_khach_moi_operations_doc_email_null(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ops = tao_user(session_test, "Vận Hành", "ops@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    guests = tao_user(session_test, "Mời Khách", "guests@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])

    ev = tao_su_kien(session_test, lead.id, is_published=True)
    tao_thanh_vien(session_test, ev.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)
    tao_thanh_vien(session_test, ev.id, guests.id, EVENT_TEAM_GUESTS, lead.id)

    # Thêm 2 khách mời vào sự kiện
    with session_test() as s:
        s.add_all([
            EventInvitation(
                id=str(uuid.uuid4()), event_id=ev.id, full_name="Khách A",
                email="khach.a@truong-ngoai.test", organization="Trường A", created_by_id=lead.id,
                created_at=utcnow(), updated_at=utcnow(),
            ),
            EventInvitation(
                id=str(uuid.uuid4()), event_id=ev.id, full_name="Khách B",
                email="khach.b@truong-ngoai.test", organization="Trường B", created_by_id=guests.id,
                created_at=utcnow(), updated_at=utcnow(),
            ),
        ])
        s.commit()

    lead_tok = dang_nhap_lay_token(client, lead.email)
    guests_tok = dang_nhap_lay_token(client, guests.email)
    ops_tok = dang_nhap_lay_token(client, ops.email)

    url = f"/api/events/{ev.id}/invitations"

    # Trưởng ban xem: thấy đủ email
    res_lead = client.get(url, headers={"Authorization": f"Bearer {lead_tok}"})
    assert res_lead.status_code == 200
    rows_lead = res_lead.json()
    assert len(rows_lead) == 2
    assert all(r["email"] is not None for r in rows_lead)
    assert {r["email"] for r in rows_lead} == {"khach.a@truong-ngoai.test", "khach.b@truong-ngoai.test"}

    # Nhóm Mời khách (GUESTS) xem: thấy đủ email
    res_guests = client.get(url, headers={"Authorization": f"Bearer {guests_tok}"})
    assert res_guests.status_code == 200
    rows_guests = res_guests.json()
    assert len(rows_guests) == 2
    assert all(r["email"] is not None for r in rows_guests)

    # Nhóm Vận hành (OPERATIONS) xem: email luôn là None (null) ở mọi dòng
    res_ops = client.get(url, headers={"Authorization": f"Bearer {ops_tok}"})
    assert res_ops.status_code == 200
    rows_ops = res_ops.json()
    assert len(rows_ops) == 2
    assert all(r["email"] is None for r in rows_ops)
    assert all(r["fullName"] is not None for r in rows_ops)
    assert all(r["organization"] is not None for r in rows_ops)


# ===========================================================================
# 2. TÌNH HUỐNG 9: 3 mốc đầu (INVITED -> REGISTERED -> ATTENDED) & HỦY ĐĂNG KÝ
# ===========================================================================
def test_tinh_huong_9_ba_moc_dau_va_huy_dang_ky(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    lead_tok = dang_nhap_lay_token(client, lead.email)
    h_lead = {"Authorization": f"Bearer {lead_tok}"}

    ev = tao_su_kien(session_test, lead.id, is_published=True)
    with session_test() as s:
        e = s.query(Event).filter(Event.id == ev.id).first()
        e.audience = AUDIENCE_PUBLIC
        s.commit()
    session = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)

    # 1. Tạo khách mời bằng email có chữ HOA: Khach.Moi@truong-ngoai.test -> mốc INVITED
    res_add = client.post(
        f"/api/events/{ev.id}/invitations",
        headers=h_lead,
        json={
            "fullName": "Khách Mời A",
            "email": "Khach.Moi@truong-ngoai.test",
            "organization": "Trường ĐH Bách Khoa",
            "note": "Khách mời danh dự",
        },
    )
    assert res_add.status_code == 201
    inv_id = res_add.json()["id"]

    # Đọc lại danh sách qua GET /events/:id/invitations
    res_list_1 = client.get(f"/api/events/{ev.id}/invitations", headers=h_lead)
    assert res_list_1.status_code == 200
    item_1 = next(r for r in res_list_1.json() if r["id"] == inv_id)
    assert item_1["email"] == "khach.moi@truong-ngoai.test"
    assert item_1["status"] == INVITATION_STATUS_INVITED

    # 2. Đăng ký qua biểu mẫu khách: POST /public/events/:id/guest-registrations
    # Dùng email chữ thường: khach.moi@truong-ngoai.test
    res_reg = client.post(
        f"/api/public/events/{ev.id}/guest-registrations",
        json={
            "fullName": "Khách Mời A",
            "email": "khach.moi@truong-ngoai.test",
            "organization": "Trường ĐH Bách Khoa",
        },
    )
    assert res_reg.status_code == 201

    # Để kiểm tra quy tắc lower(users.email) = event_invitations.email (docs/08 mục 4):
    # Cập nhật trực tiếp email của user trong DB thành chữ HOA
    with session_test() as s:
        s.execute(
            text("UPDATE users SET email = 'KHACH.MOI@TRUONG-NGOAI.TEST' WHERE email = 'khach.moi@truong-ngoai.test'")
        )
        s.commit()

    # Đọc lại qua GET /events/:id/invitations -> mốc REGISTERED
    res_list_2 = client.get(f"/api/events/{ev.id}/invitations", headers=h_lead)
    assert res_list_2.status_code == 200
    item_2 = next(r for r in res_list_2.json() if r["id"] == inv_id)
    assert item_2["status"] == INVITATION_STATUS_REGISTERED

    # 3. Check-in thủ công tại phiên
    with session_test() as s:
        guest_user = s.query(User).filter(func.lower(User.email) == "khach.moi@truong-ngoai.test").first()
        assert guest_user is not None
        guest_user_id = guest_user.id

    res_checkin = client.post(
        f"/api/sessions/{session.id}/attendance/manual",
        headers=h_lead,
        json={
            "participantId": guest_user_id,
            "manualReason": "MANUAL_CHOICE",
            "reasonNote": "Điểm danh khách mời",
        },
    )
    assert res_checkin.status_code == 200

    # Đọc lại qua GET /events/:id/invitations -> mốc ATTENDED
    res_list_3 = client.get(f"/api/events/{ev.id}/invitations", headers=h_lead)
    assert res_list_3.status_code == 200
    item_3 = next(r for r in res_list_3.json() if r["id"] == inv_id)
    assert item_3["status"] == INVITATION_STATUS_ATTENDED

    # Kiểm tra so khớp không phân biệt hoa thường (lower(users.email) = event_invitations.email):
    # Tài khoản người dùng có email chữ HOA trong CSDL (sv_hoa)
    sv_hoa = tao_user(session_test, "Sinh Viên Hoa", "SV.HOA@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    res_add_sv = client.post(
        f"/api/events/{ev.id}/invitations",
        headers=h_lead,
        json={
            "fullName": "Sinh Viên Hoa",
            "email": "sv.hoa@dau.edu.vn",
            "organization": "Khoa CNTT",
        },
    )
    assert res_add_sv.status_code == 201
    inv_sv_id = res_add_sv.json()["id"]

    # Đăng ký cho sinh viên này
    tao_dang_ky(session_test, ev.id, sv_hoa.id)

    # Đọc lại: phải là REGISTERED (do lower(users.email) == lower(event_invitations.email))
    r_check_sv = client.get(f"/api/events/{ev.id}/invitations", headers=h_lead)
    assert next(r for r in r_check_sv.json() if r["id"] == inv_sv_id)["status"] == INVITATION_STATUS_REGISTERED

    # 4. Kiểm tra HỦY ĐĂNG KÝ trên sự kiện khác (ev2): REGISTERED -> Hủy -> quay về INVITED
    ev2 = tao_su_kien(session_test, lead.id, is_published=True)
    with session_test() as s:
        e2 = s.query(Event).filter(Event.id == ev2.id).first()
        e2.audience = AUDIENCE_PUBLIC
        s.commit()
    res_add_2 = client.post(
        f"/api/events/{ev2.id}/invitations",
        headers=h_lead,
        json={
            "fullName": "Khách Mời B",
            "email": "khach.b@truong-ngoai.test",
            "organization": "Viện Nghiên Cứu",
        },
    )
    assert res_add_2.status_code == 201
    inv2_id = res_add_2.json()["id"]

    # Đăng ký cho Khách B
    res_reg_2 = client.post(
        f"/api/public/events/{ev2.id}/guest-registrations",
        json={
            "fullName": "Khách Mời B",
            "email": "khach.b@truong-ngoai.test",
            "organization": "Viện Nghiên Cứu",
        },
    )
    assert res_reg_2.status_code == 201
    guest_b_token = res_reg_2.json().get("accessToken")
    if not guest_b_token:
        # Nếu không có access_token trực tiếp từ guest-reg (do account_created=False), lấy token đăng nhập
        guest_b_token = dang_nhap_lay_token(client, "khach.b@truong-ngoai.test")

    # Xác nhận trước khi hủy: status là REGISTERED
    r_check_reg = client.get(f"/api/events/{ev2.id}/invitations", headers=h_lead)
    assert next(r for r in r_check_reg.json() if r["id"] == inv2_id)["status"] == INVITATION_STATUS_REGISTERED

    # Khách B hủy đăng ký
    res_cancel = client.delete(
        f"/api/events/{ev2.id}/registrations/me",
        headers={"Authorization": f"Bearer {guest_b_token}"},
    )
    assert res_cancel.status_code == 204

    # Đọc lại qua GET /events/:id/invitations -> quay về INVITED
    r_check_after_cancel = client.get(f"/api/events/{ev2.id}/invitations", headers=h_lead)
    assert next(r for r in r_check_after_cancel.json() if r["id"] == inv2_id)["status"] == INVITATION_STATUS_INVITED


# ===========================================================================
# 3. TÌNH HUỐNG 10: Khách mời chưa đăng ký không đổi capacity và không nhận diện
# ===========================================================================
def test_tinh_huong_10_khach_moi_chua_dang_ky_khong_anh_huong_capacity_va_recognize(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    lead_tok = dang_nhap_lay_token(client, lead.email)
    h_lead = {"Authorization": f"Bearer {lead_tok}"}

    ev = tao_su_kien(session_test, lead.id, is_published=True)
    with session_test() as s:
        e = s.query(Event).filter(Event.id == ev.id).first()
        e.audience = AUDIENCE_PUBLIC
        s.commit()
    session = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)

    # Tạo User khách mời nhưng CHƯA tạo registration
    guest_user = tao_user(session_test, "Khách Ngoài", "khach.ngoai@ngoai.test", roles=[ROLE_PARTICIPANT])
    emb_guest = tao_vector(10)
    gan_ho_so_khuon_mat(session_test, guest_user.id, emb_guest, status=FACE_PROFILE_ACTIVE)

    # Thêm khách mời vào event_invitations
    res_add = client.post(
        f"/api/events/{ev.id}/invitations",
        headers=h_lead,
        json={"fullName": "Khách Ngoài", "email": guest_user.email, "organization": "Doanh nghiệp"},
    )
    assert res_add.status_code == 201

    # Kiểm tra registeredCount của sự kiện: vẫn là 0
    res_ev = client.get(f"/api/events/{ev.id}", headers=h_lead)
    assert res_ev.status_code == 200
    assert res_ev.json()["registeredCount"] == 0

    # Giả lập quét mặt của người khách mời chưa đăng ký
    fake_face_engine.custom_embedding = emb_guest.copy()
    fake_liveness_engine.so_mat = 1

    res_rec = client.post(
        f"/api/sessions/{session.id}/recognize",
        headers=h_lead,
        json={"imageBase64": sample_image_base64()},
    )
    # Ảnh phải giải mã được, nếu không máy chủ trả 400 trước khi so khuôn mặt và test không chứng minh gì.
    # Khách mời chưa đăng ký không nằm trong tập ứng viên (BR-15, BR-54) -> câu chung "chưa nhận ra".
    assert res_rec.status_code == 200, res_rec.text
    assert res_rec.json()["outcome"] == "LOW_CONFIDENCE"
    assert res_rec.json()["participant"] is None

    # Kiểm tra CSDL: không có bản ghi AttendanceRecord nào được tạo cho khách mời này
    with session_test() as s:
        rec_count = s.query(AttendanceRecord).filter(
            AttendanceRecord.session_id == session.id,
            AttendanceRecord.participant_id == guest_user.id,
        ).count()
        assert rec_count == 0


# ===========================================================================
# 4. TÌNH HUỐNG 18: Quyền tài khoản dau_app_quyen trên bảng event_invitations
# ===========================================================================
def test_tinh_huong_18_dau_app_quyen_tren_event_invitations(engine_test: Engine) -> None:
    ten = f"test_role_inv_{uuid.uuid4().hex[:8]}"
    mat_khau = "MatKhau123!test"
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
            c.execute(text("SELECT count(*) FROM event_invitations"))
            # 2. INSERT được (WHERE false để không vỡ FK)
            c.execute(text("INSERT INTO event_invitations SELECT * FROM event_invitations WHERE false"))
            # 3. UPDATE được
            c.execute(text("UPDATE event_invitations SET full_name = full_name WHERE false"))
            # 4. DELETE được
            c.execute(text("DELETE FROM event_invitations WHERE false"))

            # 5. TRUNCATE bị từ chối
            truncate_bi_tu_choi = False
            try:
                c.execute(text("TRUNCATE event_invitations"))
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
# 5. TÌNH HUỐNG 19: Nhánh khách mời đi đúng đường màn hình
# ===========================================================================
def test_tinh_huong_19_nhanh_khach_moi_di_dung_duong_man_hinh(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    guests = tao_user(session_test, "Mời Khách", "guests@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])

    ev = tao_su_kien(session_test, lead.id, is_published=True)
    tao_thanh_vien(session_test, ev.id, guests.id, EVENT_TEAM_GUESTS, lead.id)

    with session_test() as s:
        s.add(
            EventInvitation(
                id=str(uuid.uuid4()), event_id=ev.id, full_name="Khách Màn Hình",
                email="manhinh@truong-ngoai.test", organization="Khoa CNTT", created_by_id=lead.id,
                created_at=utcnow(), updated_at=utcnow(),
            )
        )
        s.commit()

    guests_tok = dang_nhap_lay_token(client, guests.email)
    h_guests = {"Authorization": f"Bearer {guests_tok}"}

    # 1. GET /organizer/events bằng token GUESTS -> lấy id từ phản hồi
    res_events = client.get("/api/organizer/events", headers=h_guests)
    assert res_events.status_code == 200
    events_data = res_events.json()
    assert len(events_data) >= 1
    target_event = next(e for e in events_data if e["id"] == ev.id)
    event_id_from_resp = target_event["id"]

    # 2. GET /events/:id
    res_detail = client.get(f"/api/events/{event_id_from_resp}", headers=h_guests)
    assert res_detail.status_code == 200
    assert res_detail.json()["myAccess"] == "GUESTS"

    # 3. GET /events/:id/invitations -> lấy invitationId từ phản hồi
    res_invs = client.get(f"/api/events/{event_id_from_resp}/invitations", headers=h_guests)
    assert res_invs.status_code == 200
    invs_data = res_invs.json()
    assert len(invs_data) == 1
    inv_id_from_resp = invs_data[0]["id"]
    assert invs_data[0]["fullName"] == "Khách Màn Hình"

    # 4. PATCH /events/:id/invitations/:invitationId
    res_patch = client.patch(
        f"/api/events/{event_id_from_resp}/invitations/{inv_id_from_resp}",
        headers=h_guests,
        json={"organization": "Khoa Kiến trúc Mới"},
    )
    assert res_patch.status_code == 200
    assert res_patch.json()["organization"] == "Khoa Kiến trúc Mới"

    # 5. DELETE /events/:id/invitations/:invitationId
    res_del = client.delete(
        f"/api/events/{event_id_from_resp}/invitations/{inv_id_from_resp}",
        headers=h_guests,
    )
    assert res_del.status_code == 204

    # Kiểm tra lại danh sách đã rỗng
    res_check = client.get(f"/api/events/{event_id_from_resp}/invitations", headers=h_guests)
    assert res_check.status_code == 200
    assert len(res_check.json()) == 0


# ===========================================================================
# 6. NHẬP DANH SÁCH KHÁCH MỜI: ĐỦ CÁC NHÁNH VÀ GIỚI HẠN 200 DÒNG
# ===========================================================================
def test_nhap_danh_sach_khach_moi_day_du_nhanh(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    lead_tok = dang_nhap_lay_token(client, lead.email)
    h_lead = {"Authorization": f"Bearer {lead_tok}"}

    ev = tao_su_kien(session_test, lead.id, is_published=True)

    # Thêm trước 1 khách mời có sẵn trong CSDL
    with session_test() as s:
        s.add(
            EventInvitation(
                id=str(uuid.uuid4()), event_id=ev.id, full_name="Đã Có Sẵn",
                email="co.san@truong-ngoai.test", organization="Trường Cũ", created_by_id=lead.id,
                created_at=utcnow(), updated_at=utcnow(),
            )
        )
        s.commit()

    # Chuẩn bị payload import gồm:
    # 1. Hợp lệ 1
    # 2. Email sai định dạng
    # 3. Thiếu họ tên
    # 4. Thiếu đơn vị
    # 5. Ghi chú quá dài (> 500 ký tự)
    # 6. Trùng với khách mời đã có trong CSDL (co.san@truong-ngoai.test)
    # 7. Trùng lặp ngay trong chính lô (lặp với dòng 1: hop.le1@truong-ngoai.test)
    # 8. Email viết hoa trùng chữ thường trong cùng lô: HOP.LE1@TRUONG-NGOAI.TEST
    # 9. Hợp lệ 2
    long_note = "A" * 501
    payload = {
        "rows": [
            {"fullName": "Hợp Lệ 1", "email": "hop.le1@truong-ngoai.test", "organization": "Khoa 1", "note": "Ghi chú 1"},
            {"fullName": "Sai Email", "email": "khong-phai-email", "organization": "Khoa 2"},
            {"fullName": "", "email": "thieu.ten@truong-ngoai.test", "organization": "Khoa 3"},
            {"fullName": "Thiếu Đơn Vị", "email": "thieu.dv@truong-ngoai.test", "organization": ""},
            {"fullName": "Ghi Chú Dài", "email": "note.dai@truong-ngoai.test", "organization": "Khoa 5", "note": long_note},
            {"fullName": "Trùng CSDL", "email": "co.san@truong-ngoai.test", "organization": "Khoa 6"},
            {"fullName": "Trùng Lô 1", "email": "hop.le1@truong-ngoai.test", "organization": "Khoa 7"},
            {"fullName": "Trùng Hoa Thường", "email": "HOP.LE1@TRUONG-NGOAI.TEST", "organization": "Khoa 8"},
            {"fullName": "Hợp Lệ 2", "email": "hop.le2@truong-ngoai.test", "organization": "Khoa 9"},
        ]
    }

    res_import = client.post(f"/api/events/{ev.id}/invitations/import", headers=h_lead, json=payload)
    assert res_import.status_code == 200
    data = res_import.json()

    # Đúng 2 dòng được tạo (dòng index 1 và 9)
    assert data["created"] == 2
    skipped = data["skipped"]
    assert len(skipped) == 7

    skipped_map = {s["index"]: s for s in skipped}

    # Dòng 2: Sai email
    assert skipped_map[2]["reason"] == "Email không hợp lệ"
    # Dòng 3: Thiếu họ tên
    assert skipped_map[3]["reason"] == "Thiếu họ và tên"
    # Dòng 4: Thiếu đơn vị
    assert skipped_map[4]["reason"] == "Thiếu đơn vị"
    # Dòng 5: Ghi chú vượt quá 500 ký tự
    assert skipped_map[5]["reason"] == "Ghi chú vượt quá 500 ký tự"
    # Dòng 6: Trùng CSDL
    assert skipped_map[6]["reason"] == "Email đã tồn tại trong danh sách khách mời"
    # Dòng 7: Trùng trong lô
    assert skipped_map[7]["reason"] == "Email trùng lặp trong danh sách nhập"
    # Dòng 8: Trùng hoa thường
    assert skipped_map[8]["reason"] == "Email trùng lặp trong danh sách nhập"

    # Kiểm tra CSDL có đúng 3 khách mời (1 có sẵn + 2 vừa import)
    res_list = client.get(f"/api/events/{ev.id}/invitations", headers=h_lead)
    assert res_list.status_code == 200
    assert len(res_list.json()) == 3


def test_nhap_danh_sach_vuot_qua_200_dong_bi_422(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    lead_tok = dang_nhap_lay_token(client, lead.email)
    h_lead = {"Authorization": f"Bearer {lead_tok}"}

    ev = tao_su_kien(session_test, lead.id, is_published=True)

    # 201 dòng
    rows = [
        {"fullName": f"Khách {i}", "email": f"k{i}@truong-ngoai.test", "organization": "Đơn vị"}
        for i in range(201)
    ]
    res = client.post(f"/api/events/{ev.id}/invitations/import", headers=h_lead, json={"rows": rows})
    assert res.status_code == 422


# ===========================================================================
# 7. CÁC CA LỖI NGHIỆP VỤ: TRÙNG EMAIL (409), ID SAI SỰ KIỆN (404)
# ===========================================================================
def test_them_sua_xoa_cac_nhanh_loi_nghiep_vu(
    client: TestClient,
    session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    lead_tok = dang_nhap_lay_token(client, lead.email)
    h_lead = {"Authorization": f"Bearer {lead_tok}"}

    ev1 = tao_su_kien(session_test, lead.id, is_published=True)
    ev2 = tao_su_kien(session_test, lead.id, is_published=True)

    # 1. Thêm khách mời đầu tiên vào ev1
    res1 = client.post(
        f"/api/events/{ev1.id}/invitations",
        headers=h_lead,
        json={"fullName": "Khách Một", "email": "mot@truong-ngoai.test", "organization": "Khoa 1"},
    )
    assert res1.status_code == 201
    inv1_id = res1.json()["id"]

    # Thêm lại cùng email mot@truong-ngoai.test vào ev1 -> 409
    res_dup = client.post(
        f"/api/events/{ev1.id}/invitations",
        headers=h_lead,
        json={"fullName": "Khách Trùng", "email": "MOT@truong-ngoai.test", "organization": "Khoa 2"},
    )
    assert res_dup.status_code == 409

    # Thêm mot@truong-ngoai.test vào ev2 -> 201 (khác sự kiện thì được phép)
    res_ev2 = client.post(
        f"/api/events/{ev2.id}/invitations",
        headers=h_lead,
        json={"fullName": "Khách Ev2", "email": "mot@truong-ngoai.test", "organization": "Khoa 1"},
    )
    assert res_ev2.status_code == 201

    # Thêm khách mời thứ hai vào ev1
    res2 = client.post(
        f"/api/events/{ev1.id}/invitations",
        headers=h_lead,
        json={"fullName": "Khách Hai", "email": "hai@truong-ngoai.test", "organization": "Khoa 2"},
    )
    assert res2.status_code == 201
    inv2_id = res2.json()["id"]

    # 2. Sửa inv2 đổi sang email của inv1 -> 409
    res_patch_dup = client.patch(
        f"/api/events/{ev1.id}/invitations/{inv2_id}",
        headers=h_lead,
        json={"email": "mot@truong-ngoai.test"},
    )
    assert res_patch_dup.status_code == 409

    # 3. Sửa / xóa inv1 qua ev2 -> 404 (sai sự kiện)
    assert client.patch(
        f"/api/events/{ev2.id}/invitations/{inv1_id}",
        headers=h_lead,
        json={"organization": "XYZ"},
    ).status_code == 404

    assert client.delete(
        f"/api/events/{ev2.id}/invitations/{inv1_id}",
        headers=h_lead,
    ).status_code == 404

    # 4. Sửa note rỗng -> thành None trong CSDL
    res_patch_note = client.patch(
        f"/api/events/{ev1.id}/invitations/{inv1_id}",
        headers=h_lead,
        json={"note": "   "},
    )
    assert res_patch_note.status_code == 200
    assert res_patch_note.json()["note"] is None
