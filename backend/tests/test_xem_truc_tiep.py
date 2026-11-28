"""N11 — luồng hình xem trực tiếp từ trạm điện thoại tới màn quản lý qua WebSocket (docs/09 mục 3.6, BR-78).

- Điện thoại gửi byte JPEG -> màn quản lý của ĐÚNG phiên nhận (36 byte mã trạm + ảnh). Không phải ảnh thì bỏ.
- Mã trạm sai -> đóng 4403; token quản lý sai -> 4401; Nhóm Mời khách -> 4403 (quyền như BR-76).
- Hàng đợi mỗi màn tối đa 2 khung, màn chậm thì bỏ khung cũ (không dồn).
"""

import asyncio
import base64

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker
from starlette.websockets import WebSocketDisconnect

from app.api.v1.xem_truc_tiep import lay_nha_may_phien
from app.main import app as ung_dung
from app.models.event_member import EVENT_TEAM_GUESTS, EventMember
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT
from app.services.luong_xem_truc_tiep import HANG_DOI, TramChuyenHinh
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
            dien_thoai.send_bytes(b"khong-phai-anh")  # bị bỏ
            dien_thoai.send_bytes(JPG)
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


def test_hang_doi_bo_khung_cu_khi_man_cham() -> None:
    async def chay() -> list:
        hub = TramChuyenHinh()
        kn = hub.dang_ky("phien-1")
        ma = "a" * 36
        for i in range(5):
            hub.phat("phien-1", ma, bytes([i]))
        ra = [kn.hang_doi.get_nowait() for _ in range(kn.hang_doi.qsize())]
        hub.huy("phien-1", kn)
        assert hub.so_man("phien-1") == 0
        assert hub.phat("phien-khac", ma, b"x") == 0
        return ra

    ra = asyncio.run(chay())
    assert len(ra) == HANG_DOI and [g[36:] for g in ra] == [bytes([3]), bytes([4])]  # chỉ giữ khung MỚI NHẤT
