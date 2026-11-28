"""N10 — camera hai cửa trên màn quản lý + chống giả mạo theo từng cửa (docs/09 mục 3.4, BR-74..BR-76).

- BR-74: Trưởng ban bật / tắt chống giả mạo từng cửa; tắt thì nhận ra là ghi ngay, bản ghi đánh dấu không qua thử thách.
- BR-75: cửa tắt chống giả mạo, nhiều mặt -> lấy mặt to hẳn (hàm thuần `chon_mat`).
- BR-76: khung hình mới nhất của trạm chỉ trong bộ nhớ, Trưởng ban + Nhóm Check-in xem được, gỡ trạm là mất.

Đường màn hình (CLAUDE.md mục 12): danh sách trạm -> id TỪ PHẢN HỒI -> lấy khung hình của đúng trạm đó.
"""

import base64
from typing import Generator

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.ai.face_engine import chon_mat
from app.models.audit_log import ACTION_SESSION_LIVENESS, AuditLog
from app.models.event_member import EVENT_TEAM_GUESTS, EVENT_TEAM_OPERATIONS, EventMember
from app.models.session import AttendanceRecord
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT
from app.services import khung_hinh_tram
from tests.test_ra_vao import _chuan_bi, _gui, _qua_thu_thach, clean_db  # noqa: F401 — fixture dọn CSDL dùng lại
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
from tests.test_tram import _ghep, _gui_tram, _tao_tram


@pytest.fixture(autouse=True)
def don_khung() -> Generator[None, None, None]:
    khung_hinh_tram.xoa_het()
    yield
    khung_hinh_tram.xoa_het()


def _mat(w: float, h: float) -> np.ndarray:
    return np.array([0, 0, w, h] + [0] * 11, dtype=np.float32)


def test_chon_mat_lon_nhat() -> None:
    mot = [_mat(100, 100)]
    assert chon_mat(mot, False) is mot[0]
    to, nho = _mat(200, 200), _mat(90, 90)
    assert chon_mat([nho, to], True) is to  # 40000 >= 2 x 8100
    assert chon_mat([nho, to], False) is None  # cửa bật chống giả mạo: vẫn từ chối nhiều mặt
    assert chon_mat([_mat(120, 120), _mat(100, 100)], True) is None  # gần bằng nhau: không đoán


def _dat(client: TestClient, session_id: str, headers: dict, huong: str, bat: bool, che_do: str = ""):
    """bat=True -> ACTION (có động tác), False -> OFF; `che_do` ghi đè (vd PASSIVE)."""
    mode = che_do or ("ACTION" if bat else "OFF")
    return client.put(f"/api/sessions/{session_id}/liveness", headers=headers, json={"direction": huong, "mode": mode})


def test_bat_tat_chong_gia_mao_quyen_va_nhat_ky(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
):
    organizer, _, _, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    phien = client.get(f"/api/sessions/{session_id}", headers=headers).json()
    assert (phien["livenessModeIn"], phien["livenessModeOut"]) == ("ACTION", "ACTION")  # test: mặc định ACTION

    r = _dat(client, session_id, headers, "OUT", False)
    assert r.status_code == 200, r.text
    assert (r.json()["livenessModeIn"], r.json()["livenessModeOut"]) == ("ACTION", "OFF")
    assert _dat(client, session_id, headers, "OUT", False).status_code == 200  # gửi lại: không đổi gì
    assert _dat(client, session_id, headers, "SIDEWAYS", True).status_code == 400  # quy uoc du an: sai du lieu -> 400
    with session_test() as s:
        nk = s.query(AuditLog).filter(AuditLog.action == ACTION_SESSION_LIVENESS).all()
        assert [n.reason for n in nk] == ["Chống giả mạo cửa RA: Tắt"]

    # Chỉ Trưởng ban: Nhóm Check-in, Nhóm Mời khách, Admin đều 403
    ops = tao_user(session_test, email="ops.n10@dau.edu.vn", full_name="Vận Hành", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    gst = tao_user(session_test, email="gst.n10@dau.edu.vn", full_name="Mời Khách", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    adm = tao_user(session_test, email="adm.n10@dau.edu.vn", full_name="Quản Trị", roles=[ROLE_ADMIN])
    with session_test() as s:
        s.add(EventMember(event_id=event_id, user_id=ops.id, team=EVENT_TEAM_OPERATIONS, added_by_id=organizer.id))
        s.add(EventMember(event_id=event_id, user_id=gst.id, team=EVENT_TEAM_GUESTS, added_by_id=organizer.id))
        s.commit()
    for u in (ops, gst, adm):
        h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=u.email)}"}
        assert _dat(client, session_id, h, "IN", False).status_code == 403, u.email

    # Phiên đã xác nhận -> 409
    assert client.post(f"/api/sessions/{session_id}/close", headers=headers).status_code == 200
    assert client.post(f"/api/sessions/{session_id}/confirm", headers=headers).status_code == 200
    assert _dat(client, session_id, headers, "IN", False).status_code == 409


