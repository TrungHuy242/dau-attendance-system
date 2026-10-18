"""Module định nghĩa các lỗi ứng dụng và bắt lỗi tập trung (Centralized Error Handlers).

Mọi phản hồi lỗi (kể cả 404, lỗi kiểm tra dữ liệu hay 500) đều có định dạng:
{
    "code": "<một trong 9 mã của ErrorCode>",
    "message": "Nội dung thông báo tiếng Việt",
    "details": {"tênTrường": "lời nhắn tiếng Việt"}   # có thể rỗng
}

Frontend kiểm `code` bằng đúng danh sách 9 mã (frontend/src/shared/constants/errors.ts,
`apiErrorSchema` dùng z.enum) — mã nằm ngoài danh sách làm frontend không đọc được lỗi.
"""

import logging
from enum import StrEnum
from typing import Any, Dict, Mapping, Optional

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("app.errors")


class ErrorCode(StrEnum):
    """9 mã lỗi khớp backend <-> frontend (CLAUDE.md mục 5, file 04 mục 7)."""

    VALIDATION_ERROR = "VALIDATION_ERROR"
    UNAUTHORIZED = "UNAUTHORIZED"
    FORBIDDEN = "FORBIDDEN"
    PASSWORD_CHANGE_REQUIRED = "PASSWORD_CHANGE_REQUIRED"
    NOT_FOUND = "NOT_FOUND"
    CONFLICT = "CONFLICT"
    SESSION_CLOSED = "SESSION_CLOSED"
    BUSINESS_RULE_VIOLATION = "BUSINESS_RULE_VIOLATION"
    INTERNAL_ERROR = "INTERNAL_ERROR"


# Mã HTTP của từng mã lỗi — đúng bảng frontend đang dùng (frontend/src/mocks/utils.ts).
HTTP_STATUS: Mapping[ErrorCode, int] = {
    ErrorCode.VALIDATION_ERROR: status.HTTP_400_BAD_REQUEST,
    ErrorCode.UNAUTHORIZED: status.HTTP_401_UNAUTHORIZED,
    ErrorCode.FORBIDDEN: status.HTTP_403_FORBIDDEN,
    ErrorCode.PASSWORD_CHANGE_REQUIRED: status.HTTP_403_FORBIDDEN,
    ErrorCode.NOT_FOUND: status.HTTP_404_NOT_FOUND,
    ErrorCode.CONFLICT: status.HTTP_409_CONFLICT,
    ErrorCode.SESSION_CLOSED: status.HTTP_409_CONFLICT,
    # Ghi số trực tiếp: tên hằng 422 đã đổi giữa các bản Starlette (UNPROCESSABLE_ENTITY -> _CONTENT).
    ErrorCode.BUSINESS_RULE_VIOLATION: 422,
    ErrorCode.INTERNAL_ERROR: status.HTTP_500_INTERNAL_SERVER_ERROR,
}


def error_body(code: ErrorCode, message: str, details: Optional[Dict[str, str]] = None) -> Dict[str, Any]:
    """Thân JSON của mọi phản hồi lỗi."""
    return {"code": code.value, "message": message, "details": details or {}}


class AppException(Exception):
    """Lớp ngoại lệ cơ sở cho toàn bộ lỗi nghiệp vụ. Mã HTTP suy ra từ `code`, không tự đặt."""

    code: ErrorCode = ErrorCode.INTERNAL_ERROR
    default_message: str = "Hệ thống gặp sự cố không mong muốn. Vui lòng thử lại sau."

    def __init__(
        self,
        message: Optional[str] = None,
        details: Optional[Dict[str, str]] = None,
        headers: Optional[Dict[str, str]] = None,
    ):
        self.message = message or self.default_message
        self.details = details or {}
        # Header gắn kèm phản hồi lỗi (vd. Set-Cookie xóa cookie làm mới khi refresh thất bại).
        self.headers = headers
        super().__init__(self.message)

    @property
    def status_code(self) -> int:
        return HTTP_STATUS[self.code]


class ValidationException(AppException):
    """400 — service tự phát hiện dữ liệu sai (vd. email đã tồn tại), kèm `details` theo trường."""

    code = ErrorCode.VALIDATION_ERROR
    default_message = "Dữ liệu gửi lên chưa hợp lệ. Vui lòng kiểm tra lại."


class UnauthorizedException(AppException):
    code = ErrorCode.UNAUTHORIZED
    default_message = "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."


