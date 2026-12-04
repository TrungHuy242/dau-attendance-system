"""Kiểm thử Giai đoạn 2.2 — Công cụ đo số liệu cho chương kiểm thử (D8).

Bao gồm 12 tình huống nghiệm thu:
 1. MEASURE_LOG_DIR rỗng, gọi recognize -> Không có file nào được tạo
 2. Bật, gọi recognize 1 lần -> 1 dòng tiêu đề + 1 dòng dữ liệu, đúng 9 cột, đúng outcome và latency_ms như phản hồi
 3. Nội dung file sau test 2 -> Không chứa chuỗi base64 của ảnh, họ tên, email, id người dùng
 4. Header X-Client-Rtt-Ms: 123 -> Cột ghi 123
 5. Header abc, -5, 999999 -> Cột trống, request vẫn 200
 6. Ghi lỗi (monkeypatch open ném OSError) -> Request vẫn 200, phản hồi đúng như bình thường
 7. Gọi liveness -> Dòng có loai = LIVENESS, session_id trống
 8. Lượt recognize bị 409 (phiên đã đóng) -> Không ghi dòng nào
 9. phan_vi với 1..100 / [7] / [] -> p50 = 50, p95 = 95 / 7 / None
10. tong_hop_do_tre trên CSV mẫu viết trong test -> Đúng tổng, đúng % theo outcome, đúng p50/p95
11. tong_hop_bang_tay chinh-xac trên dữ liệu mẫu có đủ 4 loại lượt + 1 dòng sai -> Đúng 4 con số; dòng sai bị báo kèm số dòng
12. tong_hop_bang_tay gia-mao -> Đúng tỷ lệ chặn theo từng loại tấn công
"""

import base64
import csv
import glob
import os
from datetime import datetime, timedelta, timezone
from typing import Generator, Optional

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.ai.face_engine import (
    BaseFaceEngine,
    KetQuaPhanTich,
    get_face_engine,
)
from app.ai.liveness import (
    BaseLivenessEngine,
    KetQuaDo,
    get_liveness_engine,
)
from app.commands.tong_hop_bang_tay import (
    KET_QUA_HOP_LE,
    tinh_tong_hop_chinh_xac,
    tinh_tong_hop_gia_mao,
)
from app.commands.tong_hop_do_tre import tinh_tong_hop_do_tre
from app.core.config import settings
from app.core import do_so_lieu
from app.core.do_so_lieu import CSV_HEADER, CSV_HEADER_CU, ghi_luot, phan_vi
from app.core.security import hash_password
from app.core.time import utcnow
from app.main import app as ung_dung
from app.models.event import AUDIENCE_PUBLIC, VENUE_TYPE_INDOOR, Event
from app.models.face_profile import FACE_PROFILE_ACTIVE, FaceProfile
from app.models.registration import Registration
from app.models.session import (
    ATTENDANCE_STATUS_ABSENT,
    AttendanceRecord,
    CheckinSession,
    SESSION_STATUS_CLOSED,
    SESSION_STATUS_OPEN,
)
from app.models.user import ROLE_ORGANIZER, ROLE_PARTICIPANT, User


class FakeFaceEngine(BaseFaceEngine):
    def __init__(self) -> None:
        vec = np.zeros(128, dtype=np.float32)
        vec[0] = 1.0
        self.fixed_embedding = vec / np.linalg.norm(vec)

    def phan_tich(self, anh: np.ndarray) -> KetQuaPhanTich:
        return KetQuaPhanTich(van_de=None, dac_trung=self.fixed_embedding.copy())

    def do_giong(self, a: np.ndarray, b: np.ndarray) -> float:
        norm_a = np.linalg.norm(a)
        norm_b = np.linalg.norm(b)
        if norm_a == 0 or norm_b == 0:
            return 0.0
        return float(np.dot(a, b) / (norm_a * norm_b))


class FakeLivenessEngine(BaseLivenessEngine):
    def __init__(self) -> None:
        self.so_mat: int = 1
        self.do_nham_mat: float = 0.0
        self.goc_quay: float = 0.0
        self.tam_mat: Optional[tuple[float, float]] = (0.5, 0.5)

    def do(self, anh: np.ndarray) -> KetQuaDo:
        return KetQuaDo(
            so_mat=self.so_mat,
            do_nham_mat=self.do_nham_mat,
            goc_quay=self.goc_quay,
            tam_mat=self.tam_mat,
        )


