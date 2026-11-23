"""Bản deploy một container (C1, 23/11/2026): FastAPI phục vụ trang React đã build + /api trên cùng tên miền.

Không cần database: chỉ gọi đường dẫn tĩnh và một đường dẫn API không tồn tại (đi thẳng vào xử lý 404).
"""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import create_app


@pytest.fixture()
def thu_muc_build(tmp_path: Path) -> Path:
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<!doctype html><title>DAU</title><div id=root></div>", encoding="utf-8")
    (tmp_path / "assets" / "index-abc123.js").write_text("console.info('app')", encoding="utf-8")
    (tmp_path / "favicon.svg").write_text("<svg/>", encoding="utf-8")
    return tmp_path


@pytest.fixture()
def client_deploy(monkeypatch: pytest.MonkeyPatch, thu_muc_build: Path) -> TestClient:
    monkeypatch.setattr(settings, "FRONTEND_DIST_DIR", str(thu_muc_build))
    monkeypatch.setattr(settings, "API_DOCS_ENABLED", False)
    return TestClient(create_app())


def test_duong_dan_trang_tra_index_cho_react_router(client_deploy: TestClient) -> None:
    for duong_dan in ("/", "/login", "/organizer/events/abc", "/dk/123"):
        r = client_deploy.get(duong_dan)
        assert r.status_code == 200, duong_dan
        assert '<div id=root>' in r.text
        assert r.headers["cache-control"] == "no-cache"


def test_tep_build_tra_dung_tep_va_cache_lau(client_deploy: TestClient) -> None:
    r = client_deploy.get("/assets/index-abc123.js")
    assert r.status_code == 200
    assert "console.info" in r.text
    assert "immutable" in r.headers["cache-control"]
    # Tệp ngoài assets/ (tên không có mã băm) thì không cache lâu.
    assert client_deploy.get("/favicon.svg").headers["cache-control"] == "no-cache"


def test_api_go_sai_van_la_404_json_khong_phai_trang_html(client_deploy: TestClient) -> None:
    for duong_dan in ("/api", "/api/khong-co", "/api/events/khong-co/gi-ca"):
        r = client_deploy.get(duong_dan)
        assert r.status_code == 404, duong_dan
        assert r.json()["code"] == "NOT_FOUND"


def test_khong_thoat_ra_ngoai_thu_muc_build(client_deploy: TestClient, thu_muc_build: Path) -> None:
    (thu_muc_build.parent / "bi_mat.txt").write_text("khong duoc lo", encoding="utf-8")
    for duong_dan in ("/../bi_mat.txt", "/%2e%2e/bi_mat.txt", "/assets/..%2f..%2fbi_mat.txt"):
        r = client_deploy.get(duong_dan)
        assert "khong duoc lo" not in r.text, duong_dan


def test_tat_trang_docs_tren_ban_deploy(client_deploy: TestClient) -> None:
    assert client_deploy.get("/api/docs").status_code == 404
    assert client_deploy.get("/api/openapi.json").status_code == 404


def test_mac_dinh_khong_phuc_vu_trang_tinh(monkeypatch: pytest.MonkeyPatch) -> None:
    """Máy dev / CI: không đặt FRONTEND_DIST_DIR thì như cũ — `/` không phải trang React, docs vẫn bật."""
    monkeypatch.setattr(settings, "FRONTEND_DIST_DIR", "")
    monkeypatch.setattr(settings, "API_DOCS_ENABLED", True)
    c = TestClient(create_app())
    assert c.get("/").status_code == 404
    assert c.get("/api/openapi.json").status_code == 200


def test_thu_muc_build_thieu_index_thi_khong_khoi_dong(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr(settings, "FRONTEND_DIST_DIR", str(tmp_path))
    with pytest.raises(RuntimeError, match="index.html"):
        create_app()
