"""Số người tối đa của sự kiện (MH-21) — nguyên dương, hoặc null = không giới hạn; có trần trên.

Không có trần thì số rất lớn vượt kiểu INTEGER của PostgreSQL -> lỗi 500 thay vì báo lỗi dưới ô.
Đi đúng đường màn hình: tạo -> GET /organizer/events lấy id TỪ PHẢN HỒI -> GET chi tiết -> sửa.
"""

from datetime import timedelta
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.constants import EVENT_CAPACITY_MAX
from app.core.security import hash_password
from app.core.time import utcnow
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT, User


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(
                text(
                    "TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, face_verifications, "
                    "face_consents, face_profiles, attendance_records, checkin_sessions, registrations, events CASCADE"
                )
            )
            s.execute(text("DELETE FROM users"))
            s.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


@pytest.fixture
def h_ql(client, session_test) -> dict:
    with session_test() as s:
        s.add(
            User(
                full_name="Người Quản Lý",
                email="ql.cho@dau.edu.vn",
                hashed_password=hash_password("password123"),
                roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER],
                organization="Khoa Kiến trúc",
                email_verified=True,
                is_active=True,
                must_change_password=False,
                token_version=1,
            )
        )
        s.commit()
    tok = client.post("/api/auth/login", json={"identifier": "ql.cho@dau.edu.vn", "password": "password123"}).json()
    client.cookies.clear()
    return {"Authorization": f"Bearer {tok['accessToken']}"}


def mau(capacity) -> dict:
    bd = utcnow() + timedelta(days=2)
    return {
        "name": "Sự kiện thử số người",
        "description": "",
        "startsAt": bd.isoformat(),
        "endsAt": (bd + timedelta(hours=2)).isoformat(),
        "venueName": "Hội trường A",
        "venueType": "INDOOR",
        "capacity": capacity,
        "registrationDeadline": (bd - timedelta(hours=1)).isoformat(),
        "audience": "PUBLIC",
    }


def test_tao_co_so_nguoi_va_khong_gioi_han_di_dung_duong_man_hinh(client, h_ql):
    assert client.post("/api/events", headers=h_ql, json=mau(120)).status_code == 201
    assert client.post("/api/events", headers=h_ql, json={**mau(None), "name": "Không giới hạn"}).status_code == 201
    ds = client.get("/api/organizer/events", headers=h_ql).json()
    theo_ten = {e["name"]: e["id"] for e in ds}
    co = client.get(f"/api/events/{theo_ten['Sự kiện thử số người']}", headers=h_ql).json()
    khong = client.get(f"/api/events/{theo_ten['Không giới hạn']}", headers=h_ql).json()
    assert co["capacity"] == 120 and khong["capacity"] is None


@pytest.mark.parametrize("sai", [0, -5, EVENT_CAPACITY_MAX + 1, 99_999_999_999])
def test_so_nguoi_sai_bao_loi_duoi_o_khong_500(client, h_ql, sai):
    res = client.post("/api/events", headers=h_ql, json=mau(sai))
    assert res.status_code == 400, res.text
    assert "capacity" in res.json()["details"]


def test_so_nguoi_khong_phai_so_nguyen(client, h_ql):
    assert client.post("/api/events", headers=h_ql, json=mau(2.5)).status_code == 400
    assert client.post("/api/events", headers=h_ql, json=mau("100")).status_code == 400


def test_sua_so_nguoi_len_tran_va_qua_tran(client, h_ql):
    ev = client.post("/api/events", headers=h_ql, json=mau(10)).json()
    assert client.patch(f"/api/events/{ev['id']}", headers=h_ql, json={"values": mau(EVENT_CAPACITY_MAX)}).status_code == 200
    qua = client.patch(f"/api/events/{ev['id']}", headers=h_ql, json={"values": mau(EVENT_CAPACITY_MAX + 1)})
    # PATCH bọc trong `values` -> khóa lỗi là "values.capacity"; frontend bỏ tiền tố để gắn đúng ô.
    assert qua.status_code == 400 and "values.capacity" in qua.json()["details"]
