"""Service xử lý nghiệp vụ Tạo tài khoản và Xác nhận email (Chức năng 3)."""

import logging
import re
import secrets
from datetime import timedelta
from typing import Optional

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import AppException, BusinessRuleException, ConflictException, ValidationException
from app.core.mailer import Mailer
from app.core.security import hash_password, verify_password
from app.core.time import utcnow
from app.models.user import ROLE_PARTICIPANT, User
from app.models.verification_code import EmailVerificationCode
from app.schemas.auth import RegisterRequest
from app.services.auth_service import find_by_email

logger = logging.getLogger("app.registration")

THONG_BAO_TRUNG_EMAIL = "Email này đã có tài khoản."
DETAILS_TRUNG_EMAIL = {"email": "Email đã có tài khoản — đăng nhập thay vì tạo mới"}
THONG_BAO_SAI_MA = "Mã xác nhận không đúng hoặc đã hết hạn."
DETAILS_SAI_MA = {"code": "Mã không đúng — kiểm tra lại hoặc gửi lại mã"}


def extract_student_code(email: str, internal_domain: str) -> Optional[str]:
    """Tự suy MSSV: sv.<10 chữ số>@<internal_domain> -> 10 chữ số; còn lại là None."""
    email_clean = email.strip().lower()
    prefix, sep, domain = email_clean.partition("@")
    if domain == internal_domain.strip().lower():
        match = re.fullmatch(r"sv\.(\d{10})", prefix)
        if match:
            return match.group(1)
    return None


def _cap_ma_moi(db: Session, user: User) -> tuple[str, EmailVerificationCode]:
    """Sinh mã ngẫu nhiên an toàn, băm và LƯU (commit). Mã cũ của người này bị xóa — mỗi người một mã."""
    code = "".join(secrets.choice("0123456789") for _ in range(settings.VERIFY_CODE_LENGTH))
    db.query(EmailVerificationCode).filter(EmailVerificationCode.user_id == user.id).delete()
    record = EmailVerificationCode(
        user_id=user.id,
        code_hash=hash_password(code),
        expires_at=utcnow() + timedelta(minutes=settings.VERIFY_CODE_EXPIRE_MINUTES),
        failed_attempts=0,
    )
    db.add(record)
    db.commit()
    return code, record


def _gui_ma(mailer: Mailer, user: User, code: str) -> bool:
    """Gửi mã. Lỗi gửi thư KHÔNG được làm sập request: ghi log, trả False để nơi gọi tự quyết."""
    try:
        mailer.send_verification_code(user.email, code)
        return True
    except Exception:
        logger.exception("Không gửi được mã xác nhận tới tài khoản %s", user.id)
        return False


def register(db: Session, data: RegisterRequest, mailer: Mailer) -> User:
    """Tạo tài khoản mới: vai trò luôn là PARTICIPANT, tự suy MSSV, cấp mã xác nhận ban đầu.

    Gửi thư thất bại KHÔNG làm hỏng việc tạo tài khoản: tài khoản và mã đã lưu thì vẫn thành công,
    lỗi ghi log, người dùng bấm "Gửi lại mã" sau.
    """
    # 1. Kiểm tra confirm_password nếu có gửi
    if data.confirm_password is not None and data.confirm_password != data.password:
        raise ValidationException(
            "Mật khẩu nhập lại không khớp.",
            details={"confirmPassword": "Mật khẩu nhập lại không khớp"},
        )

    email_clean = data.email.strip().lower()

    # 2. Kiểm tra email đã tồn tại trước khi tạo
    if find_by_email(db, email_clean):
        raise ConflictException(THONG_BAO_TRUNG_EMAIL, details=DETAILS_TRUNG_EMAIL)

    student_code = extract_student_code(email_clean, settings.INTERNAL_EMAIL_DOMAIN)
    phone_clean = data.phone.strip() if data.phone else None

    # 3. Tạo User với vai trò luôn là [PARTICIPANT] (BR-01)
    user = User(
        email=email_clean,
        full_name=data.full_name.strip(),
        hashed_password=hash_password(data.password),
        roles=[ROLE_PARTICIPANT],
        organization=data.organization.strip(),
        student_code=student_code,
        phone=phone_clean,
        email_verified=False,
        is_active=True,
        must_change_password=False,
        token_version=1,
    )

    try:
        db.add(user)
        db.flush()
    except IntegrityError:
        db.rollback()
        raise ConflictException(THONG_BAO_TRUNG_EMAIL, details=DETAILS_TRUNG_EMAIL)

    # 4. Cấp mã xác nhận ban đầu (commit cả tài khoản lẫn mã), rồi mới gửi
    code, _ = _cap_ma_moi(db, user)
    _gui_ma(mailer, user, code)

    db.refresh(user)
    return user


def resend_verification_code(db: Session, user: User, mailer: Mailer) -> None:
    """Gửi lại mã xác nhận email. Kiểm tra thời gian chờ và chặn nếu đã xác nhận.

    Người dùng CHỦ ĐỘNG xin mã nên gửi thất bại phải báo cho họ biết; mã vừa tạo bị hủy để lần thử
    lại không bị kẹt ở thời gian chờ.
    """
    if user.email_verified:
        raise ConflictException("Email đã được xác nhận.")

    latest_code = (
        db.query(EmailVerificationCode)
        .filter(EmailVerificationCode.user_id == user.id)
        .order_by(EmailVerificationCode.created_at.desc())
        .first()
    )

    # Kiểm tra thời gian chờ giữa 2 lần gửi
    if latest_code:
        elapsed_seconds = (utcnow() - latest_code.created_at).total_seconds()
        cooldown = settings.VERIFY_CODE_RESEND_COOLDOWN_SECONDS
        if elapsed_seconds < cooldown:
            con_lai = int(cooldown - elapsed_seconds) + 1
            raise BusinessRuleException(f"Vui lòng đợi {con_lai} giây trước khi yêu cầu mã mới.")

    code, record = _cap_ma_moi(db, user)
    if not _gui_ma(mailer, user, code):
        db.delete(record)
        db.commit()
        raise AppException("Chưa gửi được mã xác nhận. Vui lòng thử lại sau.")


def verify_email(
    db: Session,
    user: User,
    code: str,
) -> User:
    """Xác nhận mã email: kiểm tra hết hạn, số lần sai tối đa 5 lần, so khớp an toàn."""
    # Nếu đã xác nhận rồi thì trả luôn thành công (idempotent)
    if user.email_verified:
        return user

    record = (
        db.query(EmailVerificationCode)
        .filter(EmailVerificationCode.user_id == user.id)
        .order_by(EmailVerificationCode.created_at.desc())
        .first()
    )

    # Không có mã hoặc đã quá số lần nhập sai tối đa
    if not record or record.failed_attempts >= settings.VERIFY_CODE_MAX_ATTEMPTS:
        raise BusinessRuleException(THONG_BAO_SAI_MA, details=DETAILS_SAI_MA)

    # Kiểm tra hạn dùng
    if record.expires_at < utcnow():
        raise BusinessRuleException(THONG_BAO_SAI_MA, details=DETAILS_SAI_MA)

    # So khớp mã an toàn qua Argon2
    if not verify_password(code, record.code_hash):
        record.failed_attempts += 1
        db.commit()
        raise BusinessRuleException(THONG_BAO_SAI_MA, details=DETAILS_SAI_MA)

    # Xác nhận thành công:
    user.email_verified = True
    db.delete(record)
    db.commit()
    db.refresh(user)
    return user
