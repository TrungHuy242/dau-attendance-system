"""Bộ xử lý phân trang và sắp xếp an toàn dùng chung."""

from typing import Any, Dict, List, Optional, Tuple

from fastapi import Query
from sqlalchemy import Select, UnaryExpression, func, select
from sqlalchemy.orm import Session

from app.core.errors import ValidationException


class PaginationParams:
    """Dependency nhận và xác thực các tham số phân trang cơ bản."""

    def __init__(
        self,
        page: int = Query(1, description="Số trang (bắt đầu từ 1)"),
        page_size: int = Query(20, alias="pageSize", description="Số phần tử mỗi trang (1-200)"),
        search: Optional[str] = Query(None, description="Từ khóa tìm kiếm"),
        sort: Optional[str] = Query(None, description="Định dạng: tênTrường:asc hoặc tênTrường:desc"),
    ):
        details = {}
        if page < 1:
            details["page"] = "Số trang phải lớn hơn hoặc bằng 1"
        if page_size < 1 or page_size > 200:
            details["pageSize"] = "Số phần tử mỗi trang phải từ 1 đến 200"

        if details:
            raise ValidationException(
                message="Tham số phân trang không hợp lệ.",
                details=details,
            )

        self.page = page
        self.page_size = page_size
        self.search = search.strip() if search and search.strip() else None
        self.sort = sort.strip() if sort and sort.strip() else None


def like_pattern(search: str) -> str:
    """Mẫu `ILIKE '%...%'` an toàn: thoát `\\`, `%`, `_` trong từ khóa để chúng khớp đúng nghĩa đen.

    Dùng kèm `.ilike(like_pattern(s), escape="\\")`. Không thoát thì tìm "%" ra toàn bộ bảng.
    """
    thoat = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{thoat}%"


LIKE_ESCAPE = "\\"


def parse_sort(
    sort_str: Optional[str],
    allowed_fields: Dict[str, Any],
    default_order: Optional[List[UnaryExpression]] = None,
    tie_breaker: Any = None,
) -> List[UnaryExpression]:
    """Phân tích chuỗi `sort` (dạng field:asc hoặc field:desc) dựa trên danh sách trường cho phép.
    
    - allowed_fields: ánh xạ tên trường (camelCase) sang cột SQLAlchemy tương ứng.
      Ví dụ: {"fullName": User.full_name, "createdAt": User.created_at}
    - Nếu người dùng truyền trường lạ hoặc sai cú pháp -> ném ValidationException (400).
    - Không bao giờ ghép trực tiếp giá trị của người dùng vào SQL.
    - `tie_breaker`: cột DUY NHẤT (thường là khóa chính) luôn được thêm vào cuối. Không có nó,
      các dòng trùng giá trị sắp xếp (vd. cùng họ tên) không có thứ tự cố định giữa các trang:
      phân trang sẽ lặp dòng và mất dòng.
    """
    them = [tie_breaker.asc()] if tie_breaker is not None else []
    if not sort_str:
        return (list(default_order) if default_order is not None else []) + them

    parts = sort_str.split(":")
    if len(parts) != 2:
        raise ValidationException(
            message="Định dạng sắp xếp không hợp lệ. Sử dụng định dạng: tênTrường:asc hoặc tênTrường:desc.",
            details={"sort": "Định dạng sắp xếp không hợp lệ (tênTrường:asc|desc)"},
        )

    field_name, direction = parts[0].strip(), parts[1].strip().lower()

    if field_name not in allowed_fields:
        allowed_list = ", ".join(allowed_fields.keys())
        raise ValidationException(
            message=f"Trường sắp xếp '{field_name}' không được hỗ trợ.",
            details={"sort": f"Chỉ cho phép sắp xếp theo các trường: {allowed_list}"},
        )

    if direction not in ("asc", "desc"):
        raise ValidationException(
            message="Chiều sắp xếp phải là 'asc' hoặc 'desc'.",
            details={"sort": "Chiều sắp xếp không hợp lệ"},
        )

    column = allowed_fields[field_name]
    order_clause = column.asc() if direction == "asc" else column.desc()
    return [order_clause] + them


def paginate(
    db: Session,
    query: Select,
    page: int,
    page_size: int,
) -> Tuple[List[Any], int]:
    """Thực hiện đếm tổng số bản ghi và phân trang (LIMIT/OFFSET) ngay trên database."""
    # Đếm tổng số bản ghi phù hợp điều kiện lọc
    count_query = select(func.count()).select_from(query.subquery())
    total = db.scalar(count_query) or 0

    # Lấy dữ liệu theo trang
    offset = (page - 1) * page_size
    paged_query = query.offset(offset).limit(page_size)
    items = db.scalars(paged_query).all()

    return list(items), total
