"""Kiểm thử báo cáo ra / vào (docs/09 mục 5, N4).

Đường màn hình (CLAUDE.md mục 12): GET /reports/events/{id} -> lấy `recordId` của dòng TỪ PHẢN HỒI ->
GET /attendance/{recordId}/movements bằng chính id đó (bấm một người để xem dòng thời gian).
"""

import csv
import io
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.core.time import utcnow
from app.models.audit_log import ACTION_REPORT_EXPORT, AuditLog
from app.models.event import Event
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT
from tests.test_ra_vao import _chuan_bi, _qua_thu_thach, _thu_cong, clean_db  # noqa: F401
from tests.test_recognize import (
    FakeFaceEngine,
    FakeLivenessEngine,
    dang_nhap_lay_token,
    fake_face_engine,  # noqa: F401
    fake_liveness_engine,  # noqa: F401
    tao_user,
)


def _vao_ra_vao(client, session_id, headers, live, part_id):
    """part_a: vào (khuôn mặt) -> ra (khuôn mặt) -> vào lại (thủ công)."""
    assert _qua_thu_thach(client, session_id, headers, live)["outcome"] == "ACCEPTED"
    assert _qua_thu_thach(client, session_id, headers, live, huong="OUT")["outcome"] == "CHECKED_OUT"
    assert _thu_cong(client, session_id, headers, part_id, "IN", ly_do="Camera cửa vào lỗi", nn="CAMERA_ERROR").status_code == 200


