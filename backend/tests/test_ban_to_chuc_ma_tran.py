"""Ma trận quyền ban tổ chức (T1): ĐỦ endpoint docs/08 mục 6 + 5 endpoint thành viên, x 5 tư cách, và các ca biên.

Tiêu chí ma trận: ô "được" thì mã trả về KHÁC 403 (có thể 4xx nghiệp vụ, miễn là đã qua lớp quyền);
ô "không được" thì đúng 403 (người quản lý khác gọi bản nháp: 404, giữ hành vi cũ).
"""

from typing import Callable
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.models.audit_log import AuditLog
from app.models.event import Event
from app.models.event_gift_receipt import EventGiftReceipt
from app.models.event_invitation import EventInvitation
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS, EventMember
from app.models.face_profile import FACE_PROFILE_ACTIVE, FaceProfile
from app.models.identity_verification import IDENTITY_VERIFICATION_STATUS_PENDING, IdentityVerification
from app.models.registration import Registration
from app.models.session import (
    ATTENDANCE_STATUS_ABSENT,
    ATTENDANCE_STATUS_PRESENT,
    SESSION_STATUS_CONFIRMED,
    SESSION_STATUS_OPEN,
)
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User
from app.core.time import utcnow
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

ORG = [ROLE_PARTICIPANT, ROLE_ORGANIZER]
L, O, G, A = "lead", "ops", "guests", "admin"
SV_O, SV_G, SV_NGOAI = "sv_ops", "sv_guests", "sv_ngoai"
# Sinh viên trong ban tổ chức có đúng quyền của nhóm mình (docs/08 mục 4); sinh viên ngoài ban: 403 mọi endpoint.
QUYEN_NHU = {SV_O: O, SV_G: G}
DOC = {L, O, G, A}

Ctx = dict