def test_cua_vao_tat_chong_gia_mao_ghi_ngay_khong_thu_thach(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    # Cửa VÀO bật (mặc định): vẫn mở thử thách như cũ
    assert _gui(client, session_id, headers, "IN").json()["outcome"] == "CHALLENGE_PENDING"

    assert _dat(client, session_id, headers, "IN", False).status_code == 200
    # Người đang đi: không ở giữa khung, quay nghiêng — cửa tắt chống giả mạo không xét các điều kiện này
    fake_liveness_engine.tam_mat = (0.05, 0.05)
    fake_liveness_engine.goc_quay = 35.0
    res = _gui(client, session_id, headers, "IN").json()
    assert res["outcome"] == "ACCEPTED", res
    assert res["challenge"] is None and res["livenessPassed"] is False
    assert res["participant"]["id"] == part_a.id
    kiem_tra_khong_lo_thong_tin_nhay_cam(res)
    with session_test() as s:
        rec = s.query(AttendanceRecord).filter(AttendanceRecord.participant_id == part_a.id).one()
        assert rec.liveness_passed is False  # báo cáo phân biệt được lượt không qua thử thách
    # Đi qua lần nữa: đã check-in, tông trung tính như cũ
    assert _gui(client, session_id, headers, "IN").json()["outcome"] == "ALREADY_RECORDED"


def test_cua_ra_tat_chong_gia_mao_tram_check_out_ngay(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    assert _qua_thu_thach(client, session_id, headers, fake_liveness_engine)["outcome"] == "ACCEPTED"
    ma_tram = _ghep(client, _tao_tram(client, session_id, headers, "OUT", "Cửa ra").json()["pairCode"]).json()["stationToken"]
    assert client.get("/api/stations/me", headers={"X-Station-Token": ma_tram}).json()["livenessMode"] == "ACTION"

    assert _dat(client, session_id, headers, "OUT", False).status_code == 200
    assert client.get("/api/stations/me", headers={"X-Station-Token": ma_tram}).json()["livenessMode"] == "OFF"
    res = _gui_tram(client, ma_tram).json()
    assert res["outcome"] == "CHECKED_OUT" and res["challenge"] is None, res
    # Cửa VÀO vẫn bật: vào lại phải qua thử thách
    assert _gui(client, session_id, headers, "IN").json()["outcome"] == "CHALLENGE_PENDING"


def test_man_quan_ly_xem_khung_hinh_va_ket_qua_cua_tram(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    organizer, part_a, _, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    tao = _tao_tram(client, session_id, headers, "IN", "Cửa phụ").json()
    ma_tram = _ghep(client, tao["pairCode"]).json()["stationToken"]
    assert _dat(client, session_id, headers, "IN", False).status_code == 200
    assert _gui_tram(client, ma_tram).json()["outcome"] == "ACCEPTED"

    # Đường màn hình: danh sách trạm -> id từ phản hồi -> khung hình
    [tram] = client.get(f"/api/sessions/{session_id}/stations", headers=headers).json()
    assert tram["hasFrame"] is True
    assert tram["lastResult"]["outcome"] == "ACCEPTED"
    assert tram["lastResult"]["fullName"] == part_a.full_name
    assert set(tram["lastResult"]) == {"outcome", "fullName", "organization", "at"}  # không email, không MSSV
    kh = client.get(f"/api/sessions/{session_id}/stations/{tram['id']}/frame", headers=headers)
    assert kh.status_code == 200
    assert kh.headers["content-type"] == "image/jpeg" and kh.headers["cache-control"] == "no-store"
    assert kh.content == base64.b64decode(sample_image_base64().split(",", 1)[1])

    # Nhóm Check-in xem được; Nhóm Mời khách và người ngoài không
    ops = tao_user(session_test, email="ops.kh@dau.edu.vn", full_name="Vận Hành", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    gst = tao_user(session_test, email="gst.kh@dau.edu.vn", full_name="Mời Khách", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    with session_test() as s:
        s.add(EventMember(event_id=event_id, user_id=ops.id, team=EVENT_TEAM_OPERATIONS, added_by_id=organizer.id))
        s.add(EventMember(event_id=event_id, user_id=gst.id, team=EVENT_TEAM_GUESTS, added_by_id=organizer.id))
        s.commit()
    duong = f"/api/sessions/{session_id}/stations/{tram['id']}/frame"
    h_ops = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=ops.email)}"}
    h_gst = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=gst.email)}"}
    assert client.get(duong, headers=h_ops).status_code == 200
    assert client.get(duong, headers=h_gst).status_code == 403
    assert client.get(duong).status_code == 401

    # Gỡ trạm: khung hình và kết quả mất ngay
    assert client.post(f"/api/sessions/{session_id}/stations/{tram['id']}/revoke", headers=headers).status_code == 200
    assert client.get(duong, headers=headers).status_code == 404
    [sau] = client.get(f"/api/sessions/{session_id}/stations", headers=headers).json()
    assert sau["hasFrame"] is False and sau["lastResult"] is None


def test_khung_hinh_het_han_va_chi_nhan_anh() -> None:
    from datetime import timedelta

    from app.core.time import utcnow

    now = utcnow()
    jpg = base64.b64decode(sample_image_base64().split(",", 1)[1])
    khung_hinh_tram.ghi_khung("t1", b"khong-phai-anh", now)
    assert khung_hinh_tram.lay_khung("t1", now) is None
    khung_hinh_tram.ghi_khung("t1", jpg, now)
    assert khung_hinh_tram.lay_khung("t1", now + timedelta(seconds=khung_hinh_tram.HET_HAN_GIAY)) == jpg
    assert khung_hinh_tram.lay_khung("t1", now + timedelta(seconds=khung_hinh_tram.HET_HAN_GIAY + 1)) is None
    assert khung_hinh_tram.giai_ma("@@@ khong phai base64") is None
