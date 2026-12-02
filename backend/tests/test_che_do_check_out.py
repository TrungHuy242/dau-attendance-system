"""BR-79 — phiên mặc định CHỈ check-in; Trưởng ban bật "Có check-out" khi cần theo dõi ra / vào (docs/09 mục 3.7).

- Mặc định thật (DEFAULT_CHECKOUT_ENABLED = False): cửa RA, trạm RA, check-out thủ công, thêm lượt sau xác nhận đều bị
  MÁY CHỦ chặn (422) — không dựa vào việc màn hình ẩn công tắc. Báo cáo không gắn "Về sớm" / "Không ghi giờ ra".
- Bật / tắt: chỉ Trưởng ban, có nhật ký; đã có lượt ra hoặc còn trạm cửa RA thì không tắt được (409, kèm lý do).

Đường màn hình (CLAUDE.md mục 12): sự kiện -> phiên TỪ PHẢN HỒI (`GET /sessions/{id}`) -> bật / tắt -> nhận diện.
"""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.time import utcnow
from app.models.audit_log import ACTION_SESSION_CHECKOUT, AuditLog
from app.models.event import Event
from app.models.event_member import EVENT_TEAM_OPERATIONS, EventMember
from app.models.session import (
    ATTENDANCE_SOURCE_FACE,
    ATTENDANCE_STATUS_PRESENT,
    SESSION_STATUS_CLOSED,
    AttendanceRecord,
)
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT
from app.services.ra_vao import tom_tat_ra_vao
from tests.test_ra_vao import _chuan_bi, _gui, _qua_thu_thach, _thu_cong, clean_db  # noqa: F401 — fixture dọn CSDL
from tests.test_recognize import (
    FakeFaceEngine,
    FakeLivenessEngine,
    dang_nhap_lay_token,
    fake_face_engine,  # noqa: F401
    fake_liveness_engine,  # noqa: F401
    tao_user,
)
from tests.test_tram import _tao_tram


@pytest.fixture
def chi_check_in(monkeypatch: pytest.MonkeyPatch) -> None:
    """Giá trị mặc định THẬT của phiên mới (conftest bật cho các test ra / vào viết trước BR-79)."""
    monkeypatch.setattr(settings, "DEFAULT_CHECKOUT_ENABLED", False)


def _dat(client: TestClient, session_id: str, headers: dict, bat: bool):
    return client.put(f"/api/sessions/{session_id}/checkout", headers=headers, json={"enabled": bat})