def _bo_du_lieu(session_test: sessionmaker[Session]) -> Ctx:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    ops = tao_user(session_test, "Vận Hành", "ops@dau.edu.vn", roles=ORG)
    guests = tao_user(session_test, "Mời Khách", "guests@dau.edu.vn", roles=ORG)
    other = tao_user(session_test, "Quản Lý Khác", "other@dau.edu.vn", roles=ORG)
    admin = tao_user(session_test, "Quản Trị", "admin@dau.edu.vn", roles=[ROLE_ADMIN])
    ung_vien = tao_user(session_test, "Ứng Viên", "uv@dau.edu.vn", roles=ORG)
    sv = tao_user(session_test, "Sinh Viên Giả", "sv@dau.edu.vn", roles=[ROLE_PARTICIPANT])
    # BR-51 sửa (docs/09 mục 6): sinh viên — chỉ PARTICIPANT, đăng nhập bằng MSSV — làm thành viên ban tổ chức.
    sv_ops = tao_user(session_test, "Bí Thư Giả", "bithu_2100000901@dau.edu.vn", roles=[ROLE_PARTICIPANT],
                      student_code="2100000901")
    sv_guests = tao_user(session_test, "Lớp Trưởng Giả", "loptruong_2100000902@dau.edu.vn", roles=[ROLE_PARTICIPANT],
                         student_code="2100000902")

    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    nhap = tao_su_kien(session_test, lead.id, is_published=False)
    m_ops = tao_thanh_vien(session_test, ev.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)
    tao_thanh_vien(session_test, ev.id, guests.id, EVENT_TEAM_GUESTS, lead.id)
    tao_thanh_vien(session_test, nhap.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)
    tao_thanh_vien(session_test, nhap.id, guests.id, EVENT_TEAM_GUESTS, lead.id)
    for ma in (ev.id, nhap.id):
        tao_thanh_vien(session_test, ma, sv_ops.id, EVENT_TEAM_OPERATIONS, lead.id)
        tao_thanh_vien(session_test, ma, sv_guests.id, EVENT_TEAM_GUESTS, lead.id)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    tao_dang_ky(session_test, ev.id, sv.id)
    rec = tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)
    with session_test() as s:
        e = s.query(Event).filter(Event.id == ev.id).first()
        if e:
            e.has_gifts = True
        s.add(FaceProfile(user_id=sv.id, status=FACE_PROFILE_ACTIVE, version=1, has_consent=True, updated_at=utcnow()))
        ver = IdentityVerification(
            session_id=phien.id, participant_id=sv.id, similarity=0.3,
            status=IDENTITY_VERIFICATION_STATUS_PENDING, created_at=utcnow(),
        )
        s.add(ver)
        inv = EventInvitation(
            id=str(uuid.uuid4()),
            event_id=ev.id,
            full_name="Khách Mẫu",
            email="khach.mau@truong-ngoai.test",
            organization="Đại học ABC",
            created_by_id=lead.id,
            created_at=utcnow(),
            updated_at=utcnow(),
        )
        s.add(inv)
        sv_nhan = tao_user(session_test, "Sinh Viên Nhận Quà", f"sv.nhan.{uuid.uuid4().hex[:6]}@truong-ngoai.test", roles=[ROLE_PARTICIPANT])
        tao_dang_ky(session_test, ev.id, sv_nhan.id)
        tao_attendance(session_test, phien.id, sv_nhan.id, status=ATTENDANCE_STATUS_PRESENT)
        rcp = EventGiftReceipt(
            id=str(uuid.uuid4()),
            event_id=ev.id,
            participant_id=sv_nhan.id,
            given_by_id=lead.id,
            given_by_name=lead.full_name,
            given_at=utcnow(),
        )
        s.add(rcp)
        r = s.query(Registration).filter(Registration.event_id == ev.id, Registration.participant_id == sv.id).first()
        if r:
            r.contact_consent = True
            r.contact_consented_at = utcnow()
        s.commit()
        vid = ver.id
        inv_id = inv.id
        rcp_pid = sv_nhan.id
        reg_id = r.id if r else ""
    return {
        "users": {L: lead, O: ops, G: guests, "other": other, A: admin,
                  SV_O: sv_ops, SV_G: sv_guests, SV_NGOAI: sv},
        "ev": ev, "nhap": nhap, "phien": phien, "rec": rec, "vid": vid, "m_ops": m_ops,
        "ung_vien": ung_vien, "sv": sv, "inv_id": inv_id, "rcp_pid": rcp_pid, "reg_id": reg_id,
    }


def _patch_ev(c: TestClient, h: dict, x: Ctx):
    e = x["ev"]
    return c.patch(f"/api/events/{e.id}", headers=h, json={"values": {
        "name": "Tên Mới", "startsAt": e.starts_at.isoformat(), "endsAt": e.ends_at.isoformat(),
        "venueName": "Hội trường B", "venueType": "INDOOR",
        "registrationDeadline": e.registration_deadline.isoformat(), "audience": "INTERNAL",
    }, "reason": "Cập nhật tên sự kiện"})


