"""Kiểm thử ra / vào (docs/09 mục 2, BR-60..BR-66): hàm tính thuần + đường màn hình qua API.

Đường màn hình (CLAUDE.md mục 12): trạm VÀO / RA gửi khung hình -> GET /sessions/{id}/attendance lấy id bản ghi TỪ
PHẢN HỒI -> GET /attendance/{id}/movements bằng chính id đó.
"""

from datetime import datetime, timedelta, timezone
from typing import Generator, Optional

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.ai.liveness import CHALLENGE_BLINK, CHALLENGE_TURN_LEFT, CHALLENGE_TURN_RIGHT
from app.core.config import settings
from app.core.time import utcnow
from app.models.audit_log import ACTION_ATTENDANCE_MOVEMENT_MANUAL, AuditLog
from app.models.event import Event
from app.models.face_profile import FACE_PROFILE_ACTIVE, FACE_PROFILE_PENDING_VERIFICATION, FaceChallenge
from app.models.session import (
    ATTENDANCE_SOURCE_FACE,
    ATTENDANCE_SOURCE_MANUAL,
    ATTENDANCE_STATUS_ABSENT,
    ATTENDANCE_STATUS_PRESENT,
    MANUAL_REASON_MANUAL_CHOICE,
    MOVEMENT_DIRECTION_IN,
    MOVEMENT_DIRECTION_OUT,
    SESSION_STATUS_CLOSED,
    SESSION_STATUS_CONFIRMED,
    SESSION_STATUS_OPEN,
    AttendanceMovement,
    AttendanceRecord,
    CheckinSession,
)
from app.services.ra_vao import tom_tat_ra_vao, tram_ra_con_mo
from tests.test_recognize import (
    FakeFaceEngine,
    FakeLivenessEngine,
    dang_nhap_lay_token,
    fake_face_engine,  # noqa: F401 — fixture dùng lại
    fake_liveness_engine,  # noqa: F401 — fixture dùng lại
    gan_ho_so_khuon_mat,
    kiem_tra_khong_lo_thong_tin_nhay_cam,
    sample_image_base64,
    setup_event_va_session,
    tao_vector,
)

# =============================================================================
# 1. Hàm tính thuần — không CSDL
# =============================================================================

T0 = datetime(2026, 12, 7, 1, 0, tzinfo=timezone.utc)  # 08:00 giờ VN


def _su_kien(gio: float = 2.0, nguong: Optional[int] = None) -> Event:
    return Event(starts_at=T0, ends_at=T0 + timedelta(hours=gio), min_presence_percent=nguong)


def _ban_ghi(vao_luc: Optional[datetime], status: str = ATTENDANCE_STATUS_PRESENT) -> AttendanceRecord:
    return AttendanceRecord(
        id="r1",
        status=status,
        source=ATTENDANCE_SOURCE_FACE if vao_luc else None,
        recorded_at=vao_luc,
    )


def _luot(huong: str, luc: datetime, i: int) -> AttendanceMovement:
    return AttendanceMovement(id=f"m{i}", direction=huong, at=luc, source=ATTENDANCE_SOURCE_FACE)


def _phut(p: float) -> datetime:
    return T0 + timedelta(minutes=p)


def test_chua_check_in_va_vang_deu_rong():
    ev = _su_kien()
    assert tom_tat_ra_vao(_ban_ghi(None, ATTENDANCE_STATUS_ABSENT), [], ev, SESSION_STATUS_OPEN, _phut(10)).inside is False
    # Bị sửa thành Vắng sau xác nhận dù vẫn còn nguồn FACE -> coi như không có mặt
    vang = _ban_ghi(_phut(0), ATTENDANCE_STATUS_ABSENT)
    tt = tom_tat_ra_vao(vang, [_luot("OUT", _phut(30), 1)], ev, SESSION_STATUS_CONFIRMED, _phut(200))
    assert (tt.inside, tt.presence_seconds, tt.movement_count, tt.early_leave) == (False, 0, 0, False)