def test_duong_man_hinh_bao_cao_den_dong_thoi_gian(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, part_b, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    _vao_ra_vao(client, session_id, headers, fake_liveness_engine, part_a.id)

    bc = client.get(f"/api/reports/events/{event_id}", headers=headers)
    assert bc.status_code == 200
    s = bc.json()["summary"]
    assert (s["presentCount"], s["insideCount"], s["checkedOutCount"]) == (1, 1, 0)
    assert s["minPresencePercent"] is None and s["enoughPresenceCount"] is None
    dong_a = next(r for r in bc.json()["rows"] if r["participantId"] == part_a.id)
    dong_b = next(r for r in bc.json()["rows"] if r["participantId"] == part_b.id)
    assert dong_a["movementCount"] == 2 and dong_a["lastOutAt"] is None  # đang ở trong sau khi vào lại
    assert dong_b["status"] == "ABSENT" and dong_b["presenceSeconds"] == 0

    # Bấm người đó -> dòng thời gian bằng recordId lấy từ báo cáo
    tl = client.get(f"/api/attendance/{dong_a['recordId']}/movements", headers=headers)
    assert tl.status_code == 200, tl.text
    assert [(m["direction"], m["source"]) for m in tl.json()] == [("IN", "FACE"), ("OUT", "FACE"), ("IN", "MANUAL")]


def test_ve_som_va_khong_ghi_gio_ra_sau_khi_ket_thuc(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    """part_a ra sớm (sự kiện còn 3 giờ) -> Về sớm; khi sự kiện kết thúc, người còn trong -> Không ghi giờ ra."""
    _, part_a, _, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    assert _qua_thu_thach(client, session_id, headers, fake_liveness_engine)["outcome"] == "ACCEPTED"
    assert _qua_thu_thach(client, session_id, headers, fake_liveness_engine, huong="OUT")["outcome"] == "CHECKED_OUT"
    s = client.get(f"/api/reports/events/{event_id}", headers=headers).json()["summary"]
    assert (s["checkedOutCount"], s["earlyLeaveCount"]) == (1, 1)

    # Vào lại rồi để sự kiện kết thúc mà không ra -> Không ghi giờ ra, thời gian có mặt là ước tính
    assert _thu_cong(client, session_id, headers, part_a.id, "IN", ly_do="Quay lại sau giờ nghỉ", nn="MANUAL_CHOICE").status_code == 200
    with session_test() as db:
        ev = db.query(Event).filter_by(id=event_id).one()
        ev.ends_at = utcnow() - timedelta(minutes=1)
        ev.min_presence_percent = 80
        db.commit()
    bc = client.get(f"/api/reports/events/{event_id}", headers=headers).json()
    s = bc["summary"]
    assert (s["noCheckoutCount"], s["earlyLeaveCount"], s["insideCount"]) == (1, 0, 1)
    dong = next(r for r in bc["rows"] if r["participantId"] == part_a.id)
    assert dong["noCheckout"] is True and dong["presenceEstimated"] is True
    # Ngưỡng 80 % được xét vì phiên đã đóng: người này có mặt ~1 giờ / 4 giờ -> chưa đủ
    assert s["minPresencePercent"] == 80
    assert dong["enoughPresence"] is False and s["enoughPresenceCount"] == 0


def test_luong_ra_vao_theo_khoang(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, _, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    rong = client.get(f"/api/reports/events/{event_id}/flow", headers=headers)
    assert rong.status_code == 200 and rong.json()["buckets"] == []

    _vao_ra_vao(client, session_id, headers, fake_liveness_engine, part_a.id)
    f = client.get(f"/api/reports/events/{event_id}/flow", headers=headers).json()
    assert f["bucketMinutes"] == 10
    b = f["buckets"]
    assert sum(x["inCount"] for x in b) == 2 and sum(x["outCount"] for x in b) == 1
    assert b[-1]["inside"] == 1
    assert all(x["inside"] >= 0 for x in b)
    # Các khoảng liền nhau, cách đúng 10 phút
    from datetime import datetime

    moc = [datetime.fromisoformat(x["start"]) for x in b]
    assert all((m2 - m1) == timedelta(minutes=10) for m1, m2 in zip(moc, moc[1:]))


def test_xuat_csv_luot_ra_vao_va_cot_moi(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    organizer, part_a, _, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    _vao_ra_vao(client, session_id, headers, fake_liveness_engine, part_a.id)

    res = client.get(f"/api/reports/events/{event_id}/movements/export", headers=headers)
    assert res.status_code == 200
    assert "luot-ra-vao-" in res.headers["content-disposition"]
    noi_dung = res.content.decode("utf-8")
    assert noi_dung.startswith("﻿")
    dong = list(csv.reader(io.StringIO(noi_dung[1:])))
    assert dong[0] == ["Họ tên", "Đơn vị", "Hướng", "Thời điểm", "Nguồn", "Trạm", "Nguyên nhân thủ công", "Lý do", "Người ghi"]
    assert [(r[0], r[2], r[4]) for r in dong[1:]] == [
        (part_a.full_name, "Vào", "Khuôn mặt"),
        (part_a.full_name, "Ra", "Khuôn mặt"),
        (part_a.full_name, "Vào", "Thủ công"),
    ]
    assert dong[3][6] == "Lỗi camera" and dong[3][7] == "Camera cửa vào lỗi" and dong[3][8] == organizer.full_name
    assert "@" not in noi_dung  # không email

    # File danh sách có thêm 4 cột ra / vào
    ds = list(csv.reader(io.StringIO(client.get(f"/api/reports/events/{event_id}/export", headers=headers).content.decode("utf-8")[1:])))
    dong_a = next(r for r in ds[1:] if r[0] == part_a.full_name)
    assert dong_a[8] == "2"  # Số lượt ra/vào
    assert dong_a[9].isdigit()  # Thời gian có mặt (phút)

    with session_test() as db:
        assert db.query(AuditLog).filter_by(action=ACTION_REPORT_EXPORT, reason="Lượt ra vào").count() == 1


def test_quyen_luong_va_xuat_luot(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, _, _, event_id, _, _ = _chuan_bi(session_test, client, fake_face_engine)
    khac = tao_user(session_test, email="org_khac_bc@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=khac.email)}"}
    assert client.get(f"/api/reports/events/{event_id}/flow", headers=h).status_code in (403, 404)
    assert client.get(f"/api/reports/events/{event_id}/movements/export", headers=h).status_code in (403, 404)
    sv = tao_user(session_test, email="sv_bc@dau.edu.vn")
    h2 = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=sv.email)}"}
    assert client.get(f"/api/reports/events/{event_id}/flow", headers=h2).status_code == 403
