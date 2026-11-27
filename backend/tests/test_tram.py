"""Kiểm thử trạm camera ghép bằng mã QR (docs/09 mục 3, BR-70..BR-73).

Đường màn hình (CLAUDE.md mục 12): laptop tạo trạm -> GET danh sách trạm, lấy id TỪ PHẢN HỒI -> điện thoại ghép bằng
mã -> nhận diện qua trạm -> danh sách thấy trạm "đang chạy" -> gỡ đúng id đó.
"""

from datetime import timedelta
from typing import Optional

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.ai.liveness import CHALLENGE_BLINK, CHALLENGE_TURN_LEFT
from app.core.config import settings
from app.core.time import utcnow
from app.models.audit_log import ACTION_STATION_CREATE, ACTION_STATION_REVOKE, AuditLog
from app.models.event import Event
from app.models.session import AttendanceMovement
from app.models.station import CheckinStation
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT
from tests.test_ra_vao import _chuan_bi, _qua_thu_thach, clean_db  # noqa: F401 — fixture dọn CSDL dùng lại
from tests.test_recognize import (
    FakeFaceEngine,
    FakeLivenessEngine,
    dang_nhap_lay_token,
    fake_face_engine,  # noqa: F401
    fake_liveness_engine,  # noqa: F401
    kiem_tra_khong_lo_thong_tin_nhay_cam,
    sample_image_base64,
    tao_user,
)

KHOA_TRAM = {
    "id", "sessionId", "direction", "label", "status", "online", "createdByName",
    "createdAt", "pairExpiresAt", "pairedAt", "lastSeenAt", "revokedAt", "lastResult", "hasFrame",
}


def _tao_tram(client: TestClient, session_id: str, headers: dict, huong: str = "OUT", nhan: Optional[str] = None):
    body: dict = {"direction": huong}
    if nhan is not None:
        body["label"] = nhan
    return client.post(f"/api/sessions/{session_id}/stations", headers=headers, json=body)


def _ghep(client: TestClient, ma: str):
    return client.post("/api/stations/pair", json={"code": ma})


def _gui_tram(client: TestClient, ma_tram: Optional[str], huong_body: Optional[str] = None, challenge_id: Optional[str] = None):
    body: dict = {"imageBase64": sample_image_base64()}
    if huong_body:
        body["direction"] = huong_body
    if challenge_id:
        body["challengeId"] = challenge_id
    h = {"X-Station-Token": ma_tram} if ma_tram else {}
    return client.post("/api/stations/recognize", headers=h, json=body)


def _qua_thu_thach_tram(client: TestClient, ma_tram: str, live: FakeLivenessEngine) -> dict:
    live.do_nham_mat, live.goc_quay = 0.0, 0.0
    p1 = _gui_tram(client, ma_tram)
    assert p1.status_code == 200, p1.text
    assert p1.json()["outcome"] == "CHALLENGE_PENDING", p1.json()
    ch = p1.json()["challenge"]
    if ch["type"] == CHALLENGE_BLINK:
        live.do_nham_mat = 0.8
    elif ch["type"] == CHALLENGE_TURN_LEFT:
        live.goc_quay = 20.0
    else:
        live.goc_quay = -20.0
    p2 = _gui_tram(client, ma_tram, challenge_id=ch["challengeId"])
    live.do_nham_mat, live.goc_quay = 0.0, 0.0
    assert p2.status_code == 200, p2.text
    return p2.json()