def test_dang_trong_khi_su_kien_dien_ra_dem_toi_bay_gio():
    tt = tom_tat_ra_vao(_ban_ghi(_phut(5)), [], _su_kien(), SESSION_STATUS_OPEN, _phut(35))
    assert tt.inside is True
    assert tt.presence_seconds == 30 * 60
    assert tt.presence_estimated is False
    assert tt.no_checkout is False
    assert tt.last_out_at is None
    assert tt.enough_presence is None  # sự kiện không đặt ngưỡng


def test_ra_som_gan_nhan_ve_som():
    tt = tom_tat_ra_vao(_ban_ghi(_phut(0)), [_luot("OUT", _phut(60), 1)], _su_kien(), SESSION_STATUS_OPEN, _phut(70))
    assert tt.inside is False
    assert tt.last_out_at == _phut(60)
    assert tt.early_leave is True
    assert tt.presence_seconds == 60 * 60


def test_ra_dung_nguong_ve_som_khong_gan_nhan():
    # ends_at = phút 120, EARLY_LEAVE = 15 -> ra ở phút 105 là đúng ngưỡng, KHÔNG về sớm (so sánh nghiêm ngặt)
    ra = _phut(120 - settings.EARLY_LEAVE_MINUTES)
    tt = tom_tat_ra_vao(_ban_ghi(_phut(0)), [_luot("OUT", ra, 1)], _su_kien(), SESSION_STATUS_CLOSED, _phut(130))
    assert tt.early_leave is False


def test_ra_vao_lai_cong_don_thoi_gian():
    luot = [_luot("OUT", _phut(40), 1), _luot("IN", _phut(55), 2), _luot("OUT", _phut(120), 3)]
    tt = tom_tat_ra_vao(_ban_ghi(_phut(0)), luot, _su_kien(), SESSION_STATUS_CLOSED, _phut(130))
    assert tt.movement_count == 3
    assert tt.presence_seconds == (40 + 65) * 60
    assert tt.early_leave is False
    assert tt.inside is False


def test_khong_check_out_khi_phien_dong_uoc_tinh_toi_ends_at():
    tt = tom_tat_ra_vao(_ban_ghi(_phut(10)), [], _su_kien(), SESSION_STATUS_CLOSED, _phut(300))
    assert tt.inside is True
    assert tt.no_checkout is True
    assert tt.presence_estimated is True
    assert tt.presence_seconds == 110 * 60


def test_den_som_chi_tinh_phan_trong_gio_su_kien():
    # check-in 30 phút trước giờ bắt đầu, ra lúc kết thúc -> đúng 120 phút, không 150
    tt = tom_tat_ra_vao(_ban_ghi(_phut(-30)), [_luot("OUT", _phut(120), 1)], _su_kien(), SESSION_STATUS_CLOSED, _phut(130))
    assert tt.presence_seconds == 120 * 60


def test_du_thoi_luong_theo_nguong():
    ev = _su_kien(nguong=80)
    du = tom_tat_ra_vao(_ban_ghi(_phut(0)), [_luot("OUT", _phut(96), 1)], ev, SESSION_STATUS_CLOSED, _phut(130))
    thieu = tom_tat_ra_vao(_ban_ghi(_phut(0)), [_luot("OUT", _phut(95), 1)], ev, SESSION_STATUS_CLOSED, _phut(130))
    assert du.enough_presence is True  # 96/120 = 80 %
    assert thieu.enough_presence is False
    # Phiên còn mở, sự kiện chưa hết: chưa kết luận
    dang = tom_tat_ra_vao(_ban_ghi(_phut(0)), [], ev, SESSION_STATUS_OPEN, _phut(30))
    assert dang.enough_presence is None


def test_tram_ra_con_mo_trong_gia_han():
    ev = _su_kien()
    het = ev.ends_at
    g = settings.CHECKOUT_GRACE_MINUTES
    assert tram_ra_con_mo(SESSION_STATUS_OPEN, ev, het - timedelta(minutes=1)) is True
    assert tram_ra_con_mo(SESSION_STATUS_CLOSED, ev, het + timedelta(minutes=g)) is True
    assert tram_ra_con_mo(SESSION_STATUS_CLOSED, ev, het + timedelta(minutes=g, seconds=1)) is False
    assert tram_ra_con_mo(SESSION_STATUS_CONFIRMED, ev, het) is False