@pytest.fixture(autouse=True)
def clean_db(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    """Dọn dẹp DB trước và sau mỗi test."""
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE TABLE audit_logs CASCADE"))
            s.execute(
                text(
                    "TRUNCATE TABLE identity_verifications, face_challenges, liveness_tokens, "
                    "face_verifications, face_consents, face_profiles, attendance_changes, "
                    "attendance_records, checkin_sessions, registrations, events, "
                    "users CASCADE"
                )
            )
            s.commit()
        client.cookies.clear()

    _don()
    yield
    _don()


@pytest.fixture
def fake_face_engine() -> Generator[FakeFaceEngine, None, None]:
    engine = FakeFaceEngine()
    ung_dung.dependency_overrides[get_face_engine] = lambda: engine
    yield engine
    ung_dung.dependency_overrides.pop(get_face_engine, None)


@pytest.fixture
def fake_liveness_engine() -> Generator[FakeLivenessEngine, None, None]:
    engine = FakeLivenessEngine()
    ung_dung.dependency_overrides[get_liveness_engine] = lambda: engine
    yield engine
    ung_dung.dependency_overrides.pop(get_liveness_engine, None)


def sample_image_base64() -> str:
    img = np.zeros((100, 100, 3), dtype=np.uint8)
    _, buf = cv2.imencode(".jpg", img)
    return f"data:image/jpeg;base64,{base64.b64encode(buf).decode('ascii')}"


def tao_user(
    session_test: sessionmaker[Session],
    email: str = "sv@dau.edu.vn",
    full_name: str = "Nguyễn Văn Sinh Viên",
    organization: str = "Khoa CNTT",
    roles: Optional[list[str]] = None,
    student_code: Optional[str] = None,
) -> User:
    with session_test() as s:
        user = User(
            email=email,
            full_name=full_name,
            organization=organization,
            student_code=student_code,
            hashed_password=hash_password("123456"),
            roles=roles or [ROLE_PARTICIPANT],
            email_verified=True,
            must_change_password=False,
            is_active=True,
            token_version=1,
        )
        s.add(user)
        s.commit()
        s.refresh(user)
        return user


def setup_phien_checkin(session_test: sessionmaker[Session]):
    """Tạo nhanh Organizer, Event, Session OPEN và Participant có hồ sơ ACTIVE."""
    now = utcnow()
    organizer = tao_user(
        session_test,
        email="organizer@dau.edu.vn",
        full_name="Nguyễn Văn Quản Lý",
        roles=[ROLE_PARTICIPANT, ROLE_ORGANIZER],
    )
    participant = tao_user(
        session_test,
        email="sv01@dau.edu.vn",
        full_name="Trần Thị Sinh Viên",
        student_code="20T1020002",
    )

    with session_test() as s:
        # Sự kiện
        event = Event(
            code="SK-2026-999",
            name="Sự kiện kiểm thử đo số liệu",
            description="Mô tả sự kiện",
            venue_name="Hội trường A",
            venue_type=VENUE_TYPE_INDOOR,
            audience=AUDIENCE_PUBLIC,
            capacity=100,
            starts_at=now - timedelta(hours=1),
            ends_at=now + timedelta(hours=2),
            registration_deadline=now + timedelta(hours=1),
            organizer_id=organizer.id,
            published_at=now - timedelta(days=1),
        )
        s.add(event)
        s.flush()

        # Phiên
        session = CheckinSession(
            event_id=event.id,
            status=SESSION_STATUS_OPEN,
            opened_by_id=organizer.id,
            opened_by_name=organizer.full_name,
            opened_at=now - timedelta(minutes=30),
        )
        s.add(session)
        s.flush()

        # Đăng ký & bản ghi điểm danh
        reg = Registration(event_id=event.id, participant_id=participant.id, registered_at=now)
        s.add(reg)
        rec = AttendanceRecord(
            session_id=session.id,
            participant_id=participant.id,
            status=ATTENDANCE_STATUS_ABSENT,
        )
        s.add(rec)

        # Hồ sơ khuôn mặt ACTIVE
        vec = np.zeros(128, dtype=np.float32)
        vec[0] = 1.0
        profile = FaceProfile(
            user_id=participant.id,
            status=FACE_PROFILE_ACTIVE,
            embedding=vec.tobytes(),
            version=1,
            has_consent=True,
            method="LIVE",
        )
        s.add(profile)
        s.commit()

        session_id = str(session.id)
        organizer_id = str(organizer.id)
        organizer_email = str(organizer.email)
        organizer_name = str(organizer.full_name)
        participant_id = str(participant.id)
        participant_email = str(participant.email)
        participant_name = str(participant.full_name)

    class Info:
        pass

    res_info = Info()
    res_info.session_id = session_id
    res_info.organizer_id = organizer_id
    res_info.organizer_email = organizer_email
    res_info.organizer_name = organizer_name
    res_info.participant_id = participant_id
    res_info.participant_email = participant_email
    res_info.participant_name = participant_name
    return res_info


# =========================================================================
# TÌNH HUỐNG 1: MEASURE_LOG_DIR rỗng -> không có file nào được tạo
# =========================================================================
def test_tinh_huong_1_measure_log_dir_rong(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path,
):
    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", "")
    # Ghi nhan moi lan module ghi do mo file / tao thu muc: tat ghi do thi phai bang 0, o BAT KY dau.
    cham_dia: list = []
    monkeypatch.setattr(do_so_lieu, "open", lambda *a, **k: cham_dia.append(a), raising=False)
    monkeypatch.setattr(do_so_lieu.os, "makedirs", lambda *a, **k: cham_dia.append(a))
    info = setup_phien_checkin(session_test)

    # Đăng nhập Organizer
    login_res = client.post("/api/auth/login", json={"email": info.organizer_email, "password": "123456"})
    token = login_res.json()["accessToken"]

    res = client.post(
        f"/api/sessions/{info.session_id}/recognize",
        headers={"Authorization": f"Bearer {token}"},
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200

    assert cham_dia == []


# =========================================================================
# TÌNH HUỐNG 2 & 3: Bật ghi đo -> 1 header + 1 data (9 cột, đúng outcome, latency_ms);
# Không chứa PII (base64, họ tên, email, id)
# =========================================================================
def test_tinh_huong_2_va_3_bat_ghi_do_va_khong_chua_pii(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path,
):
    log_dir = tmp_path / "do_lieu"
    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(log_dir))
    info = setup_phien_checkin(session_test)

    login_res = client.post("/api/auth/login", json={"email": info.organizer_email, "password": "123456"})
    token = login_res.json()["accessToken"]

    raw_base64 = sample_image_base64()
    res = client.post(
        f"/api/sessions/{info.session_id}/recognize",
        headers={"Authorization": f"Bearer {token}"},
        json={"imageBase64": raw_base64},
    )
    assert res.status_code == 200
    res_data = res.json()

    # Tìm file CSV tạo ra
    csv_files = glob.glob(str(log_dir / "do_*.csv"))
    assert len(csv_files) == 1
    csv_path = csv_files[0]

    with open(csv_path, "r", encoding="utf-8") as f:
        reader = list(csv.reader(f))

    # Tình huống 2: Đúng 1 dòng header + 1 dòng data, đúng 12 cột (N7 thêm nguon, huong; 04/12 thêm ly_do)
    assert len(reader) == 2
    header = reader[0]
    data_row = reader[1]
    assert header == CSV_HEADER
    assert len(data_row) == 12
    assert data_row[9] == "LAPTOP"
    assert data_row[10] == "IN"

    assert data_row[1] == "RECOGNIZE"
    assert data_row[2] == str(info.session_id)
    assert data_row[3] == res_data["outcome"]
    assert int(data_row[5]) == res_data["latencyMs"]

    # Tình huống 3: Không chứa chuỗi base64 của ảnh, họ tên, email, id người dùng
    with open(csv_path, "r", encoding="utf-8") as f:
        raw_content = f.read()

    pure_base64 = raw_base64.split(",")[-1]
    assert pure_base64 not in raw_content
    assert info.participant_name not in raw_content
    assert info.participant_email not in raw_content
    assert info.participant_id not in raw_content
    assert info.organizer_name not in raw_content
    assert info.organizer_email not in raw_content


# =========================================================================
# TÌNH HUỐNG 4: Header X-Client-Rtt-Ms: 123 -> Cột ghi 123
# =========================================================================
def test_tinh_huong_4_header_client_rtt_hop_le(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path,
):
    log_dir = tmp_path / "do_lieu_rtt"
    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(log_dir))
    info = setup_phien_checkin(session_test)

    login_res = client.post("/api/auth/login", json={"email": info.organizer_email, "password": "123456"})
    token = login_res.json()["accessToken"]

    res = client.post(
        f"/api/sessions/{info.session_id}/recognize",
        headers={
            "Authorization": f"Bearer {token}",
            "X-Client-Rtt-Ms": "123",
        },
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200

    csv_files = glob.glob(str(log_dir / "do_*.csv"))
    assert len(csv_files) == 1
    with open(csv_files[0], "r", encoding="utf-8") as f:
        rows = list(csv.reader(f))

    assert len(rows) == 2
    assert rows[1][7] == "123"


# =========================================================================
# TÌNH HUỐNG 5: Header abc, -5, 999999 -> Cột trống, request vẫn 200
# =========================================================================
@pytest.mark.parametrize("invalid_header", ["abc", "-5", "999999"])
def test_tinh_huong_5_header_client_rtt_khong_hop_le(
    invalid_header: str,
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path,
):
    log_dir = tmp_path / f"do_lieu_inv_{invalid_header}"
    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(log_dir))
    info = setup_phien_checkin(session_test)

    login_res = client.post("/api/auth/login", json={"email": info.organizer_email, "password": "123456"})
    token = login_res.json()["accessToken"]

    res = client.post(
        f"/api/sessions/{info.session_id}/recognize",
        headers={
            "Authorization": f"Bearer {token}",
            "X-Client-Rtt-Ms": invalid_header,
        },
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200

    csv_files = glob.glob(str(log_dir / "do_*.csv"))
    assert len(csv_files) == 1
    with open(csv_files[0], "r", encoding="utf-8") as f:
        rows = list(csv.reader(f))

    assert len(rows) == 2
    # Cột 7 (client_rtt_prev_ms) trống
    assert rows[1][7] == ""


# =========================================================================
# TÌNH HUỐNG 6: Ghi lỗi (monkeypatch open ném OSError) -> Request vẫn 200
# =========================================================================
def test_tinh_huong_6_ghi_loi_khong_anh_huong_request(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path,
):
    import builtins
    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(tmp_path / "do_lieu_err"))
    info = setup_phien_checkin(session_test)

    login_res = client.post("/api/auth/login", json={"email": info.organizer_email, "password": "123456"})
    token = login_res.json()["accessToken"]

    orig_open = builtins.open

    def fake_open(file, *args, **kwargs):
        if isinstance(file, str) and ("do_" in file or "do_lieu" in file):
            raise OSError("Ổ đĩa đầy hoặc không có quyền ghi")
        return orig_open(file, *args, **kwargs)

    monkeypatch.setattr("builtins.open", fake_open)

    res = client.post(
        f"/api/sessions/{info.session_id}/recognize",
        headers={"Authorization": f"Bearer {token}"},
        json={"imageBase64": sample_image_base64()},
    )
    # Vẫn trả 200 thành công bình thường
    assert res.status_code == 200
    assert "outcome" in res.json()