# (tên, ai được theo bảng docs/08 mục 4, hàm gọi)
ENDPOINTS: list[tuple[str, set[str], Callable[[TestClient, dict, Ctx], object]]] = [
    ("xem su kien", DOC, lambda c, h, x: c.get(f"/api/events/{x['ev'].id}", headers=h)),
    ("sua su kien", {L}, _patch_ev),
    ("cong bo", {L}, lambda c, h, x: c.post(f"/api/events/{x['nhap'].id}/publish", headers=h)),
    ("xoa ban nhap", {L}, lambda c, h, x: c.delete(f"/api/events/{x['nhap'].id}", headers=h)),
    ("xem thanh vien", DOC, lambda c, h, x: c.get(f"/api/events/{x['ev'].id}/members", headers=h)),
    ("tim ung vien", {L}, lambda c, h, x: c.get(f"/api/events/{x['ev'].id}/member-candidates", headers=h)),
    ("them thanh vien", {L}, lambda c, h, x: c.post(
        f"/api/events/{x['ev'].id}/members", headers=h,
        json={"userId": x["ung_vien"].id, "team": "GUESTS"})),
    ("doi nhom", {L}, lambda c, h, x: c.patch(
        f"/api/events/{x['ev'].id}/members/{x['m_ops'].id}", headers=h, json={"team": "GUESTS"})),
    ("bo thanh vien", {L}, lambda c, h, x: c.delete(
        f"/api/events/{x['ev'].id}/members/{x['m_ops'].id}", headers=h)),
    ("mo phien", {L, O}, lambda c, h, x: c.post(f"/api/events/{x['ev'].id}/session", headers=h)),
    ("xem phien", DOC, lambda c, h, x: c.get(f"/api/sessions/{x['phien'].id}", headers=h)),
    ("xem ket qua", DOC, lambda c, h, x: c.get(f"/api/sessions/{x['phien'].id}/attendance", headers=h)),
    ("xem cho xac minh", DOC, lambda c, h, x: c.get(f"/api/sessions/{x['phien'].id}/verifications", headers=h)),
    ("xac nhan dung nguoi", {L, O}, lambda c, h, x: c.post(
        f"/api/sessions/{x['phien'].id}/verifications/{x['vid']}/match", headers=h)),
    ("khong dung nguoi", {L, O}, lambda c, h, x: c.post(
        f"/api/sessions/{x['phien'].id}/verifications/{x['vid']}/mismatch", headers=h,
        json={"reason": "Không khớp giấy tờ"})),
    ("nhan dien", {L, O}, lambda c, h, x: c.post(
        f"/api/sessions/{x['phien'].id}/recognize", headers=h, json={"imageBase64": "dummy"})),
    ("check-in thu cong", {L, O}, lambda c, h, x: c.post(
        f"/api/sessions/{x['phien'].id}/attendance/manual", headers=h,
        json={"participantId": x["sv"].id, "manualReason": "MANUAL_CHOICE", "reasonNote": "Ghi tay"})),
    ("dong phien", {L, O}, lambda c, h, x: c.post(f"/api/sessions/{x['phien'].id}/close", headers=h)),
    ("xac nhan phien", {L}, lambda c, h, x: c.post(f"/api/sessions/{x['phien'].id}/confirm", headers=h)),
    ("sua ket qua", {L}, lambda c, h, x: c.patch(
        f"/api/attendance/{x['rec'].id}", headers=h,
        json={"status": ATTENDANCE_STATUS_ABSENT, "reason": "Sửa thử kết quả"})),
    ("lich su sua", DOC, lambda c, h, x: c.get(f"/api/attendance/{x['rec'].id}/changes", headers=h)),
    ("xem dang ky", DOC, lambda c, h, x: c.get(f"/api/events/{x['ev'].id}/registrations", headers=h)),
    ("xem bao cao", DOC, lambda c, h, x: c.get(f"/api/reports/events/{x['ev'].id}", headers=h)),
    ("xuat bao cao", DOC, lambda c, h, x: c.get(f"/api/reports/events/{x['ev'].id}/export", headers=h)),
    ("xem khach moi", {L, O, G}, lambda c, h, x: c.get(f"/api/events/{x['ev'].id}/invitations", headers=h)),
    ("them khach moi", {L, G}, lambda c, h, x: c.post(
        f"/api/events/{x['ev'].id}/invitations", headers=h,
        json={"fullName": "Khách Mới", "email": "khach.moi.moi@truong-ngoai.test", "organization": "Khoa CNTT"})),
    ("nhap khach moi", {L, G}, lambda c, h, x: c.post(
        f"/api/events/{x['ev'].id}/invitations/import", headers=h,
        json={"rows": [{"fullName": "Khách Lô", "email": "khach.lo@truong-ngoai.test", "organization": "Khoa KT"}]})),
    ("sua khach moi", {L, G}, lambda c, h, x: c.patch(
        f"/api/events/{x['ev'].id}/invitations/{x['inv_id']}", headers=h,
        json={"organization": "Đại học XYZ"})),
    ("xoa khach moi", {L, G}, lambda c, h, x: c.delete(
        f"/api/events/{x['ev'].id}/invitations/{x['inv_id']}", headers=h)),
    ("xem qua", {L, G}, lambda c, h, x: c.get(f"/api/events/{x['ev'].id}/gifts", headers=h)),
    ("phat qua", {L, G}, lambda c, h, x: c.post(
        f"/api/events/{x['ev'].id}/gifts", headers=h,
        json={"participantId": x["sv"].id})),
    ("bo danh dau qua", {L, G}, lambda c, h, x: c.request(
        "DELETE", f"/api/events/{x['ev'].id}/gifts/{x['rcp_pid']}", headers=h,
        json={"reason": "Thu hồi quà thử nghiệm"})),
    ("xuat co email", {L, G}, lambda c, h, x: c.get(
        f"/api/reports/events/{x['ev'].id}/export?includeEmail=true", headers=h)),
    ("danh sach lien he", {L, G}, lambda c, h, x: c.get(
        f"/api/reports/events/{x['ev'].id}/contacts", headers=h)),
    ("go dong y", {L, G}, lambda c, h, x: c.request(
        "DELETE", f"/api/events/{x['ev'].id}/registrations/{x['reg_id']}/contact-consent",
        headers=h, json={"reason": "Thu hồi theo yêu cầu"})),
]