class ForbiddenException(AppException):
    code = ErrorCode.FORBIDDEN
    default_message = "Bạn không có quyền thực hiện thao tác này."


class PasswordChangeRequiredException(AppException):
    """403 — đang dùng mật khẩu tạm, phải đổi mật khẩu trước (dùng ở chức năng 2)."""

    code = ErrorCode.PASSWORD_CHANGE_REQUIRED
    default_message = "Bạn đang dùng mật khẩu tạm. Hãy đổi mật khẩu trước khi tiếp tục."


class NotFoundException(AppException):
    code = ErrorCode.NOT_FOUND
    default_message = "Không tìm thấy dữ liệu yêu cầu."


class ConflictException(AppException):
    code = ErrorCode.CONFLICT
    default_message = "Thao tác xung đột với dữ liệu hiện tại."


class SessionClosedException(AppException):
    """409 — phiên check-in đã đóng (dùng ở chức năng 7)."""

    code = ErrorCode.SESSION_CLOSED
    default_message = "Phiên check-in đã đóng, không thay đổi được nữa."


class BusinessRuleException(AppException):
    """422 — vi phạm quy tắc nghiệp vụ (BR-xx)."""

    code = ErrorCode.BUSINESS_RULE_VIOLATION
    default_message = "Thao tác vi phạm quy tắc nghiệp vụ."


class InternalServerException(AppException):
    """500 — sự cố máy chủ hoặc thiếu tài nguyên cài đặt."""

    code = ErrorCode.INTERNAL_ERROR
    default_message = "Hệ thống gặp sự cố không mong muốn. Vui lòng thử lại sau."


# ---------------------------------------------------------------------------
# Lời nhắn tiếng Việt cho lỗi kiểm tra dữ liệu — frontend hiện NGUYÊN VĂN dưới từng ô nhập.
# ---------------------------------------------------------------------------

_LOI_THEO_LOAI: Mapping[str, str] = {
    "missing": "Bắt buộc nhập.",
    "string_type": "Phải là chuỗi ký tự.",
    "string_too_short": "Tối thiểu {min_length} ký tự.",
    "string_too_long": "Tối đa {max_length} ký tự.",
    "string_pattern_mismatch": "Sai định dạng.",
    "int_type": "Phải là số nguyên.",
    "int_parsing": "Phải là số nguyên.",
    "int_from_float": "Phải là số nguyên.",
    "float_type": "Phải là số.",
    "float_parsing": "Phải là số.",
    "bool_type": "Phải là đúng hoặc sai.",
    "bool_parsing": "Phải là đúng hoặc sai.",
    "greater_than": "Phải lớn hơn {gt}.",
    "greater_than_equal": "Phải lớn hơn hoặc bằng {ge}.",
    "less_than": "Phải nhỏ hơn {lt}.",
    "less_than_equal": "Phải nhỏ hơn hoặc bằng {le}.",
    "too_short": "Cần ít nhất {min_length} phần tử.",
    "too_long": "Tối đa {max_length} phần tử.",
    "enum": "Giá trị không nằm trong danh sách cho phép.",
    "literal_error": "Giá trị không nằm trong danh sách cho phép.",
    "datetime_type": "Sai định dạng ngày giờ.",
    "datetime_parsing": "Sai định dạng ngày giờ.",
    "datetime_from_date_parsing": "Sai định dạng ngày giờ.",
    "date_parsing": "Sai định dạng ngày.",
    "uuid_parsing": "Sai định dạng mã định danh.",
    "json_invalid": "Dữ liệu gửi lên không phải JSON hợp lệ.",
    "model_attributes_type": "Sai kiểu dữ liệu.",
    "dict_type": "Sai kiểu dữ liệu.",
    "list_type": "Phải là danh sách.",
    "extra_forbidden": "Trường này không được phép gửi lên.",
}
_LOI_CHUNG = "Giá trị không hợp lệ."
_VI_TRI_BO_QUA = {"body", "query", "path", "header", "cookie"}


def _loi_tieng_viet(err: Mapping[str, Any]) -> str:
    """Đổi một lỗi của Pydantic sang câu tiếng Việt. Lỗi tự viết (ValueError) giữ nguyên câu của mình."""
    loai = str(err.get("type", ""))
    ctx = err.get("ctx") or {}
    if loai == "value_error" and isinstance(ctx.get("error"), ValueError):
        # Validator tự viết ném ValueError("câu tiếng Việt") -> dùng đúng câu đó.
        cau = str(ctx["error"])
        return cau if cau else _LOI_CHUNG
    mau = _LOI_THEO_LOAI.get(loai)
    if mau is None:
        return _LOI_CHUNG
    try:
        return mau.format(**ctx)
    except (KeyError, IndexError):
        return _LOI_CHUNG