# =========================================================================
# TÌNH HUỐNG 7: Gọi liveness -> Dòng có loai = LIVENESS, session_id trống
# =========================================================================
def test_tinh_huong_7_goi_liveness_ghi_do(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path,
):
    log_dir = tmp_path / "do_lieu_liveness"
    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(log_dir))
    participant = tao_user(session_test, email="p_live@dau.edu.vn", full_name="Người Thử Liveness")

    login_res = client.post("/api/auth/login", json={"email": participant.email, "password": "123456"})
    token = login_res.json()["accessToken"]

    res = client.post(
        "/api/me/face-profile/liveness",
        headers={"Authorization": f"Bearer {token}"},
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 200
    res_data = res.json()

    csv_files = glob.glob(str(log_dir / "do_*.csv"))
    assert len(csv_files) == 1
    with open(csv_files[0], "r", encoding="utf-8") as f:
        rows = list(csv.reader(f))

    assert len(rows) == 2
    row = rows[1]
    assert row[1] == "LIVENESS"
    assert row[2] == ""  # session_id để trống
    assert row[3] == res_data["outcome"]


# =========================================================================
# TÌNH HUỐNG 8: Lượt recognize bị 409 (phiên đã đóng) -> Không ghi dòng nào
# =========================================================================
def test_tinh_huong_8_recognize_409_khong_ghi_do(
    session_test: sessionmaker[Session],
    client: TestClient,
    fake_face_engine: FakeFaceEngine,
    fake_liveness_engine: FakeLivenessEngine,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path,
):
    log_dir = tmp_path / "do_lieu_409"
    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(log_dir))
    info = setup_phien_checkin(session_test)

    # Đóng phiên
    with session_test() as s:
        db_sess = s.query(CheckinSession).filter(CheckinSession.id == info.session_id).first()
        db_sess.status = SESSION_STATUS_CLOSED
        s.commit()

    login_res = client.post("/api/auth/login", json={"email": info.organizer_email, "password": "123456"})
    token = login_res.json()["accessToken"]

    res = client.post(
        f"/api/sessions/{info.session_id}/recognize",
        headers={"Authorization": f"Bearer {token}"},
        json={"imageBase64": sample_image_base64()},
    )
    assert res.status_code == 409

    # Không tạo file hoặc không có dòng dữ liệu nào
    csv_files = glob.glob(str(log_dir / "do_*.csv"))
    assert len(csv_files) == 0


