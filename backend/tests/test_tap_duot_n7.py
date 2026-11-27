"""N7 — chạy thử kịch bản tập dượt (docs/do-so-lieu/HUONG_DAN_TAP_DUOT_N7.md) ở mức API, TRƯỚC khi có người thật.

Mô hình giả (không cần khuôn mặt thật). Mục đích: hôm tập dượt, ca nào sai thì là do camera / mạng / ánh sáng, không phải
do logic đã sai từ trước.

1. `test_kich_ban_12_ca`: đúng thứ tự mục 3.2 của hướng dẫn — laptop VÀO, trạm điện thoại RA, sinh viên Nhóm Check-in,
   khách chờ xác minh, về sớm, không check-out.
2. `test_mo_phong_3_nguon_cung_luc`: laptop + 2 trạm gửi đồng thời qua mô hình có khóa tuần tự (như mô hình thật) ->
   file đo + `tong_hop_do_tre` ra đúng bảng theo nguồn và theo số nguồn gửi cùng lúc (mục 3.3 và 5).
"""

import csv
import glob
import threading
import time
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.commands.tong_hop_do_tre import tinh_tong_hop_do_tre
from app.core.config import settings
from app.core.time import utcnow
from app.models.event import Event
from app.models.event_member import EVENT_TEAM_OPERATIONS
from app.models.face_profile import FACE_PROFILE_PENDING_VERIFICATION
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT
from tests.test_ban_to_chuc import dang_nhap_lay_token, tao_dang_ky, tao_su_kien, tao_thanh_vien, tao_user
from tests.test_ra_vao import _gui, _qua_thu_thach, clean_db  # noqa: F401 — fixture dọn CSDL dùng lại
from tests.test_recognize import (
    FakeFaceEngine,
    FakeLivenessEngine,
    fake_face_engine,  # noqa: F401
    fake_liveness_engine,  # noqa: F401
    gan_ho_so_khuon_mat,
    tao_vector,
)
from tests.test_tram import _ghep, _gui_tram, _qua_thu_thach_tram, _tao_tram


def _dung_su_kien(session_test: sessionmaker[Session], client: TestClient):
    """Mục 2 của hướng dẫn: Trưởng ban, TNV01..04 (sinh viên, MSSV), TNV04 trong Nhóm Check-in, khách chờ xác minh.

    Sự kiện bắt đầu 10 phút trước, kết thúc sau 40 phút: check-out bây giờ là "về sớm" (> 15 phút trước giờ kết thúc).
    """
    lead = tao_user(session_test, "Trưởng Ban Tập Dượt", "lead.td@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    tnv = [
        tao_user(session_test, f"Tình nguyện viên 0{i}", f"tnv_22512298{i:02d}@dau.edu.vn", student_code=f"22512298{i:02d}",
                 organization="Thử nghiệm")
        for i in range(1, 5)
    ]
    khach = tao_user(session_test, "Khách Tập Dượt", "khach.tapduot@truong-ngoai.test", organization="Đại học Mẫu")
    ev = tao_su_kien(session_test, lead.id, name="Tập dượt N7", starts_in_hours=0, duration_hours=1)
    with session_test() as s:
        e = s.get(Event, ev.id)
        assert e is not None
        e.starts_at = utcnow() - timedelta(minutes=10)
        e.ends_at = utcnow() + timedelta(minutes=40)
        e.registration_deadline = utcnow() - timedelta(minutes=20)
        s.commit()
    tao_thanh_vien(session_test, ev.id, tnv[3].id, EVENT_TEAM_OPERATIONS, lead.id)
    for i, u in enumerate(tnv, start=1):
        tao_dang_ky(session_test, ev.id, u.id)
        gan_ho_so_khuon_mat(session_test, u.id, tao_vector(i))
    tao_dang_ky(session_test, ev.id, khach.id)
    gan_ho_so_khuon_mat(session_test, khach.id, tao_vector(9), status=FACE_PROFILE_PENDING_VERIFICATION)

    h_lead = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=lead.email)}"}
    phien = client.post(f"/api/events/{ev.id}/session", headers=h_lead)
    assert phien.status_code in (200, 201), phien.text
    return lead, tnv, khach, ev, phien.json()["id"], h_lead


