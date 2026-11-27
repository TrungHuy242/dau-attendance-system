"""N6 — cột Giờ vào / Giờ ra ở danh sách khách mời (docs/09 mục 7).

Giờ vào = lượt VÀO đầu tiên (`recorded_at`). Giờ ra = lượt RA cuối, chỉ khi khách đang ở ngoài; vào lại thì null.
Đi đúng đường màn hình: GET danh sách khách mời -> đọc giờ từ chính phản hồi.
"""

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.core.time import utcnow
from app.models.event_member import EVENT_TEAM_OPERATIONS
from app.models.session import (
    ATTENDANCE_SOURCE_FACE,
    ATTENDANCE_STATUS_PRESENT,
    MOVEMENT_DIRECTION_IN,
    MOVEMENT_DIRECTION_OUT,
    SESSION_STATUS_OPEN,
    AttendanceMovement,
)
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


def _them_luot(session_test: sessionmaker[Session], record_id: str, huong: str, phut: int) -> None:
    with session_test() as s:
        s.add(AttendanceMovement(
            record_id=record_id, direction=huong, at=utcnow() + timedelta(minutes=phut), source=ATTENDANCE_SOURCE_FACE,
        ))
        s.commit()


def test_gio_vao_ra_cua_khach_moi(client: TestClient, session_test: sessionmaker[Session]) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    ops = tao_user(session_test, "Vận Hành", "ops@dau.edu.vn", roles=ORG)
    ev = tao_su_kien(session_test, lead.id, is_published=True, starts_in_hours=0)
    tao_thanh_vien(session_test, ev.id, ops.id, EVENT_TEAM_OPERATIONS, lead.id)
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, lead.email)}"}

    # 4 khách: chưa đến · đang trong · đã ra · ra rồi vào lại
    ten = ["Khách Chưa Đến", "Khách Đang Trong", "Khách Đã Ra", "Khách Vào Lại"]
    nguoi = []
    for i, t in enumerate(ten):
        em = f"khach.rv{i}@truong-ngoai.test"
        r = client.post(f"/api/events/{ev.id}/invitations", headers=h,
                        json={"fullName": t, "email": em, "organization": "Đại học Mẫu"})
        assert r.status_code == 201, r.text
        nguoi.append(tao_user(session_test, t, em.upper(), roles=[ROLE_PARTICIPANT]))  # khớp email không phân biệt hoa thường
    phien = tao_phien(session_test, ev.id, status=SESSION_STATUS_OPEN)
    for u in nguoi:
        tao_dang_ky(session_test, ev.id, u.id)
    tao_attendance(session_test, phien.id, nguoi[0].id)  # ABSENT
    rec = {i: tao_attendance(session_test, phien.id, nguoi[i].id, status=ATTENDANCE_STATUS_PRESENT) for i in (1, 2, 3)}
    _them_luot(session_test, rec[2].id, MOVEMENT_DIRECTION_OUT, 30)
    _them_luot(session_test, rec[3].id, MOVEMENT_DIRECTION_OUT, 20)
    _them_luot(session_test, rec[3].id, MOVEMENT_DIRECTION_IN, 40)

    rows = {r["fullName"]: r for r in client.get(f"/api/events/{ev.id}/invitations", headers=h).json()}
    assert rows["Khách Chưa Đến"]["checkedInAt"] is None and rows["Khách Chưa Đến"]["checkedOutAt"] is None
    assert rows["Khách Chưa Đến"]["status"] == "REGISTERED"
    for t in ("Khách Đang Trong", "Khách Đã Ra", "Khách Vào Lại"):
        assert rows[t]["status"] == "ATTENDED", t
        assert rows[t]["checkedInAt"] is not None, t
    assert rows["Khách Đang Trong"]["checkedOutAt"] is None
    assert rows["Khách Đã Ra"]["checkedOutAt"] is not None
    assert rows["Khách Đã Ra"]["checkedOutAt"] > rows["Khách Đã Ra"]["checkedInAt"]
    assert rows["Khách Vào Lại"]["checkedOutAt"] is None  # đã vào lại -> không có giờ ra

    # Nhóm Check-in: không có email nhưng vẫn thấy giờ (màn khách mời không quay ra đám đông)
    ho = {"Authorization": f"Bearer {dang_nhap_lay_token(client, ops.email)}"}
    rows_ops = {r["fullName"]: r for r in client.get(f"/api/events/{ev.id}/invitations", headers=ho).json()}
    assert rows_ops["Khách Đã Ra"]["email"] is None
    assert rows_ops["Khách Đã Ra"]["checkedOutAt"] == rows["Khách Đã Ra"]["checkedOutAt"]


def test_phan_hoi_them_khach_moi_co_du_truong_gio(client: TestClient, session_test: sessionmaker[Session]) -> None:
    lead = tao_user(session_test, "Trưởng Ban", "lead@dau.edu.vn", roles=ORG)
    ev = tao_su_kien(session_test, lead.id, is_published=True)
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, lead.email)}"}
    r = client.post(f"/api/events/{ev.id}/invitations", headers=h,
                    json={"fullName": "Khách Mới", "email": "khach.moi@truong-ngoai.test", "organization": "Đại học Mẫu"})
    assert r.status_code == 201
    assert set(r.json()) == {
        "id", "eventId", "fullName", "email", "organization", "note", "status", "createdAt", "updatedAt",
        "checkedInAt", "checkedOutAt",
    }
    assert r.json()["checkedInAt"] is None
