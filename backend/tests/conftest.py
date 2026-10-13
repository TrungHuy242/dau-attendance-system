"""Cấu hình các fixture dùng chung cho toàn bộ test suite."""

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="session")
def client():
    """Tạo một TestClient để gọi các API giả lập mà không cần bật server thật."""
    with TestClient(app) as test_client:
        yield test_client
