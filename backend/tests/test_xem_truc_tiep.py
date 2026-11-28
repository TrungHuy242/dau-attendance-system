"""N11 — luồng hình xem trực tiếp từ trạm điện thoại tới màn quản lý qua WebSocket (docs/09 mục 3.6, BR-78).

- Điện thoại gửi byte JPEG -> màn quản lý của ĐÚNG phiên nhận (36 byte mã trạm + ảnh). Không phải ảnh thì bỏ.
- Mã trạm sai -> đóng 4403; token quản lý sai -> 4401; Nhóm Mời khách -> 4403 (quyền như BR-76).
- N12: xác nhận từng khung — điện thoại nhận "k" sau mỗi khung; màn quản lý chỉ nhận khung tiếp của một trạm sau khi
  gửi "k:<mã trạm>", và nhận khung MỚI NHẤT (khung đến trong lúc chờ bị ghi đè, không dồn).
"""

import asyncio
import base64
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker
from starlette.websockets import WebSocketDisconnect

from app.api.v1.xem_truc_tiep import lay_nha_may_phien
from app.main import app as ung_dung
from app.models.event_member import EVENT_TEAM_GUESTS, EventMember
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT
from app.services.luong_xem_truc_tiep import HET_HAN_XAC_NHAN_GIAY, TramChuyenHinh
from tests.test_ra_vao import _chuan_bi, clean_db  # noqa: F401 — fixture dọn CSDL dùng lại
from tests.test_recognize import (
    FakeFaceEngine,
    dang_nhap_lay_token,
    fake_face_engine,  # noqa: F401
    sample_image_base64,
    tao_user,
)
from tests.test_tram import _ghep, _tao_tram

JPG = base64.b64decode(sample_image_base64().split(",", 1)[1])


@pytest.fixture(autouse=True)
def csdl_test_cho_ws(session_test: sessionmaker[Session]):
    ung_dung.dependency_overrides[lay_nha_may_phien] = lambda: session_test
    yield
    ung_dung.dependency_overrides.pop(lay_nha_may_phien, None)


def _token(headers: dict) -> str:
    return headers["Authorization"].split(" ", 1)[1]


def test_dien_thoai_gui_man_quan_ly_nhan(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
):
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    tao = _tao_tram(client, session_id, headers, "OUT", "Cửa ra").json()
    ma_tram = _ghep(client, tao["pairCode"]).json()["stationToken"]

    with client.websocket_connect(f"/api/ws/sessions/{session_id}/preview") as quan_ly:
        quan_ly.send_json({"accessToken": _token(headers)})
        assert quan_ly.receive_json() == {"ok": True}
        with client.websocket_connect("/api/ws/stations/preview") as dien_thoai:
            dien_thoai.send_json({"stationToken": ma_tram})
            assert dien_thoai.receive_json() == {"ok": True}
            dien_thoai.send_bytes(b"khong-phai-anh")  # bị bỏ nhưng vẫn được xác nhận
            assert dien_thoai.receive_text() == "k"
            dien_thoai.send_bytes(JPG)
            assert dien_thoai.receive_text() == "k"
            goi = quan_ly.receive_bytes()
    assert goi[:36].decode("ascii") == tao["station"]["id"]
    assert goi[36:] == JPG