def test_mac_dinh_chi_check_in_may_chu_chan_moi_duong_ra(
    chi_check_in: None,
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, _, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    phien = client.get(f"/api/sessions/{session_id}", headers=headers).json()
    assert phien["checkoutEnabled"] is False

    # Cửa VÀO chạy như cũ
    vao = _qua_thu_thach(client, session_id, headers, fake_liveness_engine, "IN")
    assert vao["outcome"] == "ACCEPTED", vao

    # Mọi đường RA đều bị máy chủ chặn, kể cả khi gửi thẳng API (màn hình đã ẩn công tắc)
    ra = _gui(client, session_id, headers, "OUT")
    assert ra.status_code == 422, ra.text
    assert "chỉ check-in" in ra.json()["message"]
    assert _tao_tram(client, session_id, headers, "OUT").status_code == 422
    assert _thu_cong(client, session_id, headers, part_a.id, "OUT").status_code == 422
    # Trạm VÀO thứ hai (vd điện thoại ở cửa phụ) vẫn tạo được
    assert _tao_tram(client, session_id, headers, "IN").status_code == 201

    # Báo cáo sau khi đóng phiên: người còn "ở trong" KHÔNG bị gắn "Không ghi giờ ra"
    assert client.post(f"/api/sessions/{session_id}/close", headers=headers).status_code == 200
    bc = client.get(f"/api/reports/events/{event_id}", headers=headers).json()
    assert bc["summary"]["checkoutEnabled"] is False
    assert bc["summary"]["noCheckoutCount"] == 0
    dong = next(r for r in bc["rows"] if r["participantId"] == part_a.id)
    assert dong["noCheckout"] is False and dong["earlyLeave"] is False

    # Thêm lượt sau xác nhận (BR-67) cũng bị chặn
    assert client.post(f"/api/sessions/{session_id}/confirm", headers=headers).status_code == 200
    with session_test() as s:
        rec_id = s.query(AttendanceRecord.id).filter(AttendanceRecord.participant_id == part_a.id).scalar()
    them = client.post(
        f"/api/attendance/{rec_id}/movements",
        headers=headers,
        json={"direction": "OUT", "at": utcnow().isoformat(), "reason": "Thêm lượt ra bị sót"},
    )
    assert them.status_code == 422, them.text


def test_bat_check_out_quyen_nhat_ky_va_khong_tat_khi_da_co_luot_ra(
    chi_check_in: None,
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    organizer, part_a, _, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)

    # Nhóm Check-in không đổi được (chỉ Trưởng ban, như chống giả mạo)
    ops = tao_user(session_test, email="ops.br79@dau.edu.vn", full_name="Vận Hành", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    with session_test() as s:
        s.add(EventMember(event_id=event_id, user_id=ops.id, team=EVENT_TEAM_OPERATIONS, added_by_id=organizer.id))
        s.commit()
    h_ops = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=ops.email)}"}
    assert _dat(client, session_id, h_ops, True).status_code == 403

    r = _dat(client, session_id, headers, True)
    assert r.status_code == 200, r.text
    assert r.json()["checkoutEnabled"] is True
    assert _dat(client, session_id, headers, True).status_code == 200  # gửi lại: không đổi, không ghi thêm nhật ký
    with session_test() as s:
        nk = s.query(AuditLog).filter(AuditLog.action == ACTION_SESSION_CHECKOUT).all()
        assert [n.reason for n in nk] == ["Bật check-out (theo dõi ra / vào)"]

    # Chưa có lượt ra: tắt lại được
    assert _dat(client, session_id, headers, False).json()["checkoutEnabled"] is False
    assert _dat(client, session_id, headers, True).status_code == 200

    # Vào rồi ra bằng khuôn mặt -> đã có lượt ra -> không tắt được nữa
    assert _qua_thu_thach(client, session_id, headers, fake_liveness_engine, "IN")["outcome"] == "ACCEPTED"
    ra = _qua_thu_thach(client, session_id, headers, fake_liveness_engine, "OUT")
    assert ra["outcome"] == "CHECKED_OUT", ra
    tat = _dat(client, session_id, headers, False)
    assert tat.status_code == 409
    assert "1 lượt ra" in tat.json()["message"]

    # Phiên đã xác nhận -> 409
    assert client.post(f"/api/sessions/{session_id}/close", headers=headers).status_code == 200
    assert client.post(f"/api/sessions/{session_id}/confirm", headers=headers).status_code == 200
    assert _dat(client, session_id, headers, True).status_code == 409


def test_con_tram_cua_ra_thi_khong_tat_duoc(
    chi_check_in: None,
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
):
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    assert _dat(client, session_id, headers, True).status_code == 200
    tram = _tao_tram(client, session_id, headers, "OUT")
    assert tram.status_code == 201, tram.text

    tat = _dat(client, session_id, headers, False)
    assert tat.status_code == 409 and "trạm cửa RA" in tat.json()["message"]

    # Gỡ trạm (id lấy TỪ danh sách trạm) rồi tắt được
    ds = client.get(f"/api/sessions/{session_id}/stations", headers=headers).json()
    sid = next(t["id"] for t in ds if t["direction"] == "OUT")
    assert client.post(f"/api/sessions/{session_id}/stations/{sid}/revoke", headers=headers).status_code == 200
    assert _dat(client, session_id, headers, False).status_code == 200


def test_tom_tat_khi_chi_check_in_khong_gan_nhan_ra_vao() -> None:
    now = utcnow()
    su_kien = Event(starts_at=now - timedelta(hours=3), ends_at=now - timedelta(hours=1), min_presence_percent=80)
    rec = AttendanceRecord(
        status=ATTENDANCE_STATUS_PRESENT, source=ATTENDANCE_SOURCE_FACE, recorded_at=now - timedelta(hours=3)
    )
    co = tom_tat_ra_vao(rec, [], su_kien, SESSION_STATUS_CLOSED, now, co_check_out=True)
    assert co.no_checkout is True and co.enough_presence is True
    khong = tom_tat_ra_vao(rec, [], su_kien, SESSION_STATUS_CLOSED, now, co_check_out=False)
    assert khong.inside is True and khong.no_checkout is False and khong.early_leave is False
    assert khong.enough_presence is None
    assert khong.presence_seconds == co.presence_seconds
