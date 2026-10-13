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


class ApiSchema(BaseModel):
    """Schema cơ sở: JSON camelCase, đọc được từ đối tượng ORM (`from_attributes`)."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        validate_by_name=True,
        validate_by_alias=True,
        serialize_by_alias=True,
        from_attributes=True,
    )
