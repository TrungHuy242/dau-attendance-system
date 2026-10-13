"""Test cơ chế bắt và chuẩn hóa định dạng lỗi.

Phủ: 404, 400 kiểm tra dữ liệu (details tiếng Việt), 500 không lộ chi tiết, 422 quy tắc nghiệp vụ,
405 sai phương thức, mã HTTP của từng lớp lỗi, và `code` luôn thuộc 9 mã frontend chấp nhận.
Route thử chỉ tồn tại trong app tạo riêng cho test, không có trong ứng dụng thật.
"""

from typing import Generator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field, field_validator

from app.core.errors import (
    AppException,
    BusinessRuleException,
    ConflictException,
    ErrorCode,
    ForbiddenException,
    NotFoundException,
    PasswordChangeRequiredException,
    SessionClosedException,
    UnauthorizedException,
    ValidationException,
)
from app.main import create_app

MA_HOP_LE = {c.value for c in ErrorCode}


class _DuLieuThu(BaseModel):
    full_name: str = Field(min_length=2, alias="fullName")
    age: int

    @field_validator("full_name")
    @classmethod
    def _khong_chua_so(cls, v: str) -> str:
        if any(ch.isdigit() for ch in v):
            raise ValueError("Họ tên không được chứa chữ số.")
        return v


def _app_thu() -> FastAPI:
    app = create_app()

    @app.post("/api/_thu/du-lieu")
    def _nhan(body: _DuLieuThu) -> dict[str, str]:
        return {"ok": body.full_name}

    @app.get("/api/_thu/sap")
    def _sap() -> None:
        raise RuntimeError("mat khau=bi_mat tai C:/duong/dan/bi/mat.py")

    @app.get("/api/_thu/quy-tac")
    def _quy_tac() -> None:
        raise BusinessRuleException("Ngoài khung giờ mở phiên.", details={"startsAt": "Quá sớm"})

    return app


@pytest.fixture(scope="module")
def thu() -> Generator[TestClient, None, None]:
    # raise_server_exceptions=False: nhận phản hồi 500 như client thật thay vì để lỗi nổ trong test.
    with TestClient(_app_thu(), raise_server_exceptions=False) as c:
        yield c


def _dung_dinh_dang(data: dict[str, object]) -> None:
    assert set(data) == {"code", "message", "details"}
    assert data["code"] in MA_HOP_LE
    assert isinstance(data["message"], str) and data["message"]
    assert isinstance(data["details"], dict)


def test_404_not_found_format(client: TestClient) -> None:
    response = client.get("/api/route-khong-he-ton-tai")
    assert response.status_code == 404
    data = response.json()
    _dung_dinh_dang(data)
    assert data["code"] == "NOT_FOUND"
    assert data["message"] != "Not Found"


def test_400_du_lieu_sai_details_tieng_viet(thu: TestClient) -> None:
    response = thu.post("/api/_thu/du-lieu", json={"age": "abc"})
    assert response.status_code == 400
    data = response.json()
    _dung_dinh_dang(data)
    assert data["code"] == "VALIDATION_ERROR"
    # Tên trường theo camelCase (đúng tên frontend gửi), lời nhắn tiếng Việt.
    assert data["details"] == {"fullName": "Bắt buộc nhập.", "age": "Phải là số nguyên."}


def test_400_loi_do_ung_dung_tu_viet_giu_nguyen_cau(thu: TestClient) -> None:
    response = thu.post("/api/_thu/du-lieu", json={"fullName": "An3", "age": 20})
    assert response.status_code == 400
    assert response.json()["details"] == {"fullName": "Họ tên không được chứa chữ số."}
    ngan = thu.post("/api/_thu/du-lieu", json={"fullName": "A", "age": 20}).json()
    assert ngan["details"] == {"fullName": "Tối thiểu 2 ký tự."}


def test_400_than_khong_phai_json(thu: TestClient) -> None:
    response = thu.post("/api/_thu/du-lieu", content=b"{khong phai json", headers={"Content-Type": "application/json"})
    assert response.status_code == 400
    assert response.json()["code"] == "VALIDATION_ERROR"


def test_500_khong_lo_chi_tiet(thu: TestClient) -> None:
    response = thu.get("/api/_thu/sap")
    assert response.status_code == 500
    data = response.json()
    _dung_dinh_dang(data)
    assert data["code"] == "INTERNAL_ERROR"
    for bi_mat in ("bi_mat", "duong/dan", "RuntimeError", "Traceback"):
        assert bi_mat not in response.text


def test_500_duoc_ghi_log(thu: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level("ERROR", logger="app.errors"):
        thu.get("/api/_thu/sap")
    assert any("/api/_thu/sap" in r.getMessage() and r.exc_info for r in caplog.records)


def test_422_vi_pham_quy_tac_nghiep_vu(thu: TestClient) -> None:
    response = thu.get("/api/_thu/quy-tac")
    assert response.status_code == 422
    data = response.json()
    _dung_dinh_dang(data)
    assert data == {
        "code": "BUSINESS_RULE_VIOLATION",
        "message": "Ngoài khung giờ mở phiên.",
        "details": {"startsAt": "Quá sớm"},
    }


def test_405_sai_phuong_thuc_ma_van_thuoc_9_ma(client: TestClient) -> None:
    response = client.delete("/api/health")
    assert response.status_code == 405
    data = response.json()
    _dung_dinh_dang(data)
    assert data["code"] == "VALIDATION_ERROR"
    assert "Method Not Allowed" not in response.text


@pytest.mark.parametrize(
    ("lop", "ma", "http"),
    [
        (ValidationException, "VALIDATION_ERROR", 400),
        (UnauthorizedException, "UNAUTHORIZED", 401),
        (ForbiddenException, "FORBIDDEN", 403),
        (PasswordChangeRequiredException, "PASSWORD_CHANGE_REQUIRED", 403),
        (NotFoundException, "NOT_FOUND", 404),
        (ConflictException, "CONFLICT", 409),
        (SessionClosedException, "SESSION_CLOSED", 409),
        (BusinessRuleException, "BUSINESS_RULE_VIOLATION", 422),
        (AppException, "INTERNAL_ERROR", 500),
    ],
)
def test_ma_http_cua_tung_lop_loi(lop: type[AppException], ma: str, http: int) -> None:
    loi = lop()
    assert loi.code == ma
    assert loi.status_code == http
    assert loi.message  # luôn có câu mặc định tiếng Việt


def test_du_9_ma_khop_frontend() -> None:
    assert MA_HOP_LE == {
        "VALIDATION_ERROR",
        "UNAUTHORIZED",
        "FORBIDDEN",
        "PASSWORD_CHANGE_REQUIRED",
        "NOT_FOUND",
        "CONFLICT",
        "SESSION_CLOSED",
        "BUSINESS_RULE_VIOLATION",
        "INTERNAL_ERROR",
    }
