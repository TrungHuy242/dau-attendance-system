"""Kiểm thử biểu mẫu đăng ký theo mẫu trường (docs/09 mục 4, BR-80..BR-86).

Đường màn hình (CLAUDE.md mục 12): người quản lý tạo sự kiện có biểu mẫu -> GET /public/events/{id} (MH-08 đọc
cấu hình) -> khách gửi câu trả lời -> GET /events/{id}/registrations, lấy dòng TỪ PHẢN HỒI thấy câu trả lời ->
xuất CSV có mỗi câu một cột.
"""

import csv
import io
from datetime import timedelta
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.errors import BusinessRuleException, ValidationException
from app.core.time import utcnow
from app.models.audit_log import ACTION_CONTACT_EXPORT, AuditLog
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT
from app.schemas.registration_form import FormAnswers, RegistrationFormConfig
from app.services.bieu_mau_dang_ky import chuan_bi_cau_hinh_moi, kiem_cau_tra_loi
from app.services.guest_registration_service import xoa_gioi_han_ip
from tests.test_recognize import dang_nhap_lay_token, tao_user

# Biểu mẫu "Giao lưu KoreaTech" rút gọn (26/11)
CAU_HINH = {
    "fields": {"studentCode": "REQUIRED", "className": "REQUIRED", "faculty": "OPTIONAL", "major": "OFF"},
    "questions": [
        {"id": "q_giao_luu", "type": "SINGLE", "label": "Bạn đã từng giao lưu quốc tế chưa?", "required": True, "options": ["Rồi", "Chưa"]},
        {"id": "q_ngon_ngu", "type": "MULTI", "label": "Ngôn ngữ giao tiếp", "required": True, "options": ["Tiếng Anh", "Tiếng Hàn"], "allowOther": True},
        {"id": "q_hoi", "type": "PARAGRAPH", "label": "Câu hỏi dành cho chương trình (nếu có)"},
    ],
    "thankYou": "Kết quả tuyển chọn sẽ được thông báo qua email nhé!",
}
TRA_LOI_DUNG = {
    "fields": {"studentCode": "2100000777", "className": "22CT4", "faculty": "Công nghệ thông tin", "major": "bị bỏ qua"},
    "answers": {"q_giao_luu": "Chưa", "q_ngon_ngu": ["Tiếng Anh", "Tiếng Nhật"], "q_hoi": "Có cần mang laptop không?"},
}


def _cfg(**them) -> dict:
    return chuan_bi_cau_hinh_moi(None, RegistrationFormConfig.model_validate({**CAU_HINH, **them}), co_dang_ky=False)


# =============================================================================
# 1. Hàm kiểm thuần
# =============================================================================


def test_khong_co_bieu_mau_thi_khong_luu_gi():
    assert kiem_cau_tra_loi(None, None) is None
    assert kiem_cau_tra_loi(None, FormAnswers.model_validate(TRA_LOI_DUNG)) is None


def test_tra_loi_dung_luu_dung_va_bo_o_dang_tat():
    luu = kiem_cau_tra_loi(_cfg(), FormAnswers.model_validate(TRA_LOI_DUNG))
    assert luu["version"] == 1
    assert luu["fields"] == {"studentCode": "2100000777", "className": "22CT4", "faculty": "Công nghệ thông tin"}
    assert "major" not in luu["fields"]  # ô đang TẮT không được nhét dữ liệu vào
    assert luu["answers"]["q_ngon_ngu"] == ["Tiếng Anh", "Tiếng Nhật"]  # một "Mục khác" được phép


def test_thieu_o_bat_buoc_bao_dung_tung_o():
    with pytest.raises(ValidationException) as e:
        kiem_cau_tra_loi(_cfg(), FormAnswers.model_validate({"fields": {}, "answers": {}}))
    assert set(e.value.details.keys()) == {"field.studentCode", "field.className", "question.q_giao_luu", "question.q_ngon_ngu"}