VAI = [L, O, G, "other", A, SV_O, SV_G, SV_NGOAI]


def dinh_danh(u) -> str:
    """Sinh viên chỉ đăng nhập bằng MSSV (BR-47)."""
    return u.student_code or u.email


@pytest.mark.parametrize("vai", VAI)
@pytest.mark.parametrize(("ten", "duoc", "goi"), ENDPOINTS, ids=[e[0] for e in ENDPOINTS])
def test_ma_tran_du(
    client: TestClient, session_test: sessionmaker[Session],
    vai: str, ten: str, duoc: set[str], goi: Callable,
) -> None:
    x = _bo_du_lieu(session_test)
    tok = dang_nhap_lay_token(client, dinh_danh(x["users"][vai]))
    res = goi(client, {"Authorization": f"Bearer {tok}"}, x)
    if QUYEN_NHU.get(vai, vai) in duoc:
        assert res.status_code != 403, f"{ten}/{vai}: {res.status_code} {res.text}"
    else:
        # Người quản lý khác với bản nháp nhận 404 (giữ hành vi cũ), còn lại 403
        mong = 404 if (vai == "other" and ten in ("cong bo", "xoa ban nhap")) else 403
        assert res.status_code == mong, f"{ten}/{vai}: {res.status_code} {res.text}"


# ---------------------------------------------------------------------------
# Ca biên ngoài ma trận
# ---------------------------------------------------------------------------

def test_my_access_tung_tu_cach_va_api_cong_khai(client: TestClient, session_test: sessionmaker[Session]) -> None:
    x = _bo_du_lieu(session_test)
    ev = x["ev"]
    mong = {L: "LEAD", O: "OPERATIONS", G: "GUESTS", A: None}
    for vai, gia_tri in mong.items():
        h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users'][vai].email)}"}
        assert client.get(f"/api/events/{ev.id}", headers=h).json()["myAccess"] == gia_tri, vai
        if vai != A:
            ds = client.get("/api/organizer/events", headers=h).json()
            assert {e["id"]: e["myAccess"] for e in ds}.get(ev.id) == gia_tri, vai
    # API công khai luôn null, kể cả khi gửi token của Trưởng ban
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users'][L].email)}"}
    assert client.get(f"/api/public/events/{ev.id}", headers=h).json()["myAccess"] is None
    for e in client.get("/api/public/events", headers=h).json():
        assert e["myAccess"] is None
    # Admin xem danh sách quản trị: null
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users'][A].email)}"}
    for e in client.get("/api/admin/events", headers=h).json()["items"]:
        assert e["myAccess"] is None
    # Người quản lý khác không thấy sự kiện trong danh sách của mình
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users']['other'].email)}"}
    assert ev.id not in [e["id"] for e in client.get("/api/organizer/events", headers=h).json()]


