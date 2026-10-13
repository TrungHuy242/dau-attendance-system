"""Module bảo mật: băm mật khẩu bằng Argon2, sinh và kiểm tra JWT token, quản lý cookie."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Response

from app.core.config import settings

# Bộ băm mật khẩu Argon2
ph = PasswordHasher()

# Chuỗi băm giả để chống tấn công phân tích độ trễ (timing attack) khi email không tồn tại
_DUMMY_HASH = ph.hash("phong_chong_timing_attack_email_khong_ton_tai")

# Cấu hình Cookie cho Refresh Token
REFRESH_COOKIE_NAME = "refresh_token"
REFRESH_COOKIE_PATH = "/api/auth"


def hash_password(password: str) -> str:
    """Băm mật khẩu bằng Argon2."""
    return ph.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Kiểm tra mật khẩu thô với mật khẩu đã băm."""
    try:
        return ph.verify(hashed_password, plain_password)
    except VerifyMismatchError:
        return False
    except Exception:
        return False


def dummy_verify_password(plain_password: str) -> None:
    """Chạy phép so khớp băm giả khi email không tồn tại để đồng nhất thời gian phản hồi."""
    try:
        ph.verify(_DUMMY_HASH, plain_password)
    except Exception:
        pass


def create_access_token(user_id: str, token_version: int) -> str:
    """Sinh JWT Access Token ngắn hạn (15 phút), chứa sub và token_version."""
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload: Dict[str, Any] = {
        "sub": user_id,
        "token_version": token_version,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def create_refresh_token(user_id: str, token_version: int) -> str:
    """Sinh JWT Refresh Token dài hạn (7 ngày), chứa sub và token_version."""
    now = datetime.now(timezone.utc)
    expire = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    payload: Dict[str, Any] = {
        "sub": user_id,
        "token_version": token_version,
        "type": "refresh",
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str) -> Optional[Dict[str, Any]]:
    """Giải mã và kiểm tra chữ ký/thời hạn của JWT token."""
    try:
        return jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
    except (jwt.PyJWTError, Exception):
        return None


def set_refresh_cookie(response: Response, refresh_token: str) -> None:
    """Đặt cookie làm mới HttpOnly, SameSite=Lax, giới hạn đường dẫn /api/auth."""
    max_age = settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        samesite="lax",
        path=REFRESH_COOKIE_PATH,
        max_age=max_age,
        secure=settings.ENVIRONMENT == "production",
    )


def delete_refresh_cookie(response: Response) -> None:
    """Xóa cookie làm mới khi đăng xuất hoặc đổi mật khẩu."""
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path=REFRESH_COOKIE_PATH,
        httponly=True,
        samesite="lax",
        secure=settings.ENVIRONMENT == "production",
    )
