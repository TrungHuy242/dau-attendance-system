"""Module gửi email xác nhận.

- `ConsoleMailer`: khi phát triển, GHI LOG mã xác nhận để người làm đọc từ cửa sổ chạy server.
  Chỉ dùng `logger` (không `print`): `logging` tự nuốt lỗi khi in, còn `print` chữ Việt / emoji
  ra đầu ra đã chuyển hướng trên Windows (bảng mã cp1252) sẽ ném UnicodeEncodeError và làm sập request.
  Dòng chứa mã chỉ gồm ký tự ASCII để luôn in được.
- `SmtpMailer`: gửi thư THẬT qua SMTP + STARTTLS (Gmail dùng mật khẩu ứng dụng). Cần cho luồng đăng ký
  qua link / QR (docs/05): sinh viên quét QR trên điện thoại phải nhận được mã trong hộp thư của mình.
- `MockMailer`: khi test, lưu mã trong bộ nhớ.

Chọn mailer theo cấu hình `MAILER_BACKEND` (xem config). `ConsoleMailer` bị CHẶN khi
ENVIRONMENT=production — mã xác nhận của người dùng thật không bao giờ được nằm trong log.

Route lấy mailer qua dependency `get_mailer`; test thay bằng `app.dependency_overrides[get_mailer]`.
"""

import logging
import smtplib
import ssl
from email.message import EmailMessage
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


class SmtpMailer:
    """Gửi thư thật. Thư chỉ chứa mã và hạn dùng — không kèm thông tin cá nhân nào khác."""

    def __init__(
        self,
        host: str,
        port: int,
        user: str,
        password: str,
        sender: str,
        timeout: int,
        expire_minutes: int,
    ) -> None:
        self._host = host
        self._port = port
        self._user = user
        self._password = password
        self._sender = sender or user
        self._timeout = timeout
        self._expire_minutes = expire_minutes

    def tao_thu(self, email: str, code: str) -> EmailMessage:
        """Dựng thư (tách riêng để test kiểm nội dung mà không cần máy chủ thư)."""
        thu = EmailMessage()
        thu["Subject"] = f"Mã xác nhận {code} — Điểm danh sự kiện DAU"
        thu["From"] = self._sender
        thu["To"] = email.strip().lower()
        thu.set_content(
            "\n\n".join(
                [
                    f"Mã xác nhận của bạn: {code}",
                    f"Mã có hiệu lực trong {self._expire_minutes} phút. Nhập mã vào trang đăng ký để hoàn tất.",
                    "Nếu bạn không yêu cầu mã này, hãy bỏ qua thư — không có gì được ghi nhận khi chưa nhập mã.",
                    "Hệ thống điểm danh sự kiện — Trường Đại học Kiến trúc Đà Nẵng",
                ]
            )
        )
        return thu

    def send_verification_code(self, email: str, code: str) -> None:
        # Lỗi kết nối / đăng nhập SMTP được ném ra cho nơi gọi xử lý; KHÔNG ghi mã vào log.
        with smtplib.SMTP(self._host, self._port, timeout=self._timeout) as may_chu:
            may_chu.starttls(context=ssl.create_default_context())
            may_chu.login(self._user, self._password)
            may_chu.send_message(self.tao_thu(email, code))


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
    if settings.MAILER_BACKEND == "smtp":
        return SmtpMailer(
            host=settings.SMTP_HOST,
            port=settings.SMTP_PORT,
            user=settings.SMTP_USER,
            password=settings.SMTP_PASSWORD,
            sender=settings.MAIL_FROM,
            timeout=settings.SMTP_TIMEOUT_SECONDS,
            expire_minutes=settings.VERIFY_CODE_EXPIRE_MINUTES,
        )
    raise RuntimeError(f"MAILER_BACKEND '{settings.MAILER_BACKEND}' chưa được hỗ trợ.")


def get_mailer() -> Mailer:
    """Dependency của FastAPI: mailer theo cấu hình. Test ghi đè qua `dependency_overrides`."""
    return _mailer_theo_cau_hinh()