# =============================================================================
# 2. Qua API
# =============================================================================


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(
                text(
                    "TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, "
                    "face_verifications, face_consents, face_profiles, checkin_stations, attendance_movements, attendance_changes, "
                    "attendance_records, checkin_sessions, registrations, events, users CASCADE"
                )
            )
            s.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


def _gui(client: TestClient, session_id: str, headers: dict, huong: Optional[str] = None, challenge_id: Optional[str] = None):
    body: dict = {"imageBase64": sample_image_base64()}
    if huong:
        body["direction"] = huong
    if challenge_id:
        body["challengeId"] = challenge_id
    return client.post(f"/api/sessions/{session_id}/recognize", headers=headers, json=body)


def _qua_thu_thach(
    client: TestClient,
    session_id: str,
    headers: dict,
    live: FakeLivenessEngine,
    huong: Optional[str] = None,
    huong_pha_2: Optional[str] = None,
) -> dict:
    """Pha 1 (mở thử thách) -> làm đúng động tác -> pha 2. Trả JSON pha 2."""
    live.do_nham_mat, live.goc_quay = 0.0, 0.0
    p1 = _gui(client, session_id, headers, huong)
    assert p1.status_code == 200, p1.text
    assert p1.json()["outcome"] == "CHALLENGE_PENDING", p1.json()
    ch = p1.json()["challenge"]
    if ch["type"] == CHALLENGE_BLINK:
        live.do_nham_mat = 0.8
    elif ch["type"] == CHALLENGE_TURN_LEFT:
        live.goc_quay = 20.0
    elif ch["type"] == CHALLENGE_TURN_RIGHT:
        live.goc_quay = -20.0
    p2 = _gui(client, session_id, headers, huong_pha_2, ch["challengeId"])
    live.do_nham_mat, live.goc_quay = 0.0, 0.0
    assert p2.status_code == 200, p2.text
    return p2.json()


def _chuan_bi(session_test, client, face: FakeFaceEngine, status: str = FACE_PROFILE_ACTIVE):
    organizer, part_a, part_b, event_id, session_id = setup_event_va_session(session_test)
    emb = tao_vector(0)
    gan_ho_so_khuon_mat(session_test, part_a.id, emb, status=status)
    face.custom_embedding = emb
    headers = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=organizer.email)}"}
    return organizer, part_a, part_b, event_id, session_id, headers


