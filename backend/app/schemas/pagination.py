"""Schema phân trang dùng chung cho mọi endpoint danh sách."""

from typing import Generic, List, TypeVar

from app.schemas.base import ApiSchema

T = TypeVar("T")


class PaginatedResponse(ApiSchema, Generic[T]):
    """Định dạng phản hồi danh sách có phân trang chuẩn:
    { "items": [...], "total": 100, "page": 1, "pageSize": 20 }
    """

    items: List[T]
    total: int
    page: int
    page_size: int
