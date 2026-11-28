"""N11 — chống giả mạo THỤ ĐỘNG + 3 chế độ theo cửa + nhật ký ra/vào (docs/09 mục 3.5, 5b, BR-77).

- Tiền xử lý MiniFASNet đúng mã gốc (cắt quanh khung x2.7, chạm mép thì dịch; 80x80; BGR; KHÔNG chia 255).
- Cửa PASSIVE: không thử thách động tác; ảnh in / màn hình (điểm thấp) bị chặn, không lộ danh tính; mặt thật phải đạt
  đủ PASSIVE_LIVENESS_FRAMES khung mới ghi.
- Phiên mới mặc định PASSIVE khi chạy thật.
- Nhật ký ra/vào: danh sách lượt -> recordId TỪ PHẢN HỒI -> dòng thời gian của đúng người đó (CLAUDE.md mục 12).
"""

from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.ai.chong_gia_mao_thu_dong import PassiveLivenessEngine, chuan_bi_dau_vao, khung_cat
from app.core.config import settings
from app.models.session import AttendanceRecord
from tests.conftest import FakePassiveLivenessEngine
from tests.test_ra_vao import _chuan_bi, _gui, _qua_thu_thach, clean_db  # noqa: F401 — fixture dọn CSDL dùng lại
from tests.test_recognize import (
    FakeFaceEngine,
    FakeLivenessEngine,
    fake_face_engine,  # noqa: F401
    fake_liveness_engine,  # noqa: F401
    kiem_tra_khong_lo_thong_tin_nhay_cam,
)
from tests.test_tram import _ghep, _gui_tram, _tao_tram


# ---------------------------------------------------------------------------- tiền xử lý


def test_khung_cat_quanh_tam_va_dich_khi_cham_mep() -> None:
    # Giữa ảnh 640x480: khung 100x100 tại (270,190) -> 270x270 quanh tâm (320,240)
    x1, y1, x2, y2 = khung_cat(640, 480, (270, 190, 100, 100))
    assert (x2 - x1, y2 - y1) == (270, 270) and abs((x1 + x2) / 2 - 320) <= 1
    # Sát mép trái / trên: DỊCH vào trong, giữ nguyên cỡ (mã gốc), không cắt cụt
    x1, y1, x2, y2 = khung_cat(640, 480, (0, 0, 100, 100))
    assert (x1, y1) == (0, 0) and (x2 - x1, y2 - y1) == (270, 270)
    # Mặt quá to so với ảnh: tỉ lệ bị kẹp để vùng cắt không vượt ảnh
    x1, y1, x2, y2 = khung_cat(200, 200, (50, 50, 100, 100))
    assert 0 <= x1 and x2 <= 199 and 0 <= y1 and y2 <= 199


def test_chuan_bi_dau_vao_khong_chuan_hoa() -> None:
    anh = np.full((480, 640, 3), 200, dtype=np.uint8)
    t = chuan_bi_dau_vao(anh, (270, 190, 100, 100))
    assert t.shape == (1, 3, 80, 80) and t.dtype == np.float32
    assert float(t.max()) == 200.0  # giữ thang 0-255 như mã gốc (không chia 255)


@pytest.mark.skipif(
    not (Path(settings.FACE_MODEL_DIR) / settings.PASSIVE_LIVENESS_MODEL_FILENAME).exists(),
    reason="chưa tải mô hình (python -m app.commands.tai_mo_hinh)",
)
def test_mo_hinh_that_nap_duoc_va_tra_xac_suat() -> None:
    eng = PassiveLivenessEngine()
    anh = (np.random.default_rng(0).random((480, 640, 3)) * 255).astype(np.uint8)
    d = eng.diem_that(anh, (270, 190, 100, 100))
    assert 0.0 <= d <= 1.0
    assert eng.diem_that(anh, None) == 0.0  # không biết mặt ở đâu thì không kết luận là thật


# ---------------------------------------------------------------------------- qua API


def _che_do(client: TestClient, session_id: str, headers: dict, huong: str, mode: str) -> None:
    r = client.put(f"/api/sessions/{session_id}/liveness", headers=headers, json={"direction": huong, "mode": mode})
    assert r.status_code == 200, r.text
    assert r.json()["livenessModeIn" if huong == "IN" else "livenessModeOut"] == mode


def test_cua_thu_dong_mat_that_du_hai_khung_moi_ghi(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
    fake_passive_engine: FakePassiveLivenessEngine,
):
    _, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    _che_do(client, session_id, headers, "IN", "PASSIVE")
    # Đang đi: lệch khung, quay nghiêng — không có động tác nên không xét
    fake_liveness_engine.tam_mat, fake_liveness_engine.goc_quay = (0.05, 0.05), 35.0
    k1 = _gui(client, session_id, headers, "IN").json()
    assert k1["outcome"] == "NO_FACE" and k1["challenge"] is None and k1["participant"] is None  # chờ khung thứ hai
    k2 = _gui(client, session_id, headers, "IN").json()
    assert k2["outcome"] == "ACCEPTED", k2
    assert k2["challenge"] is None and k2["livenessPassed"] is True
    assert k2["participant"]["id"] == part_a.id
    kiem_tra_khong_lo_thong_tin_nhay_cam(k2)
    assert fake_passive_engine.so_lan == 2
    with session_test() as s:
        rec = s.query(AttendanceRecord).filter(AttendanceRecord.participant_id == part_a.id).one()
        assert rec.liveness_passed is True


