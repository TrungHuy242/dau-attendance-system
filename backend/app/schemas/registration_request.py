"""Schemas đăng ký sự kiện qua link / QR (docs/05, BR-37..BR-42)."""

from typing import Literal, Optional

from app.schemas.auth import ThongTinNguoiDangKy, UserResponse, VerifyEmailRequest
from app.schemas.base import ApiSchema, UtcDateTime

KET_QUA_DA_DANG_KY = "REGISTERED"
KET_QUA_DANG_KY_TU_TRUOC = "ALREADY_REGISTERED"


class RegistrationRequestCreate(ThongTinNguoiDangKy):
    """Biểu mẫu đăng ký: họ tên, email, đơn vị, số điện thoại (không bắt buộc) — đúng BR-04."""


class RegistrationRequestCreated(ApiSchema):
    """Đã nhận biểu mẫu và gửi mã. Cùng một hình dạng cho mọi email (BR-42: không lộ email đã có tài khoản)."""

    request_id: str
    email_masked: str
    resend_after_seconds: int


class RegistrationRequestVerify(VerifyEmailRequest):
    """Mã 6 số người đăng ký nhận qua email."""


class RegistrationRequestResult(ApiSchema):
    """Kết quả sau khi nhập đúng mã.

    - `signed_in = True` khi tài khoản CHƯA có mật khẩu (mới tạo, hoặc tạo qua link từ trước): mã email là
      thông tin đăng nhập duy nhất của họ → trả kèm access token, route đặt cookie làm mới.
    - Tài khoản đã có mật khẩu: `signed_in = False`, không token (BR-41).
    """

    outcome: Literal["REGISTERED", "ALREADY_REGISTERED"]
    event_id: str
    registered_at: UtcDateTime
    account_created: bool
    signed_in: bool
    access_token: Optional[str] = None
    user: Optional[UserResponse] = None
