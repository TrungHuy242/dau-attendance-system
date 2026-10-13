"""Module định nghĩa các lỗi ứng dụng và bắt lỗi tập trung (Centralized Error Handlers).

Đảm bảo mọi phản hồi lỗi (kể cả 404, 422 Pydantic hay 500 lỗi máy chủ) đều có định dạng:
{
    "code": "TÊN_MÃ_LỖI",
    "message": "Nội dung thông báo tiếng Việt",
    "details": {"tên_trường": "lời nhắn lỗi chi tiết"}
}
"""

from typing import Any, Dict, Optional
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


class AppException(Exception):
    """Lớp ngoại lệ cơ sở cho toàn bộ lỗi nghiệp vụ của ứng dụng."""

    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        details: Optional[Dict[str, str]] = None,
    ):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}


# Các ngoại lệ tiện ích kế thừa từ AppException
class NotFoundException(AppException):
    def __init__(self, message: str = "Không tìm thấy dữ liệu yêu cầu.", details: Optional[Dict[str, str]] = None):
        super().__init__(code="NOT_FOUND", message=message, status_code=status.HTTP_404_NOT_FOUND, details=details)


class UnauthorizedException(AppException):
    def __init__(self, message: str = "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."):
        super().__init__(code="UNAUTHORIZED", message=message, status_code=status.HTTP_401_UNAUTHORIZED)


class ForbiddenException(AppException):
    def __init__(self, message: str = "Bạn không có quyền thực hiện thao tác này."):
        super().__init__(code="FORBIDDEN", message=message, status_code=status.HTTP_403_FORBIDDEN)


class ConflictException(AppException):
    def __init__(self, message: str = "Thao tác xung đột với dữ liệu hiện tại.", details: Optional[Dict[str, str]] = None):
        super().__init__(code="CONFLICT", message=message, status_code=status.HTTP_409_CONFLICT, details=details)


class BusinessRuleException(AppException):
    def __init__(self, message: str, code: str = "BUSINESS_RULE_VIOLATION", details: Optional[Dict[str, str]] = None):
        super().__init__(code=code, message=message, status_code=status.HTTP_400_BAD_REQUEST, details=details)


# ---------------------------------------------------------------------------
# Handlers bắt và chuẩn hóa định dạng lỗi trả về cho client
# ---------------------------------------------------------------------------

async def app_exception_handler(_: Request, exc: AppException) -> JSONResponse:
    """Bắt các lỗi nghiệp vụ do code chủ động ném ra."""
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "code": exc.code,
            "message": exc.message,
            "details": exc.details,
        },
    )


async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    """Chuyển lỗi kiểm tra dữ liệu của Pydantic/FastAPI thành format chuẩn."""
    details: Dict[str, str] = {}
    for err in exc.errors():
        # Lấy tên trường bị lỗi (loại bỏ 'body', 'query'...)
        loc = [str(x) for x in err.get("loc", []) if str(x) not in ("body", "query", "path")]
        field = ".".join(loc) if loc else "general"
        msg = err.get("msg", "Dữ liệu không hợp lệ")
        details[field] = msg

    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "code": "VALIDATION_ERROR",
            "message": "Dữ liệu gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.",
            "details": details,
        },
    )


async def http_exception_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    """Bắt lỗi HTTP cơ bản như 404 (đường dẫn không tồn tại) hoặc 405 (sai method)."""
    code_map = {
        404: "NOT_FOUND",
        401: "UNAUTHORIZED",
        403: "FORBIDDEN",
        405: "METHOD_NOT_ALLOWED",
    }
    code = code_map.get(exc.status_code, "HTTP_ERROR")
    message = str(exc.detail) if exc.detail else "Yêu cầu không hợp lệ."
    if exc.status_code == 404 and exc.detail == "Not Found":
        message = "Không tìm thấy đường dẫn hoặc tài nguyên yêu cầu."

    return JSONResponse(
        status_code=exc.status_code,
        content={
            "code": code,
            "message": message,
            "details": {},
        },
    )


async def unhandled_exception_handler(_: Request, exc: Exception) -> JSONResponse:
    """Bắt mọi ngoại lệ bất ngờ (crash, lỗi code không lường trước) -> trả 500 chuẩn."""
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "code": "INTERNAL_ERROR",
            "message": "Hệ thống gặp sự cố không mong muốn. Vui lòng thử lại sau.",
            "details": {},
        },
    )


def register_error_handlers(app: FastAPI) -> None:
    """Đăng ký toàn bộ error handlers vào ứng dụng FastAPI."""
    app.add_exception_handler(AppException, app_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)
    app.add_exception_handler(Exception, unhandled_exception_handler)