def test_cua_thu_dong_chan_anh_in_man_hinh_khong_lo_danh_tinh(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
    fake_passive_engine: FakePassiveLivenessEngine,
):
    _, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    _che_do(client, session_id, headers, "IN", "PASSIVE")
    fake_passive_engine.diem = 0.2  # mô hình: ảnh in / màn hình
    for _ in range(5):  # bao nhiêu khung cũng không lọt
        r = _gui(client, session_id, headers, "IN").json()
        assert r["outcome"] == "LIVENESS_FAILED", r
        assert r["participant"] is None and r["similarityScore"] is None  # chặn TRƯỚC khi so khớp: không lộ giống ai
    with session_test() as s:
        assert s.query(AttendanceRecord).filter(AttendanceRecord.participant_id == part_a.id).one().source is None

    # Một khung "thật" xen giữa các khung giả không đủ — cần đủ số khung đạt trong cửa sổ
    fake_passive_engine.diem = 0.99
    assert _gui(client, session_id, headers, "IN").json()["outcome"] == "NO_FACE"
    fake_passive_engine.diem = 0.2
    assert _gui(client, session_id, headers, "IN").json()["outcome"] == "LIVENESS_FAILED"


def test_tram_ra_thu_dong_check_out_khong_dong_tac(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    assert _qua_thu_thach(client, session_id, headers, fake_liveness_engine)["outcome"] == "ACCEPTED"
    _che_do(client, session_id, headers, "OUT", "PASSIVE")
    ma = _ghep(client, _tao_tram(client, session_id, headers, "OUT", "Cửa ra").json()["pairCode"]).json()["stationToken"]
    assert client.get("/api/stations/me", headers={"X-Station-Token": ma}).json()["livenessMode"] == "PASSIVE"
    assert _gui_tram(client, ma).json()["outcome"] == "NO_FACE"
    res = _gui_tram(client, ma).json()
    assert res["outcome"] == "CHECKED_OUT" and res["challenge"] is None, res


def test_phien_moi_mac_dinh_thu_dong_khi_chay_that(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    monkeypatch: pytest.MonkeyPatch,
):
    from tests.test_ban_to_chuc import dang_nhap_lay_token, tao_su_kien, tao_user
    from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT

    monkeypatch.setattr(settings, "DEFAULT_LIVENESS_MODE", "PASSIVE")  # giá trị thật (conftest đặt ACTION cho test cũ)
    lead = tao_user(session_test, "Trưởng Ban", "lead.td@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    ev = tao_su_kien(session_test, lead.id, starts_in_hours=0)
    h = {"Authorization": f"Bearer {dang_nhap_lay_token(client, lead.email)}"}
    phien = client.post(f"/api/events/{ev.id}/session", headers=h)
    assert phien.status_code in (200, 201), phien.text
    assert (phien.json()["livenessModeIn"], phien.json()["livenessModeOut"]) == ("PASSIVE", "PASSIVE")


def test_nhat_ky_ra_vao_duong_man_hinh(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, _, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    assert _qua_thu_thach(client, session_id, headers, fake_liveness_engine)["outcome"] == "ACCEPTED"
    ma = _ghep(client, _tao_tram(client, session_id, headers, "OUT", "Cửa sau").json()["pairCode"]).json()["stationToken"]
    _che_do(client, session_id, headers, "OUT", "OFF")
    assert _gui_tram(client, ma).json()["outcome"] == "CHECKED_OUT"

    ds = client.get(f"/api/reports/events/{event_id}/movements", headers=headers)
    assert ds.status_code == 200, ds.text
    rows = ds.json()
    assert [(r["direction"], r["firstIn"], r["stationLabel"]) for r in rows] == [("IN", True, None), ("OUT", False, "Cửa sau")]
    assert all(r["fullName"] == part_a.full_name for r in rows)
    assert set(rows[0]) == {
        "recordId", "participantId", "fullName", "organization", "direction", "at", "source", "firstIn",
        "stationLabel", "manualReason", "reasonNote", "actorName",
    }  # không email, không MSSV, không SĐT
    # recordId từ phản hồi -> dòng thời gian của đúng người
    tl = client.get(f"/api/attendance/{rows[0]['recordId']}/movements", headers=headers)
    assert tl.status_code == 200, tl.text
    assert client.get(f"/api/reports/events/{event_id}/movements").status_code == 401