def test_luong_vao_ra_vao_lai_theo_man_hinh(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)

    # 1. Trạm VÀO (màn cũ không gửi direction) -> ACCEPTED như trước
    vao = _qua_thu_thach(client, session_id, headers, fake_liveness_engine)
    assert vao["outcome"] == "ACCEPTED"
    assert vao["record"]["inside"] is True

    # 2. Trạm RA -> thử thách -> CHECKED_OUT, kèm họ tên + đơn vị, không lộ thông tin nhạy cảm
    ra = _qua_thu_thach(client, session_id, headers, fake_liveness_engine, huong="OUT")
    assert ra["outcome"] == "CHECKED_OUT"
    assert ra["message"].startswith(f"Tạm biệt {part_a.full_name}")
    assert ra["participant"]["id"] == part_a.id
    assert ra["record"]["inside"] is False
    assert ra["record"]["lastOutAt"] is not None
    assert ra["record"]["movementCount"] == 1
    kiem_tra_khong_lo_thong_tin_nhay_cam(ra)

    # 3. Đứng lại trước trạm RA -> ALREADY_CHECKED_OUT ngay ở pha 1, KHÔNG mở thử thách, không thêm lượt
    lai = _gui(client, session_id, headers, "OUT").json()
    assert lai["outcome"] == "ALREADY_CHECKED_OUT"
    assert lai["challenge"] is None
    assert lai["message"].startswith("Đã check-out lúc ")
    assert lai["record"]["movementCount"] == 1

    # 4. Quay lại trạm VÀO -> thử thách -> REENTERED
    vao_lai = _qua_thu_thach(client, session_id, headers, fake_liveness_engine, huong="IN")
    assert vao_lai["outcome"] == "REENTERED"
    assert vao_lai["message"] == f"Chào mừng {part_a.full_name} quay lại"
    assert vao_lai["record"]["inside"] is True
    assert vao_lai["record"]["movementCount"] == 2

    # 5. Đứng tiếp ở trạm VÀO -> ALREADY_RECORDED như cũ
    assert _gui(client, session_id, headers, "IN").json()["outcome"] == "ALREADY_RECORDED"

    # 6. Đường màn hình: danh sách -> id bản ghi từ phản hồi -> dòng thời gian
    ds = client.get(f"/api/sessions/{session_id}/attendance", headers=headers)
    assert ds.status_code == 200
    dong = next(r for r in ds.json() if r["participantId"] == part_a.id)
    assert dong["inside"] is True and dong["movementCount"] == 2
    tl = client.get(f"/api/attendance/{dong['id']}/movements", headers=headers)
    assert tl.status_code == 200, tl.text
    assert [(m["direction"], m["isFirst"], m["source"]) for m in tl.json()] == [
        ("IN", True, "FACE"),
        ("OUT", False, "FACE"),
        ("IN", False, "FACE"),
    ]
    assert tl.json()[0]["id"] == dong["id"]

    # 7. Bộ đếm của phiên
    st = client.get(f"/api/sessions/{session_id}", headers=headers).json()["stats"]
    assert (st["present"], st["inside"], st["checkedOut"]) == (1, 1, 0)
    _qua_thu_thach(client, session_id, headers, fake_liveness_engine, huong="OUT")
    st = client.get(f"/api/sessions/{session_id}", headers=headers).json()["stats"]
    assert (st["present"], st["inside"], st["checkedOut"]) == (1, 0, 1)


