"""Test kiểm tra endpoint /api/health."""

from typing import Generator

from fastapi.testclient import TestClient

from app.db.session import get_db
from app.main import create_app


def test_health_endpoint_success(client: TestClient) -> None:
    """Database test chạy -> 200, status healthy và database connected."""
    response = client.get("/api/health")
    assert response.status_code == 200

    data = response.json()
    assert data["status"] == "healthy"
    assert data["database"] == "connected"
    assert "environment" in data


class _SessionHong:
    """Session giả: mọi truy vấn đều lỗi, câu lỗi có thông tin nhạy cảm."""

    def execute(self, *_: object, **__: object) -> None:
        raise RuntimeError("could not connect: password=bi_mat host=db.noi-bo.local user=postgres")

    def close(self) -> None:
        pass


def test_health_mat_ket_noi_tra_503_khong_lo_chi_tiet() -> None:
    """Mất database -> 503, chỉ báo `disconnected`; câu lỗi gốc không lọt ra phản hồi."""
    app = create_app()

    def _db_hong() -> Generator[_SessionHong, None, None]:
        yield _SessionHong()

    app.dependency_overrides[get_db] = _db_hong
    response = TestClient(app).get("/api/health")

    assert response.status_code == 503
    data = response.json()
    assert data["status"] == "unhealthy"
    assert data["database"] == "disconnected"
    for bi_mat in ("bi_mat", "db.noi-bo.local", "postgres", "password"):
        assert bi_mat not in response.text
