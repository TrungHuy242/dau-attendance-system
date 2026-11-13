"""Lớp schema cơ sở — MỌI schema vào / ra của API kế thừa `ApiSchema`.

Quy ước (khớp frontend, frontend/src/shared/schemas):
- Trong Python đặt tên `snake_case`; JSON gửi ra và nhận vào là `camelCase` (`full_name` <-> `fullName`).
  Nhận vào chấp nhận cả hai kiểu tên để test và code nội bộ tiện dùng.
- Thời gian dùng kiểu `UtcDateTime`: luôn quy về UTC, xuất ISO 8601 có múi giờ (`+00:00`).
"""

from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, PlainSerializer
from pydantic.alias_generators import to_camel

from app.core.time import iso_utc, to_utc

UtcDateTime = Annotated[
    datetime,
    AfterValidator(to_utc),
    PlainSerializer(iso_utc, return_type=str, when_used="json"),
]
"""Thời điểm theo UTC. Nhận vào chuỗi có hoặc không có múi giờ; xuất ra luôn có `+00:00`."""


# Độ dài tối đa của các cột chữ String(255) (họ tên, email, đơn vị, địa điểm). Schema nhận chữ của người dùng phải
# chặn ở đây, nếu không chuỗi dài lọt xuống CSDL và thành lỗi 500 thay vì báo dưới ô.
MAX_TEXT_LENGTH = 255


class ApiSchema(BaseModel):
    """Schema cơ sở: JSON camelCase, đọc được từ đối tượng ORM (`from_attributes`)."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        validate_by_name=True,
        validate_by_alias=True,
        serialize_by_alias=True,
        from_attributes=True,
    )
