"""Test quy ước dữ liệu: JSON camelCase và thời gian UTC có múi giờ (khớp frontend)."""

from datetime import datetime, timedelta, timezone

from app.core.time import iso_utc, utcnow
from app.schemas.base import ApiSchema, UtcDateTime


class _NguoiMau(ApiSchema):
    full_name: str
    created_at: UtcDateTime
    email_verified: bool


def test_xuat_json_camel_case() -> None:
    m = _NguoiMau(full_name="Nguyễn Văn A", created_at=datetime(2026, 10, 13, 8, 0, tzinfo=timezone.utc), email_verified=True)
    assert m.model_dump(mode="json") == {
        "fullName": "Nguyễn Văn A",
        "createdAt": "2026-10-13T08:00:00+00:00",
        "emailVerified": True,
    }


def test_nhan_vao_ca_camel_lan_snake() -> None:
    a = _NguoiMau.model_validate({"fullName": "A", "createdAt": "2026-10-13T08:00:00Z", "emailVerified": False})
    b = _NguoiMau.model_validate({"full_name": "A", "created_at": "2026-10-13T08:00:00Z", "email_verified": False})
    assert a == b


def test_thoi_gian_quy_ve_utc() -> None:
    gio_vn = datetime(2026, 10, 13, 15, 30, 45, 123456, tzinfo=timezone(timedelta(hours=7)))
    m = _NguoiMau(full_name="A", created_at=gio_vn, email_verified=True)
    assert m.model_dump(mode="json")["createdAt"] == "2026-10-13T08:30:45+00:00"
    # Không có múi giờ -> coi là UTC, vẫn xuất kèm +00:00.
    khong_mui = _NguoiMau(full_name="A", created_at=datetime(2026, 10, 13, 8, 0), email_verified=True)
    assert khong_mui.model_dump(mode="json")["createdAt"].endswith("+00:00")


def test_utcnow_luon_co_mui_gio() -> None:
    assert utcnow().tzinfo is not None
    assert iso_utc(utcnow()).endswith("+00:00")