def test_lua_chon_ngoai_danh_sach_bi_chan():
    sai = {**TRA_LOI_DUNG, "answers": {**TRA_LOI_DUNG["answers"], "q_giao_luu": "Có lẽ", "q_ngon_ngu": ["Tiếng Nhật", "Tiếng Pháp"]}}
    sai["fields"] = {**TRA_LOI_DUNG["fields"], "faculty": "Khoa Bịa"}
    with pytest.raises(ValidationException) as e:
        kiem_cau_tra_loi(_cfg(), FormAnswers.model_validate(sai))
    # chọn một không có Mục khác; chọn nhiều quá một Mục khác; khoa ngoài danh sách
    assert set(e.value.details.keys()) == {"question.q_giao_luu", "question.q_ngon_ngu", "field.faculty"}


def test_cau_an_bi_bo_qua_va_khong_bat_buoc():
    cfg = _cfg(questions=[{**CAU_HINH["questions"][0], "hidden": True}])
    luu = kiem_cau_tra_loi(cfg, FormAnswers.model_validate({"fields": TRA_LOI_DUNG["fields"], "answers": {"q_giao_luu": "Rồi"}}))
    assert luu["answers"] == {}


def test_phien_ban_tang_khi_doi_va_br81():
    cu = _cfg()
    giong = chuan_bi_cau_hinh_moi(cu, RegistrationFormConfig.model_validate(CAU_HINH), co_dang_ky=True)
    assert giong["version"] == 1  # không đổi gì -> giữ phiên bản

    an = {**CAU_HINH, "questions": [{**q, "hidden": q["id"] == "q_hoi"} for q in CAU_HINH["questions"]]}
    assert chuan_bi_cau_hinh_moi(cu, RegistrationFormConfig.model_validate(an), co_dang_ky=True)["version"] == 2

    xoa = {**CAU_HINH, "questions": CAU_HINH["questions"][:2]}
    with pytest.raises(BusinessRuleException):
        chuan_bi_cau_hinh_moi(cu, RegistrationFormConfig.model_validate(xoa), co_dang_ky=True)
    assert chuan_bi_cau_hinh_moi(cu, RegistrationFormConfig.model_validate(xoa), co_dang_ky=False)["version"] == 2

    doi_kieu = {**CAU_HINH, "questions": [{**CAU_HINH["questions"][2], "type": "SHORT"}, *CAU_HINH["questions"][:2]]}
    with pytest.raises(BusinessRuleException):
        chuan_bi_cau_hinh_moi(cu, RegistrationFormConfig.model_validate(doi_kieu), co_dang_ky=True)


def test_cau_hinh_sai_bi_tu_choi():
    for sai in (
        {"questions": [{"id": "a", "type": "SINGLE", "label": "Chọn", "options": ["Một"]}]},  # < 2 lựa chọn
        {"questions": [{"id": "a", "type": "SHORT", "label": "Hỏi", "options": ["x"]}]},  # trả lời ngắn có lựa chọn
        {"questions": [{"id": "a", "type": "SHORT", "label": "A"}, {"id": "a", "type": "SHORT", "label": "B"}]},  # trùng id
        {"questions": [{"id": "a b", "type": "SHORT", "label": "A"}]},  # id có khoảng trắng
        {"questions": [{"id": f"q{i}", "type": "SHORT", "label": "A"} for i in range(11)]},  # quá 10 câu
        {"fields": {"cccd": "REQUIRED"}},  # ô ngoài danh sách
    ):
        with pytest.raises(Exception):
            RegistrationFormConfig.model_validate(sai)


# =============================================================================
# 2. Qua API
# =============================================================================


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(text("TRUNCATE TABLE event_members, attendance_records, checkin_sessions, registrations, events, users CASCADE"))
            s.commit()
        client.cookies.clear()
        xoa_gioi_han_ip()

    _don()
    yield
    _don()


def _h(client, email):
    return {"Authorization": f"Bearer {dang_nhap_lay_token(client, email=email)}"}


