"""Router phục vụ 5 endpoint xác thực tài khoản và phiên đăng nhập.

Route chỉ: nhận dữ liệu, gọi `auth_service`, đặt / xóa cookie làm mới, trả kết quả.

LƯU Ý cookie: đặt / xóa cookie trên tham số `response` mà FastAPI truyền vào, và KHÔNG `return`
một `Response` mới — FastAPI gửi đúng cái được `return`, header đặt trên `response` sẽ bị bỏ.
Endpoint 204 vì vậy trả `None` và khai mã 204 ở decorator.
"""

from typing import Optional

from fastapi import APIRouter, Cookie, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.errors import UnauthorizedException
from app.core.mailer import Mailer, get_mailer
from app.core.security import REFRESH_COOKIE_NAME, delete_refresh_cookie, set_refresh_cookie
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import (
    AuthResponse,
    ChangePasswordRequest,
    LoginRequest,
    RegisterRequest,
    SetPasswordRequest,
    UserResponse,
    VerifyEmailRequest,
)
from app.services import auth_service, registration_service


router = APIRouter(prefix="/auth", tags=["Auth"])


def _phien_moi(user: User, response: Response) -> AuthResponse:
    """Cấp token mới, đặt cookie làm mới mới, trả `{ accessToken, user }`."""
    tokens = auth_service.issue_tokens(user)
    set_refresh_cookie(response, tokens.refresh_token)
    return AuthResponse(access_token=tokens.access_token, user=UserResponse.model_validate(user))


@router.post("/login", response_model=AuthResponse, summary="Đăng nhập tài khoản")
def login(data: LoginRequest, response: Response, db: Session = Depends(get_db)) -> AuthResponse:
    """Đăng nhập bằng email và mật khẩu. Trả về access token và đặt cookie làm mới."""
    user = auth_service.authenticate(db, data.email, data.password)
    return _phien_moi(user, response)


@router.post("/refresh", response_model=AuthResponse, summary="Làm mới phiên làm việc")
def refresh_session(
    response: Response,
    db: Session = Depends(get_db),
    refresh_token: Optional[str] = Cookie(default=None, alias=REFRESH_COOKIE_NAME),
) -> AuthResponse:
    """Đọc cookie làm mới, cấp access token mới kèm cookie mới. Cookie hỏng thì xóa luôn."""
    try:
        user = auth_service.user_from_refresh_token(db, refresh_token)
    except UnauthorizedException as exc:
        # Lỗi đi qua exception handler (phản hồi mới) nên phải gắn lệnh xóa cookie vào chính lỗi đó.
        exc.headers = {"Set-Cookie": _xoa_cookie_header()}
        raise
    return _phien_moi(user, response)


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Đăng xuất",
)
def logout(response: Response) -> None:
    """Xóa cookie làm mới. Luôn trả 204 kể cả khi phiên đã hết. Không tăng phiên bản token:
    đăng xuất một máy không được đá văng các máy khác."""
    delete_refresh_cookie(response)


@router.get("/me", response_model=UserResponse, summary="Lấy thông tin người dùng đang đăng nhập")
def get_me(current_user: User = Depends(get_current_user)) -> UserResponse:
    """Trả thông tin người dùng đang gọi API (vẫn cho phép khi đang dùng mật khẩu tạm)."""
    return UserResponse.model_validate(current_user)


@router.post(
    "/change-password",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Đổi mật khẩu",
)
def change_password(
    data: ChangePasswordRequest,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Đổi mật khẩu; mọi phiên cũ chết ngay (phiên bản token tăng), cookie làm mới bị xóa."""
    auth_service.change_password(db, current_user, data.current_password, data.new_password, data.confirm_password)
    delete_refresh_cookie(response)


@router.post("/set-password", response_model=UserResponse, summary="Đặt mật khẩu lần đầu")
def set_password(
    data: SetPasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Tài khoản tạo qua link / QR đặt mật khẩu lần đầu (BR-40). Phiên hiện tại giữ nguyên."""
    user = auth_service.set_password(db, current_user, data.new_password, data.confirm_password)
    return UserResponse.model_validate(user)


def _xoa_cookie_header() -> str:
    """Header Set-Cookie xóa cookie làm mới — dùng khi phản hồi là một lỗi (không có `response`)."""
    tam = Response()
    delete_refresh_cookie(tam)
    return tam.headers["set-cookie"]

@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=AuthResponse,
    summary="Đăng ký tài khoản mới",
)
def register(
    data: RegisterRequest,
    response: Response,
    db: Session = Depends(get_db),
    mailer: Mailer = Depends(get_mailer),
) -> AuthResponse:
    """Khách tự tạo tài khoản: luôn mang vai trò PARTICIPANT, tự suy MSSV, đăng nhập luôn và cấp mã xác nhận email."""
    user = registration_service.register(db, data, mailer)
    return _phien_moi(user, response)


@router.post(
    "/verify-email/send",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Gửi lại mã xác nhận email",
)
def send_verification_code(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    mailer: Mailer = Depends(get_mailer),
) -> None:
    """Gửi lại mã xác nhận email. Kiểm tra cooldown 60 giây và chặn nếu đã xác nhận."""
    registration_service.resend_verification_code(db, current_user, mailer)


@router.post(
    "/verify-email",
    response_model=UserResponse,
    summary="Xác nhận mã email",
)
def verify_email(
    data: VerifyEmailRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Nhập mã 6 số để xác nhận email. Đúng mã cập nhật emailVerified = True."""
    user = registration_service.verify_email(db, current_user, data.code)
    return UserResponse.model_validate(user)
