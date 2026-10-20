"""Test GET /admin/overview — đúng các trường frontend cần, chỉ ADMIN, số người tham gia đếm thật."""

from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import hash_password
from app.models.user import User

TRUONG = {
    "eventCount", "upcomingEventCount", "participantCount", "faceProfileActiveCount",
    "faceProfileActivePercent", "faceProfilePendingVerificationCount", "openSessionCount",
    "manualRatePercent", "totalParticipations", "manualParticipations", "generatedAt",
}


@pytest.fixture(autouse=True)
def don(session_test: sessionmaker[Session], client: TestClient) -> Generator[None, None, None]:
    def _don() -> None:
        with session_test() as s:
            s.execute(text("TRUNCATE face_challenges, liveness_tokens, face_verifications, face_consents, face_profiles, attendance_records, checkin_sessions, registrations, events, audit_logs, email_verification_codes, users CASCADE"))
            s.commit()
        client.cookies.clear()
    _don()
    yield
    _don()


def _tao(session_test: sessionmaker[Session], email: str, roles: list[str]) -> None:
    with session_test() as s:
        s.add(User(email=email, full_name="Người Thử", hashed_password=hash_password("password123"),
                   roles=roles, organization="K", email_verified=True))
        s.commit()


def _token(client: TestClient, email: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"email": email, "password": "password123"})
    return {"Authorization": f"Bearer {res.json()['accessToken']}"}


def test_tong_quan_dung_truong_va_dem_nguoi_tham_gia(client: TestClient, session_test: sessionmaker[Session]) -> None:
    _tao(session_test, "admin.tq@dau.edu.vn", ["ADMIN"])
    _tao(session_test, "p1@vi-du.test", ["PARTICIPANT"])
    _tao(session_test, "p2@vi-du.test", ["PARTICIPANT", "ORGANIZER"])
    res = client.get("/api/admin/overview", headers=_token(client, "admin.tq@dau.edu.vn"))
    assert res.status_code == 200
    data = res.json()
    assert set(data) == TRUONG
    assert data["participantCount"] == 2
    assert data["eventCount"] == 0 and data["generatedAt"].endswith("+00:00")


def test_tong_quan_chi_admin(client: TestClient, session_test: sessionmaker[Session]) -> None:
    assert client.get("/api/admin/overview").status_code == 401
    _tao(session_test, "p.tq@vi-du.test", ["PARTICIPANT", "ORGANIZER"])
    assert client.get("/api/admin/overview", headers=_token(client, "p.tq@vi-du.test")).status_code == 403