def test_email_dang_ky_theo_tu_cach(client: TestClient, session_test: sessionmaker[Session]) -> None:
    x = _bo_du_lieu(session_test)
    for vai, co_email in {L: True, O: False, G: True, A: True}.items():
        h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users'][vai].email)}"}
        rows = client.get(f"/api/events/{x['ev'].id}/registrations", headers=h).json()
        assert rows, vai
        assert all((r["email"] is not None) == co_email for r in rows), vai


def test_them_thanh_vien_ma_loi(client: TestClient, session_test: sessionmaker[Session]) -> None:
    x = _bo_du_lieu(session_test)
    ev = x["ev"]
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users'][L].email)}"}
    url = f"/api/events/{ev.id}/members"
    u = x["users"]
    vo_hieu = tao_user(session_test, "Đã Khóa", "khoa@dau.edu.vn", roles=ORG, is_active=False)
    assert client.post(url, headers=h, json={"userId": u[L].id, "team": "GUESTS"}).status_code == 422
    assert client.post(url, headers=h, json={"userId": u[A].id, "team": "GUESTS"}).status_code == 422
    khach = tao_user(session_test, "Khách Ngoài", "khach.ngoai@truong-ngoai.test", roles=[ROLE_PARTICIPANT])
    with session_test() as ss:
        kh = ss.get(User, khach.id)
        assert kh is not None
        kh.is_guest = True
        ss.commit()
    assert client.post(url, headers=h, json={"userId": khach.id, "team": "GUESTS"}).status_code == 422
    assert client.post(url, headers=h, json={"userId": vo_hieu.id, "team": "GUESTS"}).status_code == 422
    assert client.post(url, headers=h, json={"userId": x["ung_vien"].id, "team": "LEAD"}).status_code == 422
    assert client.post(url, headers=h, json={"userId": "khong-co", "team": "GUESTS"}).status_code == 422
    assert client.post(url, headers=h, json={"userId": u[O].id, "team": "GUESTS"}).status_code == 409
    r = client.post(url, headers=h, json={"userId": x["ung_vien"].id, "team": "OPERATIONS"})
    assert r.status_code == 201, r.text
    assert set(r.json()) == {"id", "userId", "fullName", "organization", "team", "addedAt"}
    # BR-51 sửa: sinh viên (tài khoản trường cấp) thêm được
    r = client.post(url, headers=h, json={"userId": x["sv"].id, "team": "GUESTS"})
    assert r.status_code == 201, r.text
    # Ứng viên: không còn người vừa thêm / thành viên cũ, không có Trưởng ban, Admin, khách, tài khoản khóa
    ds = client.get(f"/api/events/{ev.id}/member-candidates", headers=h).json()
    ids = {c["id"] for c in ds}
    assert u["other"].id in ids
    loai = {u[L].id, u[A].id, u[O].id, u[G].id, u[SV_O].id, u[SV_G].id, x["sv"].id, x["ung_vien"].id, khach.id, vo_hieu.id}
    assert not ids & loai


def test_doi_bo_thanh_vien_cua_su_kien_khac_404(client: TestClient, session_test: sessionmaker[Session]) -> None:
    x = _bo_du_lieu(session_test)
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users'][L].email)}"}
    ev2 = tao_su_kien(session_test, x["users"][L].id, is_published=True)
    # memberId của sự kiện ev, gọi qua đường dẫn ev2
    mid = x["m_ops"].id
    assert client.patch(f"/api/events/{ev2.id}/members/{mid}", headers=h, json={"team": "GUESTS"}).status_code == 404
    assert client.delete(f"/api/events/{ev2.id}/members/{mid}", headers=h).status_code == 404


