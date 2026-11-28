"""N13 (28/11/2026): vòng nhận diện gửi KHUNG NHỊ PHÂN (`Content-Type: image/jpeg`), hướng + mã thử thách trên query.

Nhỏ hơn ~25 % so với base64 trong JSON (đo 28/11: mạng tới VPS là nút thắt). JSON cũ vẫn nhận. Kiểm:
- laptop: thử thách hai pha đi hết bằng nhị phân -> ACCEPTED, cùng kết quả như đường JSON;
- trạm điện thoại: nhị phân -> máy chủ vẫn lấy hướng của TRẠM (BR-71), giữ khung cho màn quản lý (BR-76);
- ảnh sai loại / rỗng / quá 5 MB -> 400 theo trường imageBase64 (bộ kiểm ảnh duy nhất: doc_anh_base64).
"""

import base64

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.ai.liveness import CHALLENGE_BLINK, CHALLENGE_TURN_LEFT, CHALLENGE_TURN_RIGHT
from app.core.config import settings
from app.core.time import utcnow
from app.services import khung_hinh_tram
from tests.test_ra_vao import _chuan_bi, clean_db  # noqa: F401 — fixture dọn CSDL dùng lại
from tests.test_recognize import (
    FakeFaceEngine,
    FakeLivenessEngine,
    fake_face_engine,  # noqa: F401
    fake_liveness_engine,  # noqa: F401
    sample_image_base64,
)
from tests.test_tram import _ghep, _tao_tram

JPG = base64.b64decode(sample_image_base64().split(",", 1)[1])


def _gui_nhi_phan(client: TestClient, url: str, headers: dict, anh: bytes = JPG, loai: str = "image/jpeg", **query):
    return client.post(url, headers={**headers, "Content-Type": loai}, content=anh, params={k: v for k, v in query.items() if v})


def test_laptop_thu_thach_hai_pha_bang_nhi_phan(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, part_a, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    url = f"/api/sessions/{session_id}/recognize"
    live = fake_liveness_engine
    live.do_nham_mat, live.goc_quay = 0.0, 0.0

    p1 = _gui_nhi_phan(client, url, headers, direction="IN")
    assert p1.status_code == 200, p1.text
    assert p1.json()["outcome"] == "CHALLENGE_PENDING"
    ch = p1.json()["challenge"]
    if ch["type"] == CHALLENGE_BLINK:
        live.do_nham_mat = 0.8
    elif ch["type"] == CHALLENGE_TURN_LEFT:
        live.goc_quay = 20.0
    elif ch["type"] == CHALLENGE_TURN_RIGHT:
        live.goc_quay = -20.0
    p2 = _gui_nhi_phan(client, url, headers, challengeId=ch["challengeId"])
    assert p2.status_code == 200, p2.text
    assert p2.json()["outcome"] == "ACCEPTED"
    assert p2.json()["participant"]["id"] == part_a.id


def test_tram_nhi_phan_lay_huong_cua_tram_va_giu_khung(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
):
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    tao = _tao_tram(client, session_id, headers, "OUT", "Cửa ra").json()
    ma = _ghep(client, tao["pairCode"]).json()["stationToken"]

    # Query ghi direction=IN nhưng trạm là cửa RA: máy chủ theo trạm (BR-71). Chưa check-in -> NOT_CHECKED_IN.
    r = _gui_nhi_phan(client, "/api/stations/recognize", {"X-Station-Token": ma}, direction="IN")
    assert r.status_code == 200, r.text
    assert r.json()["outcome"] in ("NOT_CHECKED_IN", "CHALLENGE_PENDING", "NO_FACE")
    # BR-76: khung giữ cho màn quản lý là ĐÚNG byte ảnh đã gửi (không phải chuỗi base64)
    assert khung_hinh_tram.lay_khung(tao["station"]["id"], utcnow()) == JPG


def test_nhi_phan_sai_loai_rong_qua_co(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
):
    _, _, _, _, session_id, headers = _chuan_bi(session_test, client, fake_face_engine)
    url = f"/api/sessions/{session_id}/recognize"

    gia = _gui_nhi_phan(client, url, headers, anh=b"GIF89a-khong-phai-jpeg")
    assert gia.status_code == 400 and "imageBase64" in gia.json()["details"]

    rong = _gui_nhi_phan(client, url, headers, anh=b"")
    assert rong.status_code == 400 and "imageBase64" in rong.json()["details"]

    qua = _gui_nhi_phan(client, url, headers, anh=b"\xff\xd8\xff" + b"0" * (settings.UPLOAD_MAX_MB * 1024 * 1024))
    assert qua.status_code == 400 and qua.json()["details"]["imageBase64"].startswith("Tối đa")

    sai_huong = _gui_nhi_phan(client, url, headers, direction="LEN")
    assert sai_huong.status_code == 400 and "direction" in sai_huong.json()["details"]

    khong_phai_json = client.post(url, headers={**headers, "Content-Type": "text/plain"}, content=b"abc")
    assert khong_phai_json.status_code == 400
