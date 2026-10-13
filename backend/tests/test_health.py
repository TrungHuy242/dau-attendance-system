"""Test kiểm tra endpoint /api/health."""


def test_health_endpoint_success(client):
    """Đảm bảo /api/health trả về 200, status healthy và database connected."""
    response = client.get("/api/health")
    assert response.status_code == 200

    data = response.json()
    assert data["status"] == "healthy"
    assert data["database"] == "connected"
    assert "environment" in data