# ---------------------------------------------------------------------------
# Handlers bắt và chuẩn hóa định dạng lỗi trả về cho client
# ---------------------------------------------------------------------------

async def app_exception_handler(_: Request, exc: Exception) -> JSONResponse:
    """Bắt các lỗi nghiệp vụ do code chủ động ném ra."""
    assert isinstance(exc, AppException)
    return JSONResponse(
        status_code=exc.status_code,
        content=error_body(exc.code, exc.message, exc.details),
        headers=exc.headers,
    )


async def validation_exception_handler(_: Request, exc: Exception) -> JSONResponse:
    """Lỗi kiểm tra dữ liệu đầu vào -> 400 VALIDATION_ERROR, `details` theo từng trường (tiếng Việt)."""
    assert isinstance(exc, RequestValidationError)
    details: Dict[str, str] = {}
    for err in exc.errors():
        vi_tri = [str(x) for x in err.get("loc", []) if str(x) not in _VI_TRI_BO_QUA]
        truong = ".".join(vi_tri) if vi_tri else "general"
        # Một trường nhiều lỗi thì giữ lỗi đầu tiên — frontend chỉ hiện một dòng dưới ô nhập.
        details.setdefault(truong, _loi_tieng_viet(err))
    return JSONResponse(
        status_code=HTTP_STATUS[ErrorCode.VALIDATION_ERROR],
        content=error_body(ErrorCode.VALIDATION_ERROR, ValidationException.default_message, details),
    )


# Lỗi HTTP của framework (đường dẫn không tồn tại, sai phương thức...) -> chỉ dùng mã trong ErrorCode.
_MA_THEO_HTTP: Mapping[int, tuple[ErrorCode, str]] = {
    401: (ErrorCode.UNAUTHORIZED, UnauthorizedException.default_message),
    403: (ErrorCode.FORBIDDEN, ForbiddenException.default_message),
    404: (ErrorCode.NOT_FOUND, "Không tìm thấy đường dẫn hoặc tài nguyên yêu cầu."),
    405: (ErrorCode.VALIDATION_ERROR, "Đường dẫn này không hỗ trợ phương thức đã gửi."),
}


async def http_exception_handler(_: Request, exc: Exception) -> JSONResponse:
    """Bắt lỗi HTTP của framework. Giữ mã HTTP gốc, nhưng `code` luôn thuộc 9 mã và câu luôn tiếng Việt.

    - 401 / 403 / 404 -> mã tương ứng.
    - 4xx khác (405 sai phương thức, 413 quá lớn...) -> VALIDATION_ERROR: lỗi do yêu cầu gửi lên.
    - 5xx -> INTERNAL_ERROR.
    Câu tiếng Anh mặc định của Starlette ("Not Found", "Method Not Allowed") không được lộ ra.
    """
    assert isinstance(exc, StarletteHTTPException)
    if exc.status_code in _MA_THEO_HTTP:
        code, message = _MA_THEO_HTTP[exc.status_code]
    elif exc.status_code >= 500:
        code, message = ErrorCode.INTERNAL_ERROR, AppException.default_message
    else:
        code, message = ErrorCode.VALIDATION_ERROR, "Yêu cầu gửi lên không hợp lệ."
    return JSONResponse(status_code=exc.status_code, content=error_body(code, message), headers=exc.headers)


async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Mọi ngoại lệ bất ngờ -> 500. Chi tiết (kèm stack trace) CHỈ ghi vào log, không gửi ra ngoài."""
    logger.error("Lỗi không mong muốn khi xử lý %s %s", request.method, request.url.path, exc_info=exc)
    return JSONResponse(
        status_code=HTTP_STATUS[ErrorCode.INTERNAL_ERROR],
        content=error_body(ErrorCode.INTERNAL_ERROR, AppException.default_message),
    )


def register_error_handlers(app: FastAPI) -> None:
    """Đăng ký toàn bộ error handlers vào ứng dụng FastAPI."""
    app.add_exception_handler(AppException, app_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)
    app.add_exception_handler(Exception, unhandled_exception_handler)