def test_kich_ban_12_ca(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
):
    _, tnv, khach, ev, sid, h_lead = _dung_su_kien(session_test, client)
    mat = fake_face_engine
    live = fake_liveness_engine

    def la(i: int) -> None:  # người đứng trước camera là TNV0i (9 = khách)
        mat.custom_embedding = tao_vector(i)

    # 3.1 — trạm RA trên điện thoại, ghép bằng mã một lần
    tao = _tao_tram(client, sid, h_lead, "OUT", "Cửa ra")
    assert tao.status_code == 201, tao.text
    ma_ra = _ghep(client, tao.json()["pairCode"]).json()["stationToken"]

    # Ca 1 — laptop VÀO, TNV01 làm thử thách
    la(1)
    assert _qua_thu_thach(client, sid, h_lead, live, huong="IN")["outcome"] == "ACCEPTED"
    # Ca 2 — đứng lại: tông trung tính, không thử thách
    lai = _gui(client, sid, h_lead, "IN").json()
    assert lai["outcome"] == "ALREADY_RECORDED" and lai["challenge"] is None
    # Ca 3 — TNV03 chưa check-in tới trạm RA: không danh tính, không ghi gì
    la(3)
    c3 = _gui_tram(client, ma_ra).json()
    assert c3["outcome"] == "NOT_CHECKED_IN" and c3.get("participant") is None
    # Ca 4, 5 — TNV01 ra, rồi đứng lại
    la(1)
    assert _qua_thu_thach_tram(client, ma_ra, live)["outcome"] == "CHECKED_OUT"
    c5 = _gui_tram(client, ma_ra).json()
    assert c5["outcome"] == "ALREADY_CHECKED_OUT" and c5["challenge"] is None
    # Ca 6 — quay lại laptop
    assert _qua_thu_thach(client, sid, h_lead, live, huong="IN")["outcome"] == "REENTERED"
    # Ca 7 — TNV02, 03, 04 vào
    for i in (2, 3, 4):
        la(i)
        assert _qua_thu_thach(client, sid, h_lead, live, huong="IN")["outcome"] == "ACCEPTED", i

    # Ca 8, 9, 10 — TNV04 (sinh viên, Nhóm Check-in) đăng nhập bằng MSSV
    h4 = {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=tnv[3].student_code)}"}
    ra_tay = {"direction": "OUT", "manualReason": "MANUAL_CHOICE", "reasonNote": "Ra ngoài nghe điện thoại"}
    r8 = client.post(f"/api/sessions/{sid}/attendance/manual-movement", headers=h4, json={**ra_tay, "participantId": tnv[1].id})
    assert r8.status_code == 200, r8.text
    r9 = client.post(f"/api/sessions/{sid}/attendance/manual-movement", headers=h4, json={**ra_tay, "participantId": tnv[3].id})
    assert r9.status_code == 403, r9.text  # BR-53
    assert client.post("/api/events", headers=h4, json={}).status_code == 403

    # Ca 11 — khách có ảnh "Chờ xác minh": qua thử thách -> NEEDS_VERIFICATION -> Trưởng ban xác nhận từ danh sách
    la(9)
    assert _qua_thu_thach(client, sid, h_lead, live, huong="IN")["outcome"] == "NEEDS_VERIFICATION"
    ds_xm = client.get(f"/api/sessions/{sid}/verifications", headers=h_lead).json()
    assert [v["fullName"] for v in ds_xm] == [khach.full_name]
    xn = client.post(f"/api/sessions/{sid}/verifications/{ds_xm[0]['id']}/match", headers=h_lead)
    assert xn.status_code == 200, xn.text

    # Ca 12 — TNV03 ra sớm qua trạm
    la(3)
    assert _qua_thu_thach_tram(client, ma_ra, live)["outcome"] == "CHECKED_OUT"

    # Mục 4 — kết thúc phiên, xem kết quả
    assert client.post(f"/api/sessions/{sid}/close", headers=h_lead).status_code == 200
    rows = {r["participantId"]: r for r in client.get(f"/api/sessions/{sid}/attendance", headers=h_lead).json()}
    assert rows[tnv[0].id]["inside"] is True and rows[tnv[0].id]["movementCount"] == 2
    assert rows[tnv[1].id]["earlyLeave"] is True  # ra thủ công (ca 8)
    assert rows[tnv[2].id]["earlyLeave"] is True  # ra qua trạm (ca 12)
    assert rows[tnv[3].id]["noCheckout"] is True  # vẫn ở trong khi phiên đóng
    assert rows[khach.id]["status"] == "PRESENT"
    # Báo cáo ra / vào + file lượt mở được
    assert client.get(f"/api/reports/events/{ev.id}/flow", headers=h_lead).status_code == 200
    assert client.get(f"/api/reports/events/{ev.id}/movements/export", headers=h_lead).status_code == 200