# =========================================================================
# TÌNH HUỐNG 9: phan_vi với 1..100 / [7] / [] -> p50 = 50, p95 = 95 / 7 / None
# =========================================================================
def test_tinh_huong_9_phan_vi_nearest_rank():
    # Danh sách 1..100
    ds_100 = list(range(1, 101))
    assert phan_vi(ds_100, 50) == 50
    assert phan_vi(ds_100, 95) == 95

    # Danh sách [7]
    assert phan_vi([7], 50) == 7
    assert phan_vi([7], 95) == 7

    # Danh sách rỗng []
    assert phan_vi([], 50) is None
    assert phan_vi([], 95) is None


# =========================================================================
# TÌNH HUỐNG 10: tong_hop_do_tre trên CSV mẫu viết trong test
# =========================================================================
def test_tinh_huong_10_tong_hop_do_tre_csv_mau(tmp_path):
    # File kiểu CŨ (9 cột, trước N7) vẫn tổng hợp được.
    csv_path = tmp_path / "mau_do_tre.csv"
    with open(csv_path, "w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(CSV_HEADER_CU)
        # 10 dòng: 6 ACCEPTED, 4 CHALLENGE_PENDING
        for i in range(1, 11):
            outcome = "ACCEPTED" if i <= 6 else "CHALLENGE_PENDING"
            lat = 10.0 * i
            srv = lat + 5.0
            rtt = lat + 20.0 if i % 2 == 0 else ""
            writer.writerow([
                "2026-10-25T12:00:00Z",
                "RECOGNIZE",
                "sess-1",
                outcome,
                "",
                str(lat),
                str(srv),
                str(rtt),
                "0.85",
            ])

    kq = tinh_tong_hop_do_tre(str(csv_path))

    assert kq["tong_so_luot"] == 10
    assert kq["outcomes"]["ACCEPTED"]["so_luot"] == 6
    assert kq["outcomes"]["ACCEPTED"]["ty_le_phan_tram"] == 60.0
    assert kq["outcomes"]["CHALLENGE_PENDING"]["so_luot"] == 4
    assert kq["outcomes"]["CHALLENGE_PENDING"]["ty_le_phan_tram"] == 40.0

    # latency_ms: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
    # n=ceil(50/100 * 10) = 5 -> vals[4] = 50.0
    # n=ceil(95/100 * 10) = 10 -> vals[9] = 100.0
    assert kq["chi_so"]["latency_ms"]["so_mau"] == 10
    assert kq["chi_so"]["latency_ms"]["p50"] == 50.0
    assert kq["chi_so"]["latency_ms"]["p95"] == 100.0

    # client_rtt_prev_ms: chỉ có 5 mẫu (các số chẵn 2, 4, 6, 8, 10: 40, 60, 80, 100, 120)
    assert kq["chi_so"]["client_rtt_prev_ms"]["so_mau"] == 5
    # File cũ không có cột nguon -> không có bảng theo nguồn
    assert kq["theo_nguon"] == {} and kq["theo_dong_thoi"] == {}


def test_n7_tong_hop_theo_nguon_va_so_nguon_cung_luc(tmp_path):
    """N7: LAPTOP gửi một mình, rồi LAPTOP + 1 trạm chồng thời gian, rồi 3 nguồn cùng lúc."""
    csv_path = tmp_path / "n7.csv"
    dong = [
        # (ket_thuc, server_ms, nguon) — bắt đầu = ket_thuc - server_ms
        ("2026-12-06T08:00:00.500Z", 100, "LAPTOP"),          # một mình
        ("2026-12-06T08:00:10.300Z", 300, "LAPTOP"),          # [10.0, 10.3] chồng TRAM A
        ("2026-12-06T08:00:10.400Z", 300, "TRAM:Cửa ra (a1b2c3)"),  # [10.1, 10.4]
        ("2026-12-06T08:00:20.500Z", 500, "LAPTOP"),          # [20.0, 20.5]
        ("2026-12-06T08:00:20.600Z", 500, "TRAM:Cửa ra (a1b2c3)"),  # [20.1, 20.6]
        ("2026-12-06T08:00:20.700Z", 500, "TRAM:Cửa sau (d4e5f6)"),  # [20.2, 20.7]
    ]
    with open(csv_path, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(CSV_HEADER)
        for kt, srv, nguon in dong:
            w.writerow([kt, "RECOGNIZE", "s1", "NO_FACE", "", str(srv - 5), str(srv), "", "", nguon, "IN"])
    kq = tinh_tong_hop_do_tre(str(csv_path), loai="RECOGNIZE")
    assert kq["tong_so_luot"] == 6
    assert set(kq["theo_nguon"]) == {"LAPTOP", "TRAM:Cửa ra (a1b2c3)", "TRAM:Cửa sau (d4e5f6)"}
    assert kq["theo_nguon"]["LAPTOP"]["so_mau"] == 3
    dt = kq["theo_dong_thoi"]
    assert {k: v["so_mau"] for k, v in dt.items()} == {1: 1, 2: 2, 3: 3}
    assert dt[1]["max"] == 100 and dt[2]["max"] == 300 and dt[3]["p50"] == 500


def test_n7_file_trong_ngay_co_tieu_de_cu_thi_ghi_sang_v2(monkeypatch, tmp_path):
    """Hôm nâng cấp đã có file kiểu cũ: dòng mới ghi sang _v2, không lẫn 9 và 11 cột trong một file."""
    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(tmp_path))
    luc = datetime(2026, 12, 6, 1, 0, tzinfo=timezone.utc)
    cu = tmp_path / "do_2026-12-06.csv"
    with open(cu, "w", encoding="utf-8", newline="") as f:
        csv.writer(f).writerow(CSV_HEADER_CU)
    ghi_luot(loai="RECOGNIZE", outcome="NO_FACE", latency_ms=10, server_ms=12, now=luc, nguon="LAPTOP", huong="OUT")
    with open(tmp_path / "do_2026-12-06_v2.csv", encoding="utf-8") as f:
        rows = list(csv.reader(f))
    assert rows[0] == CSV_HEADER and rows[1][9:] == ["LAPTOP", "OUT", ""]
    with open(cu, encoding="utf-8") as f:
        assert len(list(csv.reader(f))) == 1  # file cũ không bị ghi thêm


# =========================================================================
# TÌNH HUỐNG 11: tong_hop_bang_tay chinh-xac trên dữ liệu mẫu (đủ 4 loại + 1 dòng sai)
# =========================================================================
def test_tinh_huong_11_tong_hop_bang_tay_chinh_xac(tmp_path):
    csv_path = tmp_path / "test_chinh_xac.csv"
    with open(csv_path, "w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["luot", "nguoi_that", "ket_qua", "nhan_la", "so_giay", "ghi_chu"])
        # 1. Nhận đúng (nguoi_that != LA, nhan_la == nguoi_that)
        writer.writerow(["1", "TNV01", "ACCEPTED", "TNV01", "1.2", "Đúng"])
        # 2. Nhận nhầm (nhan_la != - và nhan_la != nguoi_that)
        writer.writerow(["2", "TNV01", "ACCEPTED", "TNV02", "1.5", "Nhầm người"])
        # 3. Người thật bị từ chối (nguoi_that != LA, nhan_la == -)
        writer.writerow(["3", "TNV02", "LOW_CONFIDENCE", "-", "3.0", "Từ chối"])
        # 4. Người lạ bị chặn (nguoi_that == LA, nhan_la == -)
        writer.writerow(["4", "LA", "LOW_CONFIDENCE", "-", "2.0", "Chặn người lạ"])
        # 5. Dòng sai (so_giay không phải số)
        writer.writerow(["5", "TNV03", "ACCEPTED", "TNV03", "sai_so", "Dòng sai"])

    kq = tinh_tong_hop_chinh_xac(str(csv_path))

    assert kq["tong_hop_le"] == 4
    assert kq["nhan_dung"] == 1
    assert kq["nhan_nham"] == 1
    assert kq["nguoi_that_tu_choi"] == 1
    assert kq["nguoi_la_chan"] == 1

    # Dòng sai được báo kèm số dòng
    assert kq["tong_dong_bo"] == 1
    assert len(kq["dong_loi"]) == 1
    so_dong, ly_do = kq["dong_loi"][0]
    assert so_dong == 6  # Dòng 1 header, dòng 2..5 là 4 lượt, dòng 6 là lượt sai


# =========================================================================
# TÌNH HUỐNG 12: tong_hop_bang_tay gia-mao
# =========================================================================
def test_tinh_huong_12_tong_hop_bang_tay_gia_mao(tmp_path):
    csv_path = tmp_path / "test_gia_mao.csv"
    with open(csv_path, "w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["luot", "loai_tan_cong", "nguoi_bi_gia", "ket_qua_cuoi", "outcome_cuoi", "ghi_chu"])
        # ANH_IN: 2 bị chặn, 0 lọt -> 100%
        writer.writerow(["1", "ANH_IN", "TNV01", "BI_CHAN", "LIVENESS_FAILED", ""])
        writer.writerow(["2", "ANH_IN", "TNV02", "BI_CHAN", "LIVENESS_FAILED", ""])
        # ANH_MAN_HINH: 1 bị chặn, 1 lọt -> 50%
        writer.writerow(["3", "ANH_MAN_HINH", "TNV01", "BI_CHAN", "LIVENESS_FAILED", ""])
        writer.writerow(["4", "ANH_MAN_HINH", "TNV02", "LOT", "ACCEPTED", ""])
        # VIDEO: 1 bị chặn, 2 lọt -> 33.33%
        writer.writerow(["5", "VIDEO", "TNV01", "BI_CHAN", "LIVENESS_FAILED", ""])
        writer.writerow(["6", "VIDEO", "TNV02", "LOT", "ACCEPTED", ""])
        writer.writerow(["7", "VIDEO", "TNV03", "LOT", "ACCEPTED", ""])

    kq = tinh_tong_hop_gia_mao(str(csv_path))

    assert kq["theo_loai"]["ANH_IN"]["tong"] == 2
    assert kq["theo_loai"]["ANH_IN"]["bi_chan"] == 2
    assert kq["theo_loai"]["ANH_IN"]["ty_le_chan"] == 100.0

    assert kq["theo_loai"]["ANH_MAN_HINH"]["tong"] == 2
    assert kq["theo_loai"]["ANH_MAN_HINH"]["bi_chan"] == 1
    assert kq["theo_loai"]["ANH_MAN_HINH"]["ty_le_chan"] == 50.0

    assert kq["theo_loai"]["VIDEO"]["tong"] == 3
    assert kq["theo_loai"]["VIDEO"]["bi_chan"] == 1
    assert kq["theo_loai"]["VIDEO"]["ty_le_chan"] == 33.33

    # Tổng chung: 4/7 bị chặn = 57.14%
    assert kq["tong_chung"]["tong"] == 7
    assert kq["tong_chung"]["bi_chan"] == 4
    assert kq["tong_chung"]["ty_le_chan"] == 57.14


# =========================================================================
# Sửa sau chấm điểm: bảng lưu bằng Excel, tên file theo giờ VN, cảnh báo một lần, kiểm `ket_qua`
# =========================================================================
def test_bang_tay_doc_duoc_file_excel_tieng_viet(tmp_path):
    """Excel tiếng Việt lưu CSV có BOM, dấu `;`, số thập phân `1,25` — vẫn phải đọc được."""
    csv_path = tmp_path / "excel_vn.csv"
    noi_dung = (
        "luot;nguoi_that;ket_qua;nhan_la;so_giay;ghi_chu\r\n"
        "1;TNV01;ACCEPTED;TNV01;1,25;Đúng\r\n"
        "2;LA;LOW_CONFIDENCE;-;2,5;Chặn người lạ\r\n"
    )
    csv_path.write_bytes(noi_dung.encode("utf-8-sig"))

    kq = tinh_tong_hop_chinh_xac(str(csv_path))
    assert kq["tong_dong_bo"] == 0
    assert kq["nhan_dung"] == 1
    assert kq["nguoi_la_chan"] == 1
    assert kq["so_giay"]["p50"] == 1.25


def test_bang_gia_mao_doc_duoc_file_excel_tieng_viet(tmp_path):
    csv_path = tmp_path / "excel_vn_gm.csv"
    noi_dung = (
        "luot;loai_tan_cong;nguoi_bi_gia;ket_qua_cuoi;outcome_cuoi;ghi_chu\r\n"
        "1;ANH_IN;TNV01;BI_CHAN;LIVENESS_FAILED;\r\n"
    )
    csv_path.write_bytes(noi_dung.encode("utf-8-sig"))

    kq = tinh_tong_hop_gia_mao(str(csv_path))
    assert kq["tong_dong_bo"] == 0
    assert kq["theo_loai"]["ANH_IN"]["bi_chan"] == 1


def test_bang_tay_ket_qua_go_sai_bi_bao(tmp_path):
    csv_path = tmp_path / "sai_ket_qua.csv"
    with open(csv_path, "w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["luot", "nguoi_that", "ket_qua", "nhan_la", "so_giay", "ghi_chu"])
        writer.writerow(["1", "TNV01", "ACCEPTD", "TNV01", "1.2", "Gõ nhầm"])
        writer.writerow(["2", "TNV01", "HET_GIO", "-", "15", "Quá 15 giây"])

    kq = tinh_tong_hop_chinh_xac(str(csv_path))
    assert kq["tong_hop_le"] == 1
    assert kq["nguoi_that_tu_choi"] == 1
    assert [so_dong for so_dong, _ in kq["dong_loi"]] == [2]


def test_tap_ket_qua_khop_hang_so_cua_service():
    """Tập viết tay trong lệnh phải khớp outcome thật của service, cộng HET_GIO."""
    from app.services import recognition_service as rs

    tu_service = {getattr(rs, ten) for ten in dir(rs) if ten.startswith("RECOGNIZE_")}
    assert KET_QUA_HOP_LE == tu_service | {"HET_GIO"}


def test_ten_file_theo_ngay_gio_viet_nam(monkeypatch: pytest.MonkeyPatch, tmp_path):
    """23:30 UTC ngày 26 là 06:30 sáng ngày 27 ở VN -> file của ngày 27, cột thời điểm vẫn UTC."""
    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(tmp_path))
    luc = datetime(2026, 10, 26, 23, 30, tzinfo=timezone.utc)
    ghi_luot(loai="RECOGNIZE", outcome="NO_FACE", latency_ms=10, server_ms=12, now=luc)

    assert [os.path.basename(f) for f in glob.glob(str(tmp_path / "*.csv"))] == ["do_2026-10-27.csv"]
    with open(tmp_path / "do_2026-10-27.csv", encoding="utf-8") as f:
        dong = list(csv.reader(f))
    assert dong[1][0] == "2026-10-26T23:30:00+00:00"


def test_ghi_loi_chi_canh_bao_mot_lan(monkeypatch: pytest.MonkeyPatch, tmp_path, caplog):
    monkeypatch.setattr(settings, "MEASURE_LOG_DIR", str(tmp_path))
    monkeypatch.setattr(do_so_lieu, "_da_canh_bao", False)

    def hong(*a, **k):
        raise OSError("đĩa đầy")

    monkeypatch.setattr(do_so_lieu, "open", hong, raising=False)
    with caplog.at_level("WARNING", logger="app.core.do_so_lieu"):
        for _ in range(3):
            ghi_luot(loai="RECOGNIZE", outcome="NO_FACE", latency_ms=10, server_ms=12)

    assert len([r for r in caplog.records if r.name == "app.core.do_so_lieu"]) == 1
