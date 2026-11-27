"""Đăng ký qua link / QR bằng MỘT biểu mẫu chung (docs/05 v0.3) — điền đúng biểu mẫu là xong, không mã email.

Bỏ mã email nghĩa là không ai chứng minh được người điền đúng là chủ email. Hệ thống bù bằng 3 nguyên tắc,
quyết định cách viết của file này:

1. Email trùng TÀI KHOẢN TRƯỜNG (v0.3, 31/10/2026): ghi đăng ký vào đúng tài khoản đó, nhưng chỉ khi HỌ TÊN gõ
   vào khớp tài khoản (không phân biệt hoa thường, khoảng trắng). KHÔNG cấp phiên, KHÔNG sửa thông tin tài khoản
   — biết email của bạn khác thì cùng lắm đăng ký hộ, không vào được tài khoản; check-in vẫn xác định bằng
   khuôn mặt. Quản trị viên, tài khoản khóa -> từ chối.
2. Chỉ lần TẠO tài khoản khách mới được cấp phiên (để gửi ảnh ngay). Email khách đã có từ trước thì vẫn ghi
   đăng ký nhưng KHÔNG cấp phiên — gõ email của khách khác không chiếm được tài khoản người đó.
3. Ảnh khuôn mặt của khách luôn "Chờ xác minh" (xem face_profile_service): người quản lý đối chiếu giấy tờ ở
   lần check-in đầu (BR-36) — đây là chỗ thay cho mã email trong việc chặn "gửi mặt mình dưới tên người khác".

Ghi đăng ký dùng lại `event_registration_service.register_event` để mọi điều kiện (BR-07, khóa dòng sự kiện khi
đếm chỗ, bản ghi ABSENT nếu phiên đang chạy) chỉ nằm ở MỘT chỗ.
"""

import secrets
import threading
import time
import unicodedata
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime
from typing import Deque, Dict

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import BusinessRuleException, NotFoundException
from app.core.security import hash_password
from app.core.time import utcnow
from app.models.event import AUDIENCE_INTERNAL, EVENT_STATUS_ONGOING, EVENT_STATUS_PUBLISHED, Event
from app.models.registration import Registration
from app.models.user import ROLE_ADMIN, ROLE_PARTICIPANT, User
from app.schemas.guest_registration import GuestRegistrationCreate
from app.services.auth_service import find_by_email
from app.services.event_registration_service import register_event
from app.services.event_service import get_event_status

TEN_KHONG_KHOP = "Họ tên không khớp với tài khoản trường của email này."
# Quản trị viên / tài khoản bị khóa: một câu chung — không xác nhận email đó là admin hay đang bị khóa.
KHONG_DANG_KY_DUOC = "Email này không đăng ký được qua biểu mẫu — liên hệ ban tổ chức."
NOI_BO_CHI_TAI_KHOAN_TRUONG = (
    "Sự kiện nội bộ trường: chỉ nhận tài khoản trường cấp — điền đúng họ tên và email trường của bạn."
)

# Giới hạn theo IP giữ trong bộ nhớ tiến trình: đủ cho một máy chủ demo, mất khi khởi động lại là chấp nhận
# được (chỉ để chặn tạo tài khoản rác hàng loạt, không phải dữ liệu nghiệp vụ).
_luot_theo_ip: Dict[str, Deque[float]] = defaultdict(deque)
_khoa_ip = threading.Lock()


@dataclass(frozen=True)
class KetQuaDangKyKhach:
    da_dang_ky_tu_truoc: bool
    event_id: str
    registered_at: datetime
    tao_tai_khoan: bool
    dang_nhap: bool
    user: User
    # Email trùng tài khoản trường: đăng ký ghi vào tài khoản đó (không cấp phiên).
    tai_khoan_truong: bool = False


def _kiem_gioi_han_ip(client_ip: str) -> None:
    cua_so = settings.GUEST_REGISTRATION_IP_WINDOW_MINUTES * 60
    bay_gio = time.monotonic()
    with _khoa_ip:
        luot = _luot_theo_ip[client_ip]
        while luot and bay_gio - luot[0] > cua_so:
            luot.popleft()
        if len(luot) >= settings.GUEST_REGISTRATION_IP_LIMIT:
            raise BusinessRuleException("Bạn gửi quá nhiều lượt đăng ký. Vui lòng thử lại sau ít phút.")
        luot.append(bay_gio)


def xoa_gioi_han_ip() -> None:
    """Chỉ dùng trong test: mỗi ca bắt đầu với bộ đếm sạch."""
    with _khoa_ip:
        _luot_theo_ip.clear()


def _su_kien_nhan_khach(db: Session, event_id: str) -> Event:
    """Đã công bố, chưa kết thúc, chưa quá hạn (BR-37, BR-07). Nội bộ trường xét theo tài khoản ở `dang_ky_khach`."""
    now = utcnow()
    event = db.query(Event).filter(Event.id == event_id).first()
    if event is None or event.published_at is None:
        raise NotFoundException("Không tìm thấy sự kiện.")
    if get_event_status(event, now) not in (EVENT_STATUS_PUBLISHED, EVENT_STATUS_ONGOING):
        raise BusinessRuleException("Sự kiện không còn nhận đăng ký.")
    if now > event.registration_deadline:
        raise BusinessRuleException("Đã quá hạn đăng ký.")
    return event


