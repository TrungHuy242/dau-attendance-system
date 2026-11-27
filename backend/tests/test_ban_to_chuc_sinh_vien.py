"""N6 — sinh viên làm thành viên ban tổ chức (docs/09 mục 6, BR-51 sửa).

Sinh viên chỉ có vai trò PARTICIPANT, đăng nhập bằng MSSV. Vào ban tổ chức của MỘT sự kiện thì có đúng quyền của nhóm
mình (docs/08 mục 4) trong sự kiện đó, không thêm vai trò toàn hệ thống. Ma trận đầy đủ ở test_ban_to_chuc_ma_tran.py;
ở đây là các ca riêng: danh sách của tôi, đi đúng đường màn hình, phạm vi sự kiện khác, BR-53, không tạo sự kiện.
"""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS
from app.models.session import ATTENDANCE_STATUS_PRESENT, SESSION_STATUS_OPEN
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT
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


def _h(client: TestClient, dinh_danh: str) -> dict:
    return {"Authorization": f"Bearer {dang_nhap_lay_token(client, dinh_danh)}"}


def _sinh_vien(session_test: sessionmaker[Session], ten: str, mssv: str):
    return tao_user(session_test, ten, f"sv_{mssv}@dau.edu.vn", roles=[ROLE_PARTICIPANT], student_code=mssv)


def test_danh_sach_cua_toi_rong_khi_khong_thuoc_ban_nao(client: TestClient, session_test: sessionmaker[Session]) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    tao_su_kien(session_test, lead.id, is_published=True)
    sv = _sinh_vien(session_test, "Sinh Viên Thường", "2100000911")
    res = client.get("/api/organizer/events", headers=_h(client, sv.student_code or ""))
    assert res.status_code == 200
    assert res.json() == []


def test_di_dung_duong_man_hinh_sinh_vien_nhom_check_in(client: TestClient, session_test: sessionmaker[Session]) -> None:
    """MH-20 danh sách -> lấy id TỪ PHẢN HỒI -> chi tiết -> thành viên -> mở phiên -> kết quả (CLAUDE.md mục 12)."""
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    sv = _sinh_vien(session_test, "Bí Thư Giả", "2100000912")
    tao_thanh_vien(session_test, ev.id, sv.id, EVENT_TEAM_OPERATIONS, lead.id)
    h = _h(client, sv.student_code or "")

    ds = client.get("/api/organizer/events", headers=h).json()
    assert [e["myAccess"] for e in ds] == ["OPERATIONS"]
    ma = ds[0]["id"]
    assert client.get(f"/api/events/{ma}", headers=h).json()["myAccess"] == "OPERATIONS"
    tv = client.get(f"/api/events/{ma}/members", headers=h).json()
    assert [m["fullName"] for m in tv] == ["Bí Thư Giả"]
    phien = client.post(f"/api/events/{ma}/session", headers=h)
    assert phien.status_code in (200, 201), phien.text
    assert client.get(f"/api/sessions/{phien.json()['id']}/attendance", headers=h).status_code == 200
    # Không phải Trưởng ban: không sửa sự kiện, không xác nhận phiên
    assert client.post(f"/api/sessions/{phien.json()['id']}/confirm", headers=h).status_code == 403


def test_sinh_vien_thanh_vien_su_kien_a_khong_dung_duoc_su_kien_b(
    client: TestClient, session_test: sessionmaker[Session]
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    ev_a = tao_su_kien(session_test, lead.id, is_published=True)
    ev_b = tao_su_kien(session_test, lead.id, is_published=True)
    nhap_b = tao_su_kien(session_test, lead.id, is_published=False)
    sv = _sinh_vien(session_test, "Lớp Trưởng Giả", "2100000913")
    tao_thanh_vien(session_test, ev_a.id, sv.id, EVENT_TEAM_GUESTS, lead.id)
    h = _h(client, sv.student_code or "")
    assert client.get(f"/api/events/{ev_a.id}/invitations", headers=h).status_code == 200
    assert client.get(f"/api/events/{ev_b.id}/invitations", headers=h).status_code == 403
    assert client.get(f"/api/events/{ev_b.id}", headers=h).status_code == 403
    # Bản nháp của người khác: 404, không lộ là có tồn tại
    assert client.get(f"/api/events/{nhap_b.id}", headers=h).status_code == 404
    assert [e["id"] for e in client.get("/api/organizer/events", headers=h).json()] == [ev_a.id]


def test_sinh_vien_trong_ban_khong_tao_su_kien_khong_tim_ung_vien(
    client: TestClient, session_test: sessionmaker[Session]
) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    ev = tao_su_kien(session_test, lead.id, is_published=True)
    sv = _sinh_vien(session_test, "Bí Thư Giả", "2100000914")
    tao_thanh_vien(session_test, ev.id, sv.id, EVENT_TEAM_OPERATIONS, lead.id)
    h = _h(client, sv.student_code or "")
    assert client.post("/api/events", headers=h, json={}).status_code == 403
    assert client.get(f"/api/events/{ev.id}/member-candidates", headers=h).status_code == 403


def test_br53_sinh_vien_khong_tu_check_in_check_out_thu_cong_cho_minh(
    client: TestClient, session_test: sessionmaker[Session]
) -> None:
    """Bí thư vừa trong Nhóm Check-in vừa đăng ký tham dự: không tự ghi tay cho mình (BR-53)."""
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    sv = _sinh_vien(session_test, "Bí Thư Giả", "2100000915")
    tao_thanh_vien(session_test, ev.id, sv.id, EVENT_TEAM_OPERATIONS, lead.id)
    tao_dang_ky(session_test, ev.id, sv.id)
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    h = _h(client, sv.student_code or "")

    r = client.post(
        f"/api/sessions/{phien.id}/attendance/manual", headers=h,
        json={"participantId": sv.id, "manualReason": "MANUAL_CHOICE", "reasonNote": "Tự ghi"},
    )
    assert r.status_code == 403, r.text

    tao_attendance(session_test, phien.id, sv.id, status=ATTENDANCE_STATUS_PRESENT)
    r = client.post(
        f"/api/sessions/{phien.id}/attendance/manual-movement", headers=h,
        json={"participantId": sv.id, "direction": "OUT", "manualReason": "MANUAL_CHOICE", "reasonNote": "Tự ra"},
    )
    assert r.status_code == 403, r.text


def test_bo_khoi_ban_to_chuc_mat_quyen_ngay(client: TestClient, session_test: sessionmaker[Session]) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    ev = tao_su_kien(session_test, lead.id, is_published=True)
    sv = _sinh_vien(session_test, "Bí Thư Giả", "2100000916")
    m = tao_thanh_vien(session_test, ev.id, sv.id, EVENT_TEAM_OPERATIONS, lead.id)
    h = _h(client, sv.student_code or "")
    assert client.get(f"/api/events/{ev.id}", headers=h).status_code == 200
    assert client.delete(f"/api/events/{ev.id}/members/{m.id}", headers=_h(client, lead.email)).status_code == 204
    # Không còn ở ban nào: lớp ngoài chặn 403, danh sách rỗng
    assert client.get(f"/api/events/{ev.id}", headers=h).status_code == 403
    assert client.get("/api/organizer/events", headers=h).json() == []