def test_tram_ra_nguoi_chua_check_in_khong_ghi_gi(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    res = _gui(client, session_id, headers, "OUT").json()
    assert res["outcome"] == "NOT_CHECKED_IN"
    assert res["participant"] is None and res["record"] is None and res["challenge"] is None
    assert res["message"] == "Chưa check-in — mời gặp ban tổ chức."
    with session_test() as s:
        assert s.query(AttendanceMovement).count() == 0
        assert s.query(FaceChallenge).count() == 0
        rec = s.query(AttendanceRecord).filter_by(participant_id=part_a.id).one()
        assert rec.source is None


def test_huong_o_pha_2_lay_tu_thu_thach_khong_lay_tu_request(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    """Mở thử thách ở trạm VÀO rồi gửi pha 2 kèm direction=OUT: vẫn là check-in, không thành check-out."""
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    res = _qua_thu_thach(client, session_id, headers, fake_liveness_engine, huong="IN", huong_pha_2="OUT")
    assert res["outcome"] == "ACCEPTED"
    with session_test() as s:
        assert s.query(AttendanceMovement).count() == 0
        assert s.query(FaceChallenge).one().direction == MOVEMENT_DIRECTION_IN


def test_huong_sai_bi_tu_choi(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    res = client.post(
        f"/api/sessions/{session_id}/recognize",
        headers=headers,
        json={"imageBase64": sample_image_base64(), "direction": "SIDEWAYS"},
    )
    assert res.status_code == 400
    assert res.json()["code"] == "VALIDATION_ERROR"


def test_tram_ra_sau_gio_ket_thuc_trong_gia_han(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, _, _, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    assert _qua_thu_thach(client, session_id, headers, fake_liveness_engine)["outcome"] == "ACCEPTED"

    # Sự kiện vừa kết thúc 10 phút: phiên tự đóng; trạm VÀO bị chặn, trạm RA vẫn nhận
    with session_test() as s:
        s.query(Event).filter_by(id=event_id).one().ends_at = utcnow() - timedelta(minutes=10)
        s.commit()
    vao = _gui(client, session_id, headers, "IN")
    assert vao.status_code == 409
    assert vao.json()["code"] == "SESSION_CLOSED"
    with session_test() as s:
        assert s.query(CheckinSession).filter_by(id=session_id).one().status == SESSION_STATUS_CLOSED
    ra = _qua_thu_thach(client, session_id, headers, fake_liveness_engine, huong="OUT")
    assert ra["outcome"] == "CHECKED_OUT"
    assert ra["record"]["earlyLeave"] is False

    # Quá hạn gia hạn: trạm RA cũng đóng
    with session_test() as s:
        s.query(Event).filter_by(id=event_id).one().ends_at = utcnow() - timedelta(
            minutes=settings.CHECKOUT_GRACE_MINUTES + 1
        )
        s.commit()
    het = _gui(client, session_id, headers, "OUT")
    assert het.status_code == 409
    assert het.json()["code"] == "SESSION_CLOSED"


def test_tram_ra_phien_da_xac_nhan_bi_chan(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    with session_test() as s:
        sess = s.query(CheckinSession).filter_by(id=session_id).one()
        sess.status = SESSION_STATUS_CONFIRMED
        sess.closed_at = sess.confirmed_at = utcnow()
        s.commit()
    res = _gui(client, session_id, headers, "OUT")
    assert res.status_code == 409
    assert res.json()["code"] == "SESSION_CLOSED"


def test_check_out_thu_cong_trong_luc_thu_thach_ra(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    """Người quản lý check-out thủ công đúng lúc người đó đang làm thử thách ở trạm RA: pha 2 không ghi lượt thứ hai."""
    _, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    _qua_thu_thach(client, session_id, headers, fake_liveness_engine)
    p1 = _gui(client, session_id, headers, "OUT").json()
    assert p1["outcome"] == "CHALLENGE_PENDING"

    tc = client.post(
        f"/api/sessions/{session_id}/attendance/manual-movement",
        headers=headers,
        json={"participantId": part_a.id, "direction": "OUT", "manualReason": "MANUAL_CHOICE", "reasonNote": "Ra cửa phụ"},
    )
    assert tc.status_code == 200, tc.text

    ch = p1["challenge"]
    if ch["type"] == CHALLENGE_BLINK:
        fake_liveness_engine.do_nham_mat = 0.8
    elif ch["type"] == CHALLENGE_TURN_LEFT:
        fake_liveness_engine.goc_quay = 20.0
    else:
        fake_liveness_engine.goc_quay = -20.0
    p2 = _gui(client, session_id, headers, challenge_id=ch["challengeId"]).json()
    assert p2["outcome"] == "ALREADY_CHECKED_OUT"
    with session_test() as s:
        assert s.query(AttendanceMovement).count() == 1


def test_ho_so_cho_xac_minh_da_check_in_thu_cong_van_check_out_duoc(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    """BR-62: danh tính đã được người quản lý xác nhận lúc vào (thủ công) -> giờ ra bằng khuôn mặt vẫn ghi."""
    _, part_a, _, _, session_id, headers = _chuan_bi(
        session_test, client, fake_face_engine, status=FACE_PROFILE_PENDING_VERIFICATION
    )
    tc = client.post(
        f"/api/sessions/{session_id}/attendance/manual",
        headers=headers,
        json={"participantId": part_a.id, "manualReason": "MANUAL_CHOICE", "reasonNote": "Đại biểu, đã gặp trực tiếp"},
    )
    assert tc.status_code == 200, tc.text
    ra = _qua_thu_thach(client, session_id, headers, fake_liveness_engine, huong="OUT")
    assert ra["outcome"] == "CHECKED_OUT"


# =============================================================================
# 3. Ra / vào thủ công (BR-63)
# =============================================================================


def _thu_cong(client, session_id, headers, participant_id, huong, ly_do="Quên quét mặt ở cửa ra", nn="FORGOT_CHECKOUT"):
    return client.post(
        f"/api/sessions/{session_id}/attendance/manual-movement",
        headers=headers,
        json={"participantId": participant_id, "direction": huong, "manualReason": nn, "reasonNote": ly_do},
    )


def test_ra_vao_thu_cong_day_du(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    organizer, part_a, part_b, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)

    # Chưa check-in -> 422
    chua = _thu_cong(client, session_id, headers, part_b.id, "OUT")
    assert chua.status_code == 422
    assert chua.json()["code"] == "BUSINESS_RULE_VIOLATION"

    _qua_thu_thach(client, session_id, headers, fake_liveness_engine)

    # Đang trong mà bấm "vào lại" -> 409
    assert _thu_cong(client, session_id, headers, part_a.id, "IN").status_code == 409

    ra = _thu_cong(client, session_id, headers, part_a.id, "OUT")
    assert ra.status_code == 200, ra.text
    assert ra.json()["inside"] is False and ra.json()["movementCount"] == 1

    # Ra rồi bấm ra lần nữa -> 409
    assert _thu_cong(client, session_id, headers, part_a.id, "OUT").status_code == 409

    vao = _thu_cong(client, session_id, headers, part_a.id, "IN", ly_do="Camera cửa vào lỗi", nn="CAMERA_ERROR")
    assert vao.status_code == 200
    assert vao.json()["inside"] is True

    # Dòng thời gian ghi đúng nguồn, nguyên nhân, người bấm
    tl = client.get(f"/api/attendance/{ra.json()['id']}/movements", headers=headers).json()
    assert [(m["direction"], m["source"], m["manualReason"]) for m in tl[1:]] == [
        (MOVEMENT_DIRECTION_OUT, ATTENDANCE_SOURCE_MANUAL, "FORGOT_CHECKOUT"),
        (MOVEMENT_DIRECTION_IN, ATTENDANCE_SOURCE_MANUAL, "CAMERA_ERROR"),
    ]
    assert tl[1]["actorName"] == organizer.full_name

    with session_test() as s:
        logs = s.query(AuditLog).filter_by(action=ACTION_ATTENDANCE_MOVEMENT_MANUAL).all()
        assert len(logs) == 2
        assert {l.reason for l in logs} == {"Quên quét mặt ở cửa ra", "Camera cửa vào lỗi"}


def test_ra_vao_thu_cong_kiem_dau_vao(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    organizer, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    res = client.post(
        f"/api/sessions/{session_id}/attendance/manual-movement",
        headers=headers,
        json={"participantId": part_a.id, "direction": "UP", "manualReason": "XYZ", "reasonNote": "x" * 301},
    )
    assert res.status_code == 400
    # N12: lý do ngắn / trống không còn là lỗi; chỉ chặn quá 300 ký tự.
    assert set(res.json()["details"].keys()) == {"direction", "manualReason", "reasonNote"}

    # BR-53: không làm cho chính mình
    tu_minh = _thu_cong(client, session_id, headers, organizer.id, "OUT")
    assert tu_minh.status_code == 403

    # Không có trong danh sách -> 404
    assert _thu_cong(client, session_id, headers, "khong-co-id", "OUT").status_code == 404


def test_ra_vao_thu_cong_sau_xac_nhan_bi_chan(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    with session_test() as s:
        rec = s.query(AttendanceRecord).filter_by(participant_id=part_a.id).one()
        rec.status, rec.source = ATTENDANCE_STATUS_PRESENT, ATTENDANCE_SOURCE_MANUAL
        rec.manual_reason, rec.recorded_at = MANUAL_REASON_MANUAL_CHOICE, utcnow()
        sess = s.query(CheckinSession).filter_by(id=session_id).one()
        sess.status = SESSION_STATUS_CONFIRMED
        sess.closed_at = sess.confirmed_at = utcnow()
        s.commit()
    res = _thu_cong(client, session_id, headers, part_a.id, "OUT")
    assert res.status_code == 409
    assert res.json()["code"] == "SESSION_CLOSED"


def test_dong_thoi_gian_nguoi_chua_check_in_rong_va_404(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    ds = client.get(f"/api/sessions/{session_id}/attendance", headers=headers).json()
    dong = next(r for r in ds if r["participantId"] == part_a.id)
    assert dong["status"] == ATTENDANCE_STATUS_ABSENT
    assert client.get(f"/api/attendance/{dong['id']}/movements", headers=headers).json() == []
    assert client.get("/api/attendance/khong-co/movements", headers=headers).status_code == 404
