"""Module gửi email xác nhận.

- `ConsoleMailer`: khi phát triển, GHI LOG mã xác nhận để người làm đọc từ cửa sổ chạy server.
  Chỉ dùng `logger` (không `print`): `logging` tự nuốt lỗi khi in, còn `print` chữ Việt / emoji
  ra đầu ra đã chuyển hướng trên Windows (bảng mã cp1252) sẽ ném UnicodeEncodeError và làm sập request.
  Dòng chứa mã chỉ gồm ký tự ASCII để luôn in được.
- `MockMailer`: khi test, lưu mã trong bộ nhớ.

Chọn mailer theo cấu hình `MAILER_BACKEND` (xem config). `ConsoleMailer` bị CHẶN khi
ENVIRONMENT=production — mã xác nhận của người dùng thật không bao giờ được nằm trong log.

Route lấy mailer qua dependency `get_mailer`; test thay bằng `app.dependency_overrides[get_mailer]`.
"""

import logging
from functools import lru_cache
from typing import Dict, List, Optional, Protocol

from app.core.config import settings

logger = logging.getLogger("app.mailer")


class Mailer(Protocol):
    """Giao diện gửi thư chuẩn."""

    def send_verification_code(self, email: str, code: str) -> None:
        """Gửi mã xác nhận tới email người nhận. Lỗi gửi thư được phép ném ra — nơi gọi tự xử lý."""
        ...


class ConsoleMailer:
    """Mailer khi phát triển: ghi mã xác nhận vào log (KHÔNG gửi thư thật)."""

    def send_verification_code(self, email: str, code: str) -> None:
        logger.warning("[DEV MAIL] Verification code for %s: %s", email.strip().lower(), code)


class MockMailer:
    """Mailer dùng trong kiểm thử tự động (pytest): lưu mã vào bộ nhớ."""

    def __init__(self) -> None:
        self.sent_codes: Dict[str, List[str]] = {}

    def send_verification_code(self, email: str, code: str) -> None:
        self.sent_codes.setdefault(email.strip().lower(), []).append(code)

    def get_last_code(self, email: str) -> Optional[str]:
        """Lấy mã xác nhận mới nhất đã gửi cho email."""
        codes = self.sent_codes.get(email.strip().lower(), [])
        return codes[-1] if codes else None

    def clear(self) -> None:
        self.sent_codes.clear()


@lru_cache
def _mailer_theo_cau_hinh() -> Mailer:
    if settings.MAILER_BACKEND == "console":
        return ConsoleMailer()
    raise RuntimeError(f"MAILER_BACKEND '{settings.MAILER_BACKEND}' chưa được hỗ trợ.")


def get_mailer() -> Mailer:
    """Dependency của FastAPI: mailer theo cấu hình. Test ghi đè qua `dependency_overrides`."""
    return _mailer_theo_cau_hinh()