def test_mo_phong_3_nguon_cung_luc(
    client: TestClient,
    session_test: sessionmaker[Session],
    fake_face_engine: FakeFaceEngine,  # noqa: F811
    fake_liveness_engine: FakeLivenessEngine,  # noqa: F811
    monkeypatch,
    tmp_path,
):
    """Mục 3.3: laptop + 2 trạm gửi cùng lúc. Mô hình giả có KHÓA + 80 ms mỗi khung như mô hình thật chạy tuần tự."""
    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(tmp_path))
    _, _, _, _, sid, h_lead = _dung_su_kien(session_test, client)
    ma_ra = _ghep(client, _tao_tram(client, sid, h_lead, "OUT", "Cửa ra").json()["pairCode"]).json()["stationToken"]
    ma_vao = _ghep(client, _tao_tram(client, sid, h_lead, "IN", "Cửa phụ").json()["pairCode"]).json()["stationToken"]

    khoa = threading.Lock()
    goc = fake_face_engine.phan_tich

    def phan_tich_tuan_tu(anh):
        with khoa:
            time.sleep(0.08)
            return goc(anh)

    monkeypatch.setattr(fake_face_engine, "phan_tich", phan_tich_tuan_tu)
    fake_face_engine.custom_embedding = tao_vector(50)  # người lạ: LOW_CONFIDENCE, không ghi gì vào phiên

    def gui_lien(ham, so_lan: int) -> None:
        for _ in range(so_lan):
            assert ham().status_code == 200

    luong = [
        threading.Thread(target=gui_lien, args=(lambda: _gui(client, sid, h_lead, "IN"), 6)),
        threading.Thread(target=gui_lien, args=(lambda: _gui_tram(client, ma_ra), 6)),
        threading.Thread(target=gui_lien, args=(lambda: _gui_tram(client, ma_vao), 6)),
    ]
    for t in luong:
        t.start()
    for t in luong:
        t.join(timeout=60)

    [duong] = glob.glob(str(tmp_path / "do_*.csv"))
    with open(duong, encoding="utf-8") as f:
        assert len(list(csv.reader(f))) == 1 + 18
    kq = tinh_tong_hop_do_tre(duong, loai="RECOGNIZE")
    assert kq["tong_so_luot"] == 18
    assert len(kq["theo_nguon"]) == 3 and "LAPTOP" in kq["theo_nguon"]
    assert all(cs["so_mau"] == 6 for cs in kq["theo_nguon"].values())
    # Có lượt chồng thời gian với nguồn khác, và lượt đó phải chờ khóa mô hình -> chậm hơn 80 ms của riêng nó
    dong_thoi = kq["theo_dong_thoi"]
    assert max(dong_thoi) >= 2, dong_thoi
    assert dong_thoi[max(dong_thoi)]["max"] > 80
