"""Schemas cho trạm camera ghép bằng mã QR (docs/09 mục 3, BR-70..BR-73)."""

from typing import Literal, Optional

from pydantic import Field, field_validator

from app.schemas.base import ApiSchema, UtcDateTime

MAX_STATION_LABEL = 60


class StationCreateRequest(ApiSchema):
    """POST /sessions/{id}/stations — tạo trạm + mã ghép dùng một lần."""

    direction: Literal["IN", "OUT"]
    label: Optional[str] = Field(None, description="Tên trạm, vd. 'Cửa sau'. Bỏ trống -> tên theo hướng")

    @field_validator("label")
    @classmethod
    def validate_label(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        v = v.strip()
        if len(v) > MAX_STATION_LABEL:
            raise ValueError(f"Tên trạm tối đa {MAX_STATION_LABEL} ký tự")
        return v or None


class StationResponse(ApiSchema):
    """Một trạm trong danh sách của người quản lý. KHÔNG bao giờ chứa mã ghép / mã trạm."""

    id: str
    session_id: str
    direction: str
    label: str
    status: str
    online: bool
    created_by_name: str
    created_at: UtcDateTime
    pair_expires_at: UtcDateTime
    paired_at: Optional[UtcDateTime] = None
    last_seen_at: Optional[UtcDateTime] = None
    revoked_at: Optional[UtcDateTime] = None
    # N10 (docs/09 mục 3.4): kết quả nhận diện mới nhất của trạm, để màn quản lý thấy từng cửa đang nhận ai. Chỉ họ
    # tên + đơn vị (BR-16). Giữ trong bộ nhớ máy chủ, không lưu CSDL; null khi chưa có lượt nào.
    last_result: Optional["StationLastResult"] = None
    has_frame: bool = False


class StationLastResult(ApiSchema):
    outcome: str
    full_name: Optional[str] = None
    organization: Optional[str] = None
    at: UtcDateTime


class StationCreateResponse(ApiSchema):
    """Trả mã ghép DUY NHẤT một lần, ngay lúc tạo. Máy chủ chỉ giữ bản băm."""

    station: StationResponse
    pair_code: str


class StationPairRequest(ApiSchema):
    """POST /stations/pair — điện thoại gửi mã vừa quét."""

    code: str = ""


class StationSelfResponse(ApiSchema):
    """Điện thoại tự xem trạm của mình (GET /stations/me) — chỉ những gì màn trạm cần hiện."""

    id: str
    direction: str
    label: str
    status: str
    event_code: str
    event_name: str
    ends_at: UtcDateTime
    session_status: str
    # Chế độ chống giả mạo của CỬA trạm này (BR-74, BR-77): PASSIVE | ACTION | OFF — màn điện thoại báo bằng chữ.
    liveness_mode: str = "PASSIVE"


class StationPairResponse(ApiSchema):
    """Mã trạm trả DUY NHẤT một lần. Điện thoại giữ trong bộ nhớ, gửi lại ở header X-Station-Token."""

    station_token: str
    station: StationSelfResponse


StationResponse.model_rebuild()
