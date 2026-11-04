"""Quy tắc nghiệp vụ của đăng nhập, làm mới phiên và đổi mật khẩu (chức năng 2).

Service KHÔNG biết gì về HTTP (cookie, header, mã HTTP): chỉ nhận dữ liệu thuần, trả đối tượng
hoặc ném lỗi trong `app.core.errors`. Đặt / xóa cookie là việc của route.
"""

import threading
import time
from dataclasses import dataclass
from typing import Dict, Optional

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.constants import MIN_PASSWORD_LENGTH
from app.core.errors import (
    BusinessRuleException,
    ConflictException,
    ForbiddenException,
    UnauthorizedException,
    ValidationException,
)
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    dummy_verify_password,
    hash_password,
    verify_password,
)
from app.core.student_code import is_student_code
from app.models.user import User


SAI_DANG_NHAP = "Tài khoản hoặc mật khẩu không đúng."
PHIEN_HET_HAN = "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."
TAI_KHOAN_KHOA = "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên."

# Giới hạn đăng nhập sai (BR-49). Đếm theo TÊN ĐĂNG NHẬP gõ vào, kể cả tên không tồn tại: đếm theo tài khoản thì tên
# có thật bị khóa còn tên bịa thì không, tức lộ tài khoản nào có trong hệ thống. Không đếm theo IP vì cả lớp dùng
# chung Wi-Fi trường. Giữ trong bộ nhớ tiến trình như giới hạn IP của biểu mẫu khách: mất khi khởi động lại, đủ cho
# một máy chủ; chạy nhiều worker thì mỗi worker đếm riêng.
_DO_DAI_TEN_TOI_DA = 255  # `identifier` không giới hạn độ dài: không để chuỗi rất dài nằm lại trong bộ nhớ


@dataclass
class _DemSai:
    so_lan: int = 0
    lan_cuoi: float = 0.0
    khoa_den: float = 0.0


_dem_sai: Dict[str, _DemSai] = {}
_khoa_dem_sai = threading.Lock()
_dong_ho = time.monotonic  # tách riêng để test tua giờ mà không đụng `time` của cả tiến trình


@dataclass(frozen=True)
class TokenPair:
    access_token: str
    refresh_token: str


def _ten_dem(identifier: str) -> str:
    return identifier.strip().lower()[:_DO_DAI_TEN_TOI_DA]


def _dang_bi_khoa(ten: str) -> bool:
    with _khoa_dem_sai:
        dem = _dem_sai.get(ten)
        return dem is not None and _dong_ho() < dem.khoa_den


def _ghi_lan_sai(ten: str) -> None:
    bay_gio = _dong_ho()
    cua_so = settings.LOGIN_LOCK_MINUTES * 60
    with _khoa_dem_sai:
        # Dọn mục đã hết hạn ngay tại đây: gõ tên bịa liên tục không làm bộ đếm phình mãi.
        for ten_cu in [t for t, d in _dem_sai.items() if bay_gio - d.lan_cuoi > cua_so and bay_gio >= d.khoa_den]:
            del _dem_sai[ten_cu]
        dem = _dem_sai.setdefault(ten, _DemSai())
        dem.so_lan += 1
        dem.lan_cuoi = bay_gio
        if dem.so_lan >= settings.LOGIN_MAX_FAILURES:
            dem.so_lan = 0
            dem.khoa_den = bay_gio + cua_so


def go_gioi_han_dang_nhap(user: User) -> None:
    """Quản trị viên cấp lại mật khẩu thì gỡ khóa luôn: đây là đường ra của người bị khóa oan."""
    with _khoa_dem_sai:
        for ten in (user.student_code, user.email):
            if ten:
                _dem_sai.pop(_ten_dem(ten), None)


def xoa_gioi_han_dang_nhap() -> None:
    """Chỉ dùng trong test: mỗi ca bắt đầu với bộ đếm sạch."""
    with _khoa_dem_sai:
        _dem_sai.clear()


def find_by_email(db: Session, email: str) -> Optional[User]:
    return db.query(User).filter(User.email == email.strip().lower()).first()


def find_by_identifier(db: Session, identifier: str) -> Optional[User]:
    """BR-47: chuỗi 10 chữ số là MSSV; còn lại coi là email.

    Tài khoản CÓ MSSV (sinh viên) chỉ đăng nhập bằng MSSV — gõ email của họ coi như không có tài khoản,
    trả cùng câu báo với sai mật khẩu. Email chỉ dành cho tài khoản không có MSSV: quản trị viên,
    giảng viên / người quản lý, khách ngoài trường.
    """
    if is_student_code(identifier):
        return db.query(User).filter(User.student_code == identifier.strip()).first()
    user = find_by_email(db, identifier)
    if user is not None and user.student_code:
        return None
    return user


