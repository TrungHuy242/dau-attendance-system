"""Dependencies xác thực danh tính người dùng và phân quyền RBAC cộng dồn."""

from typing import Callable, List, Optional
from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import ForbiddenException, PasswordChangeRequiredException, UnauthorizedException
from app.core.security import decode_token
from app.db.session import get_db
from app.models.user import User

# 4 đường dẫn được phép truy cập khi tài khoản đang ở trạng thái bắt buộc đổi mật khẩu
# Ghép từ API_PREFIX: đổi tiền tố không làm hỏng việc chặn mật khẩu tạm.
ALLOWED_PATHS_WHEN_MUST_CHANGE_PASSWORD = {
    f"{settings.API_PREFIX}/auth/{duong}" for duong in ("me", "change-password", "logout", "refresh")
}


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> User:
    """Xác thực người dùng từ Bearer token trong header Authorization.
    
    Ném lỗi 401 UNAUTHORIZED nếu:
    - Không có token hoặc sai định dạng Bearer.
    - Token sai chữ ký hoặc đã hết hạn.
    - Phiên bản token (token_version) không khớp (do đã đổi mật khẩu).
    - Người dùng không tồn tại hoặc tài khoản đã bị khóa (is_active=False).
    
    Ném lỗi 403 PASSWORD_CHANGE_REQUIRED nếu tài khoản bắt buộc đổi mật khẩu
    mà gọi vào các endpoint ngoài 4 đường dẫn được miễn trừ.
    """
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise UnauthorizedException("Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.")

    token = auth_header[7:].strip()
    payload = decode_token(token)
    if not payload or payload.get("type") != "access":
        raise UnauthorizedException("Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.")

    user_id: Optional[str] = payload.get("sub")
    token_version: Optional[int] = payload.get("token_version")
    if not user_id or token_version is None:
        raise UnauthorizedException("Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.")

    user = db.query(User).filter(User.id == user_id).first()
    if not user or not user.is_active or user.token_version != token_version:
        raise UnauthorizedException("Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.")

    # Kiểm tra quy tắc mật khẩu tạm: chỉ mở 4 đường dẫn tối thiểu
    current_path = request.url.path.rstrip("/")
    if user.must_change_password and current_path not in ALLOWED_PATHS_WHEN_MUST_CHANGE_PASSWORD:
        raise PasswordChangeRequiredException("Bạn đang dùng mật khẩu tạm. Hãy đổi mật khẩu trước khi tiếp tục.")

    return user


def require_roles(allowed_roles: List[str]) -> Callable[[User], User]:
    """Dependency kiểm tra phân quyền cộng dồn.
    
    Người dùng chỉ cần có ít nhất MỘT vai trò trong danh sách `allowed_roles` là hợp lệ.
    """
    def _role_checker(user: User = Depends(get_current_user)) -> User:
        user_roles = set(user.roles or [])
        if not any(role in user_roles for role in allowed_roles):
            raise ForbiddenException("Bạn không có quyền thực hiện thao tác này.")
        return user

    return _role_checker
