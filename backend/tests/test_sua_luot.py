"""BR-67 — Trưởng ban thêm / xóa lượt ra / vào SAU khi phiên đã xác nhận (docs/09 mục 2.2).

Đường màn hình (CLAUDE.md mục 12): nhật ký ra/vào -> recordId TỪ PHẢN HỒI -> thêm / xóa lượt -> dòng thời gian + lịch sử.
"""

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.core.time import utcnow
from app.models.audit_log import ACTION_ATTENDANCE_MOVEMENT_EDIT, AuditLog
from app.models.event_member import EVENT_TEAM_OPERATIONS, EventMember
from app.models.session import ATTENDANCE_SOURCE_MANUAL, ATTENDANCE_STATUS_PRESENT, AttendanceRecord
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT
from app.services.sua_luot_service import kiem_luan_phien
from tests.test_ra_vao import _chuan_bi, _qua_thu_thach, clean_db  # noqa: F401 — fixture dọn CSDL dùng lại
from tests.test_recognize import (
    FakeFaceEngine,
    FakeLivenessEngine,
    dang_nhap_lay_token,
    fake_face_engine,  # noqa: F401
    fake_liveness_engine,  # noqa: F401
    tao_user,
)


def _iso(dt) -> str:
    return dt.isoformat()


def test_kiem_luan_phien() -> None:
    t = utcnow()
    assert kiem_luan_phien([("IN", t), ("OUT", t), ("IN", t)])
    assert not kiem_luan_phien([("IN", t), ("IN", t)])
    assert not kiem_luan_phien([("OUT", t)])


def _phien_da_xac_nhan(client, session_test, face, live):
    organizer, part_a, _, event_id, session_id, headers = _chuan_bi(session_test, client, face)
    assert _qua_thu_thach(client, session_id, headers, live)["outcome"] == "ACCEPTED"
    with session_test() as s:  # đẩy giờ check-in về 2 giờ trước để thêm được lượt trong quá khứ
        rec = s.query(AttendanceRecord).filter(AttendanceRecord.participant_id == part_a.id).one()
        rec.recorded_at = utcnow() - timedelta(hours=2)
        s.commit()
    assert client.post(f"/api/sessions/{session_id}/close", headers=headers).status_code == 200
    assert client.post(f"/api/sessions/{session_id}/confirm", headers=headers).status_code == 200
    return organizer, part_a, event_id, session_id, headers


def test_them_xoa_luot_sau_xac_nhan_duong_man_hinh(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, event_id, _, headers = _phien_da_xac_nhan(client, session_test, fake_face_engine, fake_liveness_engine)
    [dong] = client.get(f"/api/reports/events/{event_id}/movements", headers=headers).json()
    rid = dong["recordId"]
    them = lambda huong, luc, ly_do="Quên check-out ở cửa ra": client.post(  # noqa: E731
        f"/api/attendance/{rid}/movements", headers=headers, json={"direction": huong, "at": _iso(luc), "reason": ly_do}
    )
    now = utcnow()

    r = them("OUT", now - timedelta(hours=1))
    assert r.status_code == 201, r.text
    assert [(x["direction"], x["isFirst"]) for x in r.json()] == [("IN", True), ("OUT", False)]
    # Không xen kẽ / trước check-in / tương lai / lý do ngắn -> từ chối
    assert them("OUT", now - timedelta(minutes=30)).status_code == 422
    assert them("IN", now - timedelta(hours=3)).status_code == 422
    assert them("IN", now + timedelta(hours=1)).status_code == 422
    assert them("IN", now - timedelta(minutes=30), "ngắn").status_code == 400
    r = them("IN", now - timedelta(minutes=30), "Quay lại sau giờ nghỉ")
    assert r.status_code == 201, r.text
    luot = r.json()
    assert [x["direction"] for x in luot] == ["IN", "OUT", "IN"]
    assert all(x["source"] == ATTENDANCE_SOURCE_MANUAL for x in luot[1:])

    xoa = lambda mid, ly_do="Ghi nhầm lượt": client.request(  # noqa: E731
        "DELETE", f"/api/attendance/{rid}/movements/{mid}", headers=headers, json={"reason": ly_do}
    )
    assert xoa(luot[1]["id"]).status_code == 422  # xóa RA ở giữa -> VÀO, VÀO
    assert xoa(rid).status_code == 404  # lượt check-in đầu tiên không xóa ở đây
    assert xoa(luot[2]["id"]).status_code == 200
    r = xoa(luot[1]["id"])
    assert r.status_code == 200 and [x["direction"] for x in r.json()] == ["IN"]

    ls = client.get(f"/api/attendance/{rid}/changes", headers=headers).json()
    dong_luot = [c for c in ls if c["field"] == "movement"]
    assert len(dong_luot) == 4
    assert sum(1 for c in dong_luot if c["oldValue"] is None and c["newValue"].startswith("Ra · ")) == 1
    assert sum(1 for c in dong_luot if c["newValue"] is None) == 2
    with session_test() as s:
        assert s.query(AuditLog).filter(AuditLog.action == ACTION_ATTENDANCE_MOVEMENT_EDIT).count() == 4
        nk = s.query(AuditLog).filter(AuditLog.action == ACTION_ATTENDANCE_MOVEMENT_EDIT).first()
        assert nk is not None and nk.target_label == part_a.full_name


def test_chua_xac_nhan_va_phan_quyen(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    organizer, part_a, _, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    assert _qua_thu_thach(client, session_id, headers, fake_liveness_engine)["outcome"] == "ACCEPTED"
    with session_test() as s:
        rec = s.query(AttendanceRecord).filter(AttendanceRecord.participant_id == part_a.id).one()
        rec.recorded_at = utcnow() - timedelta(hours=2)
        rid = rec.id
        s.commit()
    body = {"direction": "OUT", "at": _iso(utcnow() - timedelta(hours=1)), "reason": "Quên check-out ở cửa ra"}
    r = client.post(f"/api/attendance/{rid}/movements", headers=headers, json=body)
    assert r.status_code == 409, r.text  # phiên chưa xác nhận: dùng check-out thủ công

    assert client.post(f"/api/sessions/{session_id}/close", headers=headers).status_code == 200
    assert client.post(f"/api/sessions/{session_id}/confirm", headers=headers).status_code == 200
    ops = tao_user(session_test, email="ops.sl@dau.edu.vn", full_name="Vận Hành", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    adm = tao_user(session_test, email="adm.sl@dau.edu.vn", full_name="Quản Trị", roles=[ROLE_ADMIN])
    with session_test() as s:
        s.add(EventMember(event_id=event_id, user_id=ops.id, team=EVENT_TEAM_OPERATIONS, added_by_id=organizer.id))
        s.commit()
    for u in (ops, adm):
        h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=u.email)}"}
        assert client.post(f"/api/attendance/{rid}/movements", headers=h, json=body).status_code == 403, u.email

    # BR-53: Trưởng ban không sửa lượt của chính mình
    with session_test() as s:
        minh = AttendanceRecord(
            session_id=session_id, participant_id=organizer.id, status=ATTENDANCE_STATUS_PRESENT,
            source=ATTENDANCE_SOURCE_MANUAL, manual_reason="MANUAL_CHOICE", reason_note="Ghi tay",
            recorded_at=utcnow() - timedelta(hours=2),
        )
        s.add(minh)
        s.commit()
        mid = minh.id
    assert client.post(f"/api/attendance/{mid}/movements", headers=headers, json=body).status_code == 403