def authenticate(db: Session, identifier: str, password: str) -> User:
    """Kiểm MSSV (sinh viên) hoặc email (tài khoản không có MSSV) + mật khẩu (BR-47).

    - Sai tài khoản và sai mật khẩu trả GIỐNG HỆT nhau (401). Tài khoản không tồn tại vẫn chạy một phép so
      khớp băm giả để thời gian phản hồi không lộ email / MSSV nào có trong hệ thống.
    - Tài khoản khóa CHỈ báo khi mật khẩu đúng (403) — sai mật khẩu thì không lộ trạng thái khóa.
    - Sai liên tiếp LOGIN_MAX_FAILURES lần thì khóa đăng nhập LOGIN_LOCK_MINUTES phút (BR-49): vẫn cùng câu báo, mật
      khẩu đúng cũng bị từ chối. Lần thử trong lúc đang khóa không tính, nên không kéo dài được thời gian khóa.
    """
    ten = _ten_dem(identifier)
    if _dang_bi_khoa(ten):
        dummy_verify_password(password)
        raise UnauthorizedException(SAI_DANG_NHAP)
    user = find_by_identifier(db, identifier)
    if user is None:
        dummy_verify_password(password)
        _ghi_lan_sai(ten)
        raise UnauthorizedException(SAI_DANG_NHAP)
    if not user.has_password:
        # Tài khoản tạo qua link / QR chưa đặt mật khẩu (BR-39): trả y hệt sai mật khẩu, không lộ trạng thái.
        dummy_verify_password(password)
        _ghi_lan_sai(ten)
        raise UnauthorizedException(SAI_DANG_NHAP)
    if not verify_password(password, user.hashed_password):
        _ghi_lan_sai(ten)
        raise UnauthorizedException(SAI_DANG_NHAP)
    if not user.is_active:
        raise ForbiddenException(TAI_KHOAN_KHOA)
    go_gioi_han_dang_nhap(user)
    return user


def issue_tokens(user: User) -> TokenPair:
    """Cấp access token (ngắn hạn) và refresh token (dài hạn), cùng gắn phiên bản token hiện tại."""
    return TokenPair(
        access_token=create_access_token(user.id, user.token_version),
        refresh_token=create_refresh_token(user.id, user.token_version),
    )


def user_from_refresh_token(db: Session, refresh_token: Optional[str]) -> User:
    """Người dùng của một refresh token còn hiệu lực. Mọi trường hợp hỏng -> 401 cùng một câu."""
    if not refresh_token:
        raise UnauthorizedException(PHIEN_HET_HAN)
    payload = decode_token(refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise UnauthorizedException(PHIEN_HET_HAN)
    user = db.get(User, payload.get("sub")) if payload.get("sub") else None
    if user is None or not user.is_active or user.token_version != payload.get("token_version"):
        raise UnauthorizedException(PHIEN_HET_HAN)
    return user


def change_password(
    db: Session,
    user: User,
    current_password: str,
    new_password: str,
    confirm_password: Optional[str],
) -> None:
    """Đổi mật khẩu. Thành công: tắt mật khẩu tạm và TĂNG phiên bản token — mọi token / cookie cũ chết ngay."""
    if not user.has_password:
        raise ConflictException("Tài khoản chưa có mật khẩu — hãy dùng Đặt mật khẩu.")
    if not verify_password(current_password, user.hashed_password):
        raise BusinessRuleException(
            "Mật khẩu hiện tại không đúng.",
            details={"currentPassword": "Mật khẩu hiện tại không đúng"},
        )
    if len(new_password) < MIN_PASSWORD_LENGTH:
        raise ValidationException(
            f"Mật khẩu mới phải có ít nhất {MIN_PASSWORD_LENGTH} ký tự.",
            details={"newPassword": f"Mật khẩu mới tối thiểu {MIN_PASSWORD_LENGTH} ký tự"},
        )
    if new_password == current_password:
        raise ValidationException(
            "Mật khẩu mới phải khác mật khẩu hiện tại.",
            details={"newPassword": "Mật khẩu mới phải khác mật khẩu hiện tại"},
        )
    if confirm_password is not None and confirm_password != new_password:
        raise ValidationException(
            "Mật khẩu nhập lại không khớp.",
            details={"confirmPassword": "Mật khẩu nhập lại không khớp"},
        )

    user.hashed_password = hash_password(new_password)
    user.must_change_password = False
    user.token_version += 1
    db.commit()


def set_password(db: Session, user: User, new_password: str, confirm_password: Optional[str]) -> User:
    """Đặt mật khẩu LẦN ĐẦU cho tài khoản tạo qua link / QR (BR-40) — không hỏi mật khẩu cũ vì chưa từng có.

    Không tăng phiên bản token: chưa có mật khẩu cũ nào bị lộ, phiên đang dùng (đăng nhập bằng mã email)
    cứ giữ, người dùng không bị đá ra giữa chừng.
    """
    if user.has_password:
        raise ConflictException("Tài khoản đã có mật khẩu — hãy dùng Đổi mật khẩu.")
    if len(new_password) < MIN_PASSWORD_LENGTH:
        raise ValidationException(
            f"Mật khẩu mới phải có ít nhất {MIN_PASSWORD_LENGTH} ký tự.",
            details={"newPassword": f"Mật khẩu mới tối thiểu {MIN_PASSWORD_LENGTH} ký tự"},
        )
    if confirm_password is not None and confirm_password != new_password:
        raise ValidationException(
            "Mật khẩu nhập lại không khớp.",
            details={"confirmPassword": "Mật khẩu nhập lại không khớp"},
        )
    user.hashed_password = hash_password(new_password)
    user.has_password = True
    db.commit()
    db.refresh(user)
    return user