def _tao_su_kien(client, h, bieu_mau=CAU_HINH):
    now = utcnow()
    body = {
        "name": "Giao lưu KoreaTech - Lớp Robotics",
        "description": "Thời gian: 07/7\n- Quyền lợi: **giấy chứng nhận**\n- Nghĩa vụ: tham gia đủ",
        "startsAt": (now + timedelta(days=3)).isoformat(),
        "endsAt": (now + timedelta(days=3, hours=3)).isoformat(),
        "registrationDeadline": (now + timedelta(days=2)).isoformat(),
        "venueName": "HT 101",
        "venueType": "INDOOR",
        "capacity": 50,
        "audience": "PUBLIC",
        "registrationForm": bieu_mau,
    }
    res = client.post("/api/events", json=body, headers=h)
    assert res.status_code == 201, res.text
    eid = res.json()["id"]
    assert client.post(f"/api/events/{eid}/publish", headers=h).status_code == 200
    return eid, body


def test_duong_man_hinh_khach_gui_bieu_mau_den_danh_sach_va_csv(client: TestClient, session_test: sessionmaker[Session]):
    ql = tao_user(session_test, email="ql.bm@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    h = _h(client, ql.email)
    eid, _ = _tao_su_kien(client, h)

    # MH-08 đọc cấu hình từ trang công khai (camelCase, có phiên bản)
    cong_khai = client.get(f"/api/public/events/{eid}").json()
    bm = cong_khai["registrationForm"]
    assert bm["version"] == 1 and bm["thankYou"].startswith("Kết quả tuyển chọn")
    assert bm["questions"][1]["allowOther"] is True

    # Khách gửi thiếu câu bắt buộc -> 400 theo từng ô
    client.cookies.clear()
    goc = {"fullName": "Lê Khách Mẫu", "email": "khach.bm@truong-ngoai.test", "organization": "Trường Mẫu", "phone": None}
    thieu = client.post(f"/api/public/events/{eid}/guest-registrations", json={**goc, "formAnswers": {"fields": {}, "answers": {}}})
    assert thieu.status_code == 400
    assert "question.q_giao_luu" in thieu.json()["details"]
    # Gửi đúng
    ok = client.post(f"/api/public/events/{eid}/guest-registrations", json={**goc, "formAnswers": TRA_LOI_DUNG})
    assert ok.status_code == 201, ok.text

    # Danh sách đăng ký (Trưởng ban) -> dòng từ phản hồi có câu trả lời
    client.cookies.clear()
    ds = client.get(f"/api/events/{eid}/registrations", headers=h)
    assert ds.status_code == 200
    dong = ds.json()[0]
    assert dong["formAnswers"]["answers"]["q_giao_luu"] == "Chưa"
    assert dong["formAnswers"]["fields"]["className"] == "22CT4"

    # CSV: mỗi ô / câu một cột, chọn nhiều nối "; "
    res = client.get(f"/api/events/{eid}/registrations/export", headers=h)
    assert res.status_code == 200 and "dang-ky-" in res.headers["content-disposition"]
    hang = list(csv.reader(io.StringIO(res.content.decode("utf-8")[1:])))
    assert hang[0][7:] == ["MSSV", "Lớp / Chi đoàn", "Khoa", "Bạn đã từng giao lưu quốc tế chưa?", "Ngôn ngữ giao tiếp", "Câu hỏi dành cho chương trình (nếu có)"]
    assert hang[1][0] == "Lê Khách Mẫu"
    assert hang[1][7:] == ["2100000777", "22CT4", "Công nghệ thông tin", "Chưa", "Tiếng Anh; Tiếng Nhật", "Có cần mang laptop không?"]
    with session_test() as s:
        assert s.query(AuditLog).filter_by(action=ACTION_CONTACT_EXPORT).count() == 1


def test_tai_khoan_dang_nhap_gui_bieu_mau_trong_body(client: TestClient, session_test: sessionmaker[Session]):
    ql = tao_user(session_test, email="ql.bm2@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    eid, _ = _tao_su_kien(client, _h(client, ql.email))
    sv = tao_user(session_test, email="sv.bm@dau.edu.vn")
    hs = _h(client, sv.email)
    thieu = client.post(f"/api/events/{eid}/registrations", headers=hs)  # body rỗng như trước -> biểu mẫu bắt buộc chặn
    assert thieu.status_code == 400 and "field.studentCode" in thieu.json()["details"]
    ok = client.post(f"/api/events/{eid}/registrations", headers=hs, json={"formAnswers": TRA_LOI_DUNG})
    assert ok.status_code == 201, ok.text


def test_su_kien_khong_bieu_mau_dang_ky_mot_cham_nhu_cu(client: TestClient, session_test: sessionmaker[Session]):
    ql = tao_user(session_test, email="ql.bm3@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    eid, _ = _tao_su_kien(client, _h(client, ql.email), bieu_mau=None)
    sv = tao_user(session_test, email="sv.bm3@dau.edu.vn")
    assert client.post(f"/api/events/{eid}/registrations", headers=_h(client, sv.email)).status_code == 201


def test_sua_bieu_mau_khi_da_co_nguoi_dang_ky(client: TestClient, session_test: sessionmaker[Session]):
    ql = tao_user(session_test, email="ql.bm4@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    h = _h(client, ql.email)
    eid, body = _tao_su_kien(client, h)
    sv = tao_user(session_test, email="sv.bm4@dau.edu.vn")
    assert client.post(f"/api/events/{eid}/registrations", headers=_h(client, sv.email), json={"formAnswers": TRA_LOI_DUNG}).status_code == 201

    xoa = {**body, "registrationForm": {**CAU_HINH, "questions": CAU_HINH["questions"][:2]}}
    res = client.patch(f"/api/events/{eid}", headers=h, json={"values": xoa, "reason": None})
    assert res.status_code == 422 and "chỉ ẩn được" in res.json()["message"]

    an = {**body, "registrationForm": {**CAU_HINH, "questions": [{**q, "hidden": q["id"] == "q_hoi"} for q in CAU_HINH["questions"]]}}
    res = client.patch(f"/api/events/{eid}", headers=h, json={"values": an, "reason": None})
    assert res.status_code == 200, res.text
    assert res.json()["registrationForm"]["version"] == 2


def test_quyen_xem_cau_tra_loi_va_xuat(client: TestClient, session_test: sessionmaker[Session]):
    ql = tao_user(session_test, email="ql.bm5@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    h = _h(client, ql.email)
    eid, _ = _tao_su_kien(client, h)
    sv = tao_user(session_test, email="sv.bm5@dau.edu.vn")
    client.post(f"/api/events/{eid}/registrations", headers=_h(client, sv.email), json={"formAnswers": TRA_LOI_DUNG})
    ops = tao_user(session_test, email="ops.bm5@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    guests = tao_user(session_test, email="guests.bm5@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    for u, team in ((ops, "OPERATIONS"), (guests, "GUESTS")):
        assert client.post(f"/api/events/{eid}/members", headers=h, json={"userId": u.id, "team": team}).status_code == 201

    # BR-84: Nhóm Check-in không thấy câu trả lời (như không thấy email), không xuất được
    h_ops = _h(client, ops.email)
    assert client.get(f"/api/events/{eid}/registrations", headers=h_ops).json()[0]["formAnswers"] is None
    assert client.get(f"/api/events/{eid}/registrations/export", headers=h_ops).status_code == 403
    # Nhóm Mời khách thấy và xuất được
    h_g = _h(client, guests.email)
    assert client.get(f"/api/events/{eid}/registrations", headers=h_g).json()[0]["formAnswers"] is not None
    assert client.get(f"/api/events/{eid}/registrations/export", headers=h_g).status_code == 200
    # Admin không xuất danh sách có email
    ad = tao_user(session_test, email="admin.bm5@dau.edu.vn", roles=[ROLE_ADMIN])
    assert client.get(f"/api/events/{eid}/registrations/export", headers=_h(client, ad.email)).status_code == 403


def test_mo_ta_dai_4000_ky_tu(client: TestClient, session_test: sessionmaker[Session]):
    ql = tao_user(session_test, email="ql.bm6@dau.edu.vn", roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER])
    h = _h(client, ql.email)
    eid, body = _tao_su_kien(client, h)
    assert client.patch(f"/api/events/{eid}", headers=h, json={"values": {**body, "description": "a" * 4000}}).status_code == 200
    assert client.patch(f"/api/events/{eid}", headers=h, json={"values": {**body, "description": "a" * 4001}}).status_code == 400