def test_tu_choi_ma_tram_sai_token_sai_va_nhom_moi_khach(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
):
    organizer, _, _, event_id, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)

    with client.websocket_connect("/api/ws/stations/preview") as ws:
        ws.send_json({"stationToken": "ma-tram-sai"})
        with pytest.raises(WebSocketDisconnect) as e:
            ws.receive_json()
        assert e.value.code == 4403

    with client.websocket_connect(f"/api/ws/sessions/{session_id}/preview") as ws:
        ws.send_json({"accessToken": "token-sai"})
        with pytest.raises(WebSocketDisconnect) as e:
            ws.receive_json()
        assert e.value.code == 4401

    gst = tao_user(session_test, email="gst.ws@dau.edu.vn", full_name="Mời Khách", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    with session_test() as s:
        s.add(EventMember(event_id=event_id, user_id=gst.id, team=EVENT_TEAM_GUESTS, added_by_id=organizer.id))
        s.commit()
    with client.websocket_connect(f"/api/ws/sessions/{session_id}/preview") as ws:
        ws.send_json({"accessToken": dang_nhap_lay_token(client, email=gst.email)})
        with pytest.raises(WebSocketDisconnect) as e:
            ws.receive_json()
        assert e.value.code == 4403


def test_mot_khung_tren_duong_moi_tram_gui_khung_moi_nhat() -> None:
    async def chay() -> None:
        hub = TramChuyenHinh()
        kn = hub.dang_ky("phien-1")
        a, b = "a" * 36, "b" * 36
        hub.phat("phien-1", a, b"1")
        dot1 = kn.lay_de_gui(bay_gio=0.0)
        assert [g[36:] for g in dot1] == [b"1"]

        # Chưa xác nhận: trạm A có 3 khung mới (ghi đè nhau), trạm B gửi được ngay
        for i in (b"2", b"3", b"4"):
            hub.phat("phien-1", a, i)
        hub.phat("phien-1", b, b"B1")
        dot2 = kn.lay_de_gui(bay_gio=0.1)
        assert [g[36:] for g in dot2] == [b"B1"]
        assert kn.lay_de_gui(bay_gio=0.2) == []

        # Màn xác nhận trạm A -> chỉ nhận khung MỚI NHẤT (4), không phải 2, 3
        kn.xac_nhan(a)
        assert [g[36:] for g in kn.lay_de_gui(bay_gio=0.3)] == [b"4"]

        # Màn không trả lời quá hạn -> không kẹt: khung sau vẫn đi
        hub.phat("phien-1", b, b"B2")
        assert kn.lay_de_gui(bay_gio=0.1 + HET_HAN_XAC_NHAN_GIAY / 2) == []
        assert [g[36:] for g in kn.lay_de_gui(bay_gio=0.2 + HET_HAN_XAC_NHAN_GIAY)] == [b"B2"]

        hub.huy("phien-1", kn)
        assert hub.so_man("phien-1") == 0
        assert hub.phat("phien-khac", a, b"x") == 0

    asyncio.run(chay())


def test_man_quan_ly_chua_xac_nhan_thi_khong_nhan_them(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
):
    """Qua WebSocket thật: màn nhận khung 1; điện thoại gửi tiếp 2 khung khi màn chưa xác nhận; xác nhận xong màn
    nhận đúng MỘT khung — khung mới nhất."""
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    tao = _tao_tram(client, session_id, headers, "OUT", "Cửa ra").json()
    ma_tram = _ghep(client, tao["pairCode"]).json()["stationToken"]
    id_tram = tao["station"]["id"]
    anh = [JPG + bytes([i]) for i in range(3)]  # JPEG thêm 1 byte cuối vẫn là ảnh hợp lệ, phân biệt được khung

    with client.websocket_connect(f"/api/ws/sessions/{session_id}/preview") as quan_ly:
        quan_ly.send_json({"accessToken": _token(headers)})
        assert quan_ly.receive_json() == {"ok": True}
        with client.websocket_connect("/api/ws/stations/preview") as dien_thoai:
            dien_thoai.send_json({"stationToken": ma_tram})
            assert dien_thoai.receive_json() == {"ok": True}
            dien_thoai.send_bytes(anh[0])
            assert dien_thoai.receive_text() == "k"
            assert quan_ly.receive_bytes()[36:] == anh[0]
            for x in anh[1:]:
                time.sleep(0.08)  # qua trần 15 hình / giây
                dien_thoai.send_bytes(x)
                assert dien_thoai.receive_text() == "k"
            quan_ly.send_text(f"k:{id_tram}")
            assert quan_ly.receive_bytes()[36:] == anh[2]