def test_duong_man_hinh_tao_ghep_nhan_dien_go(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    organizer, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    # Laptop check-in cho người đó trước (trạm VÀO của người quản lý)
    assert _qua_thu_thach(client, session_id, headers, fake_liveness_engine)["outcome"] == "ACCEPTED"

    # 1. Tạo trạm RA -> mã ghép trả đúng một lần, phản hồi không lộ bản băm
    tao = _tao_tram(client, session_id, headers, "OUT", "Cửa sau")
    assert tao.status_code == 201, tao.text
    assert set(tao.json().keys()) == {"station", "pairCode"}
    assert set(tao.json()["station"].keys()) == KHOA_TRAM
    assert tao.json()["station"]["status"] == "WAITING"
    ma_ghep = tao.json()["pairCode"]
    assert len(ma_ghep) >= 20

    # 2. Danh sách -> id từ phản hồi
    ds = client.get(f"/api/sessions/{session_id}/stations", headers=headers)
    assert ds.status_code == 200
    tram = ds.json()[0]
    assert (tram["label"], tram["direction"], tram["status"], tram["online"]) == ("Cửa sau", "OUT", "WAITING", False)
    assert "pairCode" not in tram

    # 3. Điện thoại ghép (không đăng nhập) -> mã trạm + thông tin màn trạm
    client.cookies.clear()
    ghep = _ghep(client, ma_ghep)
    assert ghep.status_code == 200, ghep.text
    ma_tram = ghep.json()["stationToken"]
    assert ghep.json()["station"]["direction"] == "OUT"
    assert ghep.json()["station"]["sessionStatus"] == "OPEN"
    assert _ghep(client, ma_ghep).status_code == 403  # dùng một lần

    # 4. Nhận diện qua trạm: check-out, lượt mang id trạm
    ra = _qua_thu_thach_tram(client, ma_tram, fake_liveness_engine)
    assert ra["outcome"] == "CHECKED_OUT"
    assert ra["participant"]["id"] == part_a.id
    kiem_tra_khong_lo_thong_tin_nhay_cam(ra)
    with session_test() as s:
        luot = s.query(AttendanceMovement).one()
        assert luot.station_id == tram["id"]
        assert luot.direction == "OUT"

    # 5. Trạm tự xem mình
    me = client.get("/api/stations/me", headers={"X-Station-Token": ma_tram})
    assert me.status_code == 200
    assert me.json()["status"] == "ACTIVE" and me.json()["label"] == "Cửa sau"

    # 6. Laptop thấy trạm đang chạy, gỡ đúng id lấy từ danh sách
    ds = client.get(f"/api/sessions/{session_id}/stations", headers=headers).json()
    assert ds[0]["id"] == tram["id"]
    assert (ds[0]["status"], ds[0]["online"]) == ("ACTIVE", True)
    go = client.post(f"/api/sessions/{session_id}/stations/{tram['id']}/revoke", headers=headers)
    assert go.status_code == 200
    assert go.json()["status"] == "REVOKED"

    # 7. Đã gỡ: nhận diện bị chặn bằng 403 (không 401 — điện thoại không có phiên đăng nhập để làm mới)
    chan = _gui_tram(client, ma_tram)
    assert chan.status_code == 403
    assert chan.json()["code"] == "FORBIDDEN"
    me = client.get("/api/stations/me", headers={"X-Station-Token": ma_tram})
    assert me.status_code == 200 and me.json()["status"] == "REVOKED"

    with session_test() as s:
        assert {l.action for l in s.query(AuditLog).all()} >= {ACTION_STATION_CREATE, ACTION_STATION_REVOKE}
        st = s.query(CheckinStation).one()
        assert st.pair_code_hash is None and st.token_hash != ma_tram  # chỉ lưu bản băm


def test_huong_lay_tu_tram_khong_lay_tu_body(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    """BR-71: trạm RA gửi direction=IN trong body vẫn là trạm RA -> người chưa check-in nhận NOT_CHECKED_IN."""
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    ma = _tao_tram(client, session_id, headers, "OUT").json()["pairCode"]
    ma_tram = _ghep(client, ma).json()["stationToken"]
    res = _gui_tram(client, ma_tram, huong_body="IN").json()
    assert res["outcome"] == "NOT_CHECKED_IN"


def test_tram_vao_check_in_lan_dau(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    ma = _tao_tram(client, session_id, headers, "IN").json()["pairCode"]
    ma_tram = _ghep(client, ma).json()["stationToken"]
    res = _qua_thu_thach_tram(client, ma_tram, fake_liveness_engine)
    assert res["outcome"] == "ACCEPTED"
    assert res["record"]["participantId"] == part_a.id


def test_ma_tram_sai_hoac_thieu_403(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _chuan_bi(session_test, client, fake_face_engine)
    assert _gui_tram(client, None).status_code == 403
    assert _gui_tram(client, "ma-bia").status_code == 403
    assert client.get("/api/stations/me", headers={"X-Station-Token": "ma-bia"}).status_code == 403
    assert _ghep(client, "ma-bia").status_code == 403
    rong = _ghep(client, "")
    assert rong.status_code == 400 and rong.json()["code"] == "VALIDATION_ERROR"


def test_ma_ghep_het_han_va_tram_go_truoc_khi_quet(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    tao = _tao_tram(client, session_id, headers, "OUT").json()
    with session_test() as s:
        s.query(CheckinStation).filter_by(id=tao["station"]["id"]).one().pair_expires_at = utcnow() - timedelta(seconds=1)
        s.commit()
    het = _ghep(client, tao["pairCode"])
    assert het.status_code == 403 and "hết hạn" in het.json()["message"]
    assert client.get(f"/api/sessions/{session_id}/stations", headers=headers).json()[0]["status"] == "EXPIRED"

    tao2 = _tao_tram(client, session_id, headers, "OUT").json()
    assert client.post(f"/api/sessions/{session_id}/stations/{tao2['station']['id']}/revoke", headers=headers).status_code == 200
    assert _ghep(client, tao2["pairCode"]).status_code == 403


def test_tao_tram_theo_trang_thai_phien(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    """Sau giờ kết thúc: trạm VÀO không tạo được, trạm RA được trong khung gia hạn; trạm VÀO đã ghép bị khóa."""
    _, _, _, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    ma_vao = _ghep(client, _tao_tram(client, session_id, headers, "IN").json()["pairCode"]).json()["stationToken"]
    with session_test() as s:
        s.query(Event).filter_by(id=event_id).one().ends_at = utcnow() - timedelta(minutes=5)
        s.commit()

    vao = _tao_tram(client, session_id, headers, "IN")
    assert vao.status_code == 409 and vao.json()["code"] == "SESSION_CLOSED"
    ra = _tao_tram(client, session_id, headers, "OUT")
    assert ra.status_code == 201
    dong = _gui_tram(client, ma_vao)
    assert dong.status_code == 409 and dong.json()["code"] == "SESSION_CLOSED"

    with session_test() as s:
        s.query(Event).filter_by(id=event_id).one().ends_at = utcnow() - timedelta(
            minutes=settings.CHECKOUT_GRACE_MINUTES + 1
        )
        s.commit()
    assert _tao_tram(client, session_id, headers, "OUT").status_code == 409


def test_nguoi_ngoai_su_kien_khong_quan_ly_tram(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    tram_id = _tao_tram(client, session_id, headers, "OUT").json()["station"]["id"]
    khac = tao_user(session_test, email="org_khac@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    h2 = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=khac.email)}"}
    assert _tao_tram(client, session_id, h2, "OUT").status_code in (403, 404)
    assert client.get(f"/api/sessions/{session_id}/stations", headers=h2).status_code in (403, 404)
    assert client.post(f"/api/sessions/{session_id}/stations/{tram_id}/revoke", headers=h2).status_code in (403, 404)
    sv = tao_user(session_test, email="sv_thuong@dau.edu.vn")
    h3 = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=sv.email)}"}
    assert _tao_tram(client, session_id, h3, "OUT").status_code == 403


def test_kiem_dau_vao_tao_tram(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    assert _tao_tram(client, session_id, headers, "UP").status_code == 400
    assert _tao_tram(client, session_id, headers, "OUT", "x" * 61).status_code == 400
    mac_dinh = _tao_tram(client, session_id, headers, "IN", "   ").json()["station"]["label"]
    assert mac_dinh.startswith("Cửa vào")


def test_n7_file_do_ghi_nguon_tram_va_huong(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
    monkeypatch,
    tmp_path,
):
    """N7 (docs/09 mục 3.3): lượt từ trạm ghi `nguon` = tên trạm + 6 ký tự id, `huong` lấy từ trạm (không từ body),
    session_id của trạm. Laptop ghi LAPTOP. Không có danh tính người trong file."""
    import csv
    import glob

    from app.core.do_so_lieu import CSV_HEADER

    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(tmp_path))
    _, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    assert _qua_thu_thach(client, session_id, headers, fake_liveness_engine)["outcome"] == "ACCEPTED"
    tao = _tao_tram(client, session_id, headers, "OUT", "Cửa sau").json()
    ma_tram = _ghep(client, tao["pairCode"]).json()["stationToken"]
    _gui_tram(client, ma_tram, huong_body="IN")

    [duong] = glob.glob(str(tmp_path / "do_*.csv"))
    with open(duong, encoding="utf-8") as f:
        rows = list(csv.reader(f))
    assert rows[0] == CSV_HEADER
    nguon = {(r[9], r[10]) for r in rows[1:]}
    assert ("LAPTOP", "IN") in nguon
    assert (f"TRAM:Cửa sau ({tao['station']['id'][:6]})", "OUT") in nguon
    assert all(r[2] == session_id for r in rows[1:])
    with open(duong, encoding="utf-8") as f:
        noi_dung = f.read()
    assert part_a.id not in noi_dung and part_a.email not in noi_dung and part_a.full_name not in noi_dung
