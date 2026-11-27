"""Schemas đăng ký qua link / QR bằng một biểu mẫu chung (docs/05 v0.3) — không mã email."""

from typing import Literal, Optional

from app.schemas.auth import ThongTinNguoiDangKy, UserResponse
from app.schemas.base import ApiSchema, UtcDateTime
from app.schemas.registration_form import FormAnswers

KET_QUA_DA_DANG_KY = "REGISTERED"
KET_QUA_DANG_KY_TU_TRUOC = "ALREADY_REGISTERED"


class GuestRegistrationCreate(ThongTinNguoiDangKy):
    """Biểu mẫu khách: họ tên, email, đơn vị, số điện thoại (không bắt buộc) — đúng BR-04, BR-56."""

    contact_consent: bool = False
    # Câu trả lời biểu mẫu của sự kiện (docs/09 mục 4) — máy chủ kiểm lại theo cấu hình (BR-83).
    form_answers: Optional[FormAnswers] = None


class GuestRegistrationResult(ApiSchema):
    """Kết quả đăng ký khách.

    - `signed_in = True` CHỈ khi vừa tạo tài khoản khách mới: cấp phiên để người đó gửi ảnh khuôn mặt ngay.
      Khách quay lại lần sau (email khách đã có) không được cấp phiên — gõ email của khách khác không chiếm
      được tài khoản người đó.
    """

    outcome: Literal["REGISTERED", "ALREADY_REGISTERED"]
    event_id: str
    registered_at: UtcDateTime
    account_created: bool
    signed_in: bool
    # True: email trùng tài khoản trường (họ tên khớp) -> đăng ký ghi vào tài khoản đó, KHÔNG cấp phiên.
    school_account: bool
    access_token: Optional[str] = None
    user: Optional[UserResponse] = None