def test_nhat_ky_thanh_vien_dung_dich(client: TestClient, session_test: sessionmaker[Session]) -> None:
    x = _bo_du_lieu(session_test)
    ev = x["ev"]
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users'][L].email)}"}
    client.post(f"/api/events/{ev.id}/members", headers=h, json={"userId": x["ung_vien"].id, "team": "GUESTS"})
    client.patch(f"/api/events/{ev.id}/members/{x['m_ops'].id}", headers=h, json={"team": "GUESTS"})
    client.delete(f"/api/events/{ev.id}/members/{x['m_ops'].id}", headers=h)
    with session_test() as s:
        logs = s.query(AuditLog).filter(AuditLog.action.like("EVENT_MEMBER_%")).all()
        assert sorted(lg.action for lg in logs) == ["EVENT_MEMBER_ADD", "EVENT_MEMBER_REMOVE", "EVENT_MEMBER_UPDATE"]
        for lg in logs:
            assert (lg.target_type, lg.target_id) == ("Event", ev.id)
            assert lg.target_label == f"{ev.code} · {ev.name}"
            assert lg.reason and ("Ứng Viên" in lg.reason or "Vận Hành" in lg.reason)


def test_ops_doi_nhom_sang_guests_mat_quyen_nhan_dien_ngay(
    client: TestClient, session_test: sessionmaker[Session],
) -> None:
    x = _bo_du_lieu(session_test)
    ops_h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users'][O].email)}"}
    url = f"/api/sessions/{x['phien'].id}/recognize"
    assert client.post(url, headers=ops_h, json={"imageBase64": "dummy"}).status_code != 403
    lead_h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users'][L].email)}"}
    assert client.patch(
        f"/api/events/{x['ev'].id}/members/{x['m_ops'].id}", headers=lead_h, json={"team": "GUESTS"},
    ).status_code == 200
    assert client.post(url, headers=ops_h, json={"imageBase64": "dummy"}).status_code == 403


def test_thu_quyen_khi_chi_con_thanh_vien_su_kien_da_ket_thuc(
    client: TestClient, session_test: sessionmaker[Session],
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    ops = tao_user(session_test, "Vận Hành", "ops@dau.edu.vn", roles=ORG)
    admin = tao_user(session_test, "Quản Trị", "admin@dau.edu.vn", roles=[ROLE_ADMIN])
    cu = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=-10, duration_hours=2)
    tao_thanh_vien(session_test, cu.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, admin.email)}"}
    r = client.post(f"/api/users/{ops.id}/organizer", headers=h, json={"grant": False, "reason": "Hết nhiệm kỳ"})
    assert r.status_code == 200, r.text


def test_nguoi_ngoai_ban_nhap_van_404_thanh_vien_ban_nhap_xem_duoc(
    client: TestClient, session_test: sessionmaker[Session],
) -> None:
    x = _bo_du_lieu(session_test)
    nhap = x["nhap"]
    oh = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users']['other'].email)}"}
    assert client.get(f"/api/events/{nhap.id}", headers=oh).status_code == 404
    gh = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users'][G].email)}"}
    assert client.get(f"/api/events/{nhap.id}", headers=gh).status_code == 200


def test_bo_thanh_vien_khong_dong_den_dong_cua_su_kien_khac(
    client: TestClient, session_test: sessionmaker[Session],
) -> None:
    x = _bo_du_lieu(session_test)
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users'][L].email)}"}
    assert client.delete(f"/api/events/{x['ev'].id}/members/{x['m_ops'].id}", headers=h).status_code == 204
    with session_test() as s:
        # Dòng của ops ở bản nháp vẫn còn (ops, guests + 2 sinh viên)
        assert s.query(EventMember).filter(EventMember.event_id == x["nhap"].id).count() == 4


def test_phien_da_xac_nhan_ops_van_xem_duoc(client: TestClient, session_test: sessionmaker[Session]) -> None:
    x = _bo_du_lieu(session_test)
    with session_test() as s:
        from app.models.session import CheckinSession
        p = s.get(CheckinSession, x["phien"].id)
        p.status = SESSION_STATUS_CONFIRMED
        p.closed_at = p.confirmed_at = utcnow()
        s.commit()
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, x['users'][O].email)}"}
    assert client.get(f"/api/sessions/{x['phien'].id}/attendance", headers=h).status_code == 200