def _chuan_hoa_ten(ten: str) -> str:
    """So họ tên không phân biệt hoa thường / khoảng trắng thừa; GIỮ dấu (Hà ≠ Hạ)."""
    return " ".join(unicodedata.normalize("NFC", ten).casefold().split())


def _da_dang_ky(db: Session, event_id: str, user: User) -> Registration | None:
    return (
        db.query(Registration)
        .filter(Registration.event_id == event_id, Registration.participant_id == user.id)
        .first()
    )


def _tai_khoan_khach(data: GuestRegistrationCreate) -> User:
    """Tài khoản khách: người tham gia, CHƯA xác nhận email, CHƯA có mật khẩu."""
    return User(
        email=data.email,
        full_name=data.full_name,
        # Chuỗi băm của một bí mật ngẫu nhiên không ai giữ: đăng nhập bằng mật khẩu luôn sai cho tới khi tự đặt.
        hashed_password=hash_password(secrets.token_urlsafe(32)),
        has_password=False,
        is_guest=True,
        roles=[ROLE_PARTICIPANT],
        organization=data.organization,
        student_code=None,  # Khách không có MSSV — đăng nhập (nếu đặt mật khẩu) bằng email.
        phone=data.phone,
        email_verified=False,
        is_active=True,
        must_change_password=False,
        token_version=1,
    )


def dang_ky_khach(db: Session, event_id: str, data: GuestRegistrationCreate, client_ip: str) -> KetQuaDangKyKhach:
    """Ghi đăng ký ngay khi gửi biểu mẫu. Email trùng tài khoản trường -> ghi vào tài khoản đó; email mới ->
    tạo tài khoản khách (sự kiện công khai)."""
    event = _su_kien_nhan_khach(db, event_id)
    # Đếm lượt NGAY ĐẦU, trước mọi bước so email / họ tên: không thì dò thử email + họ tên không bị giới hạn.
    _kiem_gioi_han_ip(client_ip)

    user = find_by_email(db, data.email)
    if user is not None and not user.is_guest:
        # Nguyên tắc 1: tài khoản trường — họ tên phải khớp; không cấp phiên, không sửa tài khoản.
        if ROLE_ADMIN in user.roles or not user.is_active:
            raise BusinessRuleException(KHONG_DANG_KY_DUOC, details={"email": KHONG_DANG_KY_DUOC})
        if _chuan_hoa_ten(data.full_name) != _chuan_hoa_ten(user.full_name):
            raise BusinessRuleException(TEN_KHONG_KHOP, details={"fullName": TEN_KHONG_KHOP})
        da_co = _da_dang_ky(db, event.id, user)
        if da_co is not None:
            # Lượt ALREADY_REGISTERED không đổi đồng ý: người ngoài gõ email của người khác là bật được đồng ý hộ mà không cần đăng nhập (BR-56).
            return KetQuaDangKyKhach(True, event.id, da_co.registered_at, False, False, user, True)
        # register_event giữ mọi điều kiện (nội bộ trường BR-06, hết chỗ BR-07…) ở MỘT chỗ.
        dang_ky = register_event(db, user, event.id, contact_consent=data.contact_consent, form_answers=data.form_answers)
        return KetQuaDangKyKhach(False, event.id, dang_ky.registered_at, False, False, user, True)

    # Sự kiện nội bộ: chỉ tài khoản trường — không tạo tài khoản khách, khách cũ cũng không vào được.
    if event.audience == AUDIENCE_INTERNAL:
        raise BusinessRuleException(NOI_BO_CHI_TAI_KHOAN_TRUONG, details={"email": NOI_BO_CHI_TAI_KHOAN_TRUONG})
    if user is not None and not user.is_active:
        raise BusinessRuleException(KHONG_DANG_KY_DUOC, details={"email": KHONG_DANG_KY_DUOC})

    tao_tai_khoan = user is None
    if user is None:
        user = _tai_khoan_khach(data)
        db.add(user)
        db.flush()
    else:
        da_co = _da_dang_ky(db, event.id, user)
        if da_co is not None:
            # Lượt ALREADY_REGISTERED không đổi đồng ý: người ngoài gõ email của người khác là bật được đồng ý hộ mà không cần đăng nhập (BR-56).
            return KetQuaDangKyKhach(True, event.id, da_co.registered_at, False, False, user)

    # register_event tự commit (cả tài khoản khách mới) — hoặc ném lỗi (hết chỗ…) và KHÔNG commit gì:
    # không để lại tài khoản khách rỗng không có đăng ký.
    dang_ky = register_event(db, user, event.id, contact_consent=data.contact_consent, form_answers=data.form_answers)
    db.refresh(user)
    # Nguyên tắc 2: chỉ tài khoản vừa tạo mới được cấp phiên.
    return KetQuaDangKyKhach(False, event.id, dang_ky.registered_at, tao_tai_khoan, tao_tai_khoan, user)
