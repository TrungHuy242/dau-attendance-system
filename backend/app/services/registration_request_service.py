"""Đăng ký sự kiện qua link / QR (docs/05, BR-37..BR-42).

Luồng: gửi biểu mẫu → nhận mã 6 số qua email → nhập mã → (tạo tài khoản nếu email mới) → ghi đăng ký.

Hai nguyên tắc an toàn quyết định cách viết của file này:
- BR-42: trước khi nhập đúng mã, KHÔNG để lộ email đã có tài khoản hay chưa — mọi email hợp lệ đi cùng một
  đường và nhận cùng một câu trả lời. Vì vậy kiểm tài khoản (khóa, quản trị viên…) chỉ làm ở bước xác nhận.
- BR-41: mã email KHÔNG thay mật khẩu để vào một tài khoản đã có mật khẩu. Chỉ tài khoản chưa từng đặt mật
  khẩu (tạo qua chính luồng này) mới được đăng nhập bằng mã — với họ, mã email là thông tin đăng nhập duy nhất.

Ghi đăng ký dùng lại `event_registration_service.register_event` để mọi điều kiện (BR-06, BR-07, khóa dòng
sự kiện khi đếm chỗ, tạo bản ghi ABSENT nếu phiên đang chạy) chỉ nằm ở MỘT chỗ.
"""

import logging
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import AppException, BusinessRuleException, ConflictException, NotFoundException
from app.core.mailer import Mailer
from app.core.security import hash_password, verify_password
from app.core.time import utcnow
from app.models.event import AUDIENCE_INTERNAL, EVENT_STATUS_ONGOING, EVENT_STATUS_PUBLISHED, Event
from app.models.registration import Registration
from app.models.registration_request import RegistrationRequest
from app.models.user import ROLE_ADMIN, ROLE_PARTICIPANT, User
from app.schemas.registration_request import RegistrationRequestCreate
from app.services.auth_service import TAI_KHOAN_KHOA, find_by_email
from app.services.event_registration_service import register_event
from app.services.event_service import get_event_status
from app.services.registration_service import DETAILS_SAI_MA, THONG_BAO_SAI_MA, extract_student_code

logger = logging.getLogger("app.registration_request")

KHONG_TIM_THAY_YEU_CAU = "Không tìm thấy yêu cầu đăng ký. Vui lòng điền lại biểu mẫu."


@dataclass(frozen=True)
class KetQuaXacNhan:
    """Kết quả nghiệp vụ của bước nhập mã; route quyết định cấp token khi `dang_nhap`."""

    da_dang_ky_tu_truoc: bool
    event_id: str
    registered_at: datetime
    tao_tai_khoan: bool
    dang_nhap: bool
    user: User


def che_email(email: str) -> str:
    """`nguyen.van.a@dau.edu.vn` -> `n•••@dau.edu.vn`: đủ để người gửi nhận ra, không lộ địa chỉ cho người đứng cạnh."""
    ten, _, mien = email.partition("@")
    return f"{ten[:1]}•••@{mien}"


def _sinh_ma() -> str:
    return "".join(secrets.choice("0123456789") for _ in range(settings.VERIFY_CODE_LENGTH))


def _su_kien_nhan_dang_ky(db: Session, event_id: str, now: datetime) -> Event:
    """Sự kiện phải đã công bố, chưa kết thúc, chưa quá hạn (BR-37, BR-07) — kiểm sớm ở bước gửi biểu mẫu."""
    event = db.query(Event).filter(Event.id == event_id).first()
    if event is None or event.published_at is None:
        raise NotFoundException("Không tìm thấy sự kiện.")
    if get_event_status(event, now) not in (EVENT_STATUS_PUBLISHED, EVENT_STATUS_ONGOING):
        raise BusinessRuleException("Sự kiện không còn nhận đăng ký.")
    if now > event.registration_deadline:
        raise BusinessRuleException("Đã quá hạn đăng ký.")
    return event


def _gui_ma(mailer: Mailer, email: str, code: str) -> bool:
    """Gửi mã. Lỗi gửi thư ghi log (không kèm mã), trả False để nơi gọi báo cho người dùng."""
    try:
        mailer.send_verification_code(email, code)
        return True
    except Exception:
        logger.exception("Không gửi được mã xác nhận đăng ký qua link tới %s", che_email(email))
        return False


def tao_yeu_cau(
    db: Session,
    event_id: str,
    data: RegistrationRequestCreate,
    client_ip: str,
    mailer: Mailer,
) -> tuple[RegistrationRequest, str]:
    """Nhận biểu mẫu, gửi mã. Trả (yêu cầu, email đã che). CHƯA tạo tài khoản, CHƯA ghi đăng ký."""
    now = utcnow()
    event = _su_kien_nhan_dang_ky(db, event_id, now)
    email = data.email

    # BR-06: sự kiện nội bộ chỉ nhận email tên miền trường — báo ngay, không cần chờ tới bước nhập mã.
    if event.audience == AUDIENCE_INTERNAL and not email.endswith(f"@{settings.INTERNAL_EMAIL_DOMAIN.lower()}"):
        raise BusinessRuleException(
            f"Sự kiện nội bộ trường: chỉ email @{settings.INTERNAL_EMAIL_DOMAIN} đăng ký được.",
            details={"email": f"Dùng email @{settings.INTERNAL_EMAIL_DOMAIN}"},
        )

    # BR-07: hết chỗ thì báo sớm (bước nhập mã vẫn kiểm lại lúc thực sự ghi).
    if event.capacity is not None:
        so_dang_ky = db.query(func.count(Registration.id)).filter(Registration.event_id == event.id).scalar() or 0
        if so_dang_ky >= event.capacity:
            raise ConflictException("Sự kiện đã đủ chỗ.")

    # Chống dùng biểu mẫu công khai để spam thư: giới hạn theo IP, và 60 giây / email.
    cua_so = now - timedelta(minutes=settings.REGISTRATION_REQUEST_IP_WINDOW_MINUTES)
    so_lan_ip = (
        db.query(func.count(RegistrationRequest.id))
        .filter(RegistrationRequest.client_ip == client_ip, RegistrationRequest.created_at >= cua_so)
        .scalar()
        or 0
    )
    if so_lan_ip >= settings.REGISTRATION_REQUEST_IP_LIMIT:
        raise BusinessRuleException("Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.")

    gan_nhat = (
        db.query(RegistrationRequest)
        .filter(RegistrationRequest.email == email)
        .order_by(RegistrationRequest.last_sent_at.desc())
        .first()
    )
    if gan_nhat is not None:
        da_qua = (now - gan_nhat.last_sent_at).total_seconds()
        if da_qua < settings.VERIFY_CODE_RESEND_COOLDOWN_SECONDS:
            con_lai = int(settings.VERIFY_CODE_RESEND_COOLDOWN_SECONDS - da_qua) + 1
            raise BusinessRuleException(f"Vui lòng đợi {con_lai} giây trước khi yêu cầu mã mới.")

    code = _sinh_ma()
    yeu_cau = RegistrationRequest(
        event_id=event.id,
        email=email,
        full_name=data.full_name,
        organization=data.organization,
        phone=data.phone,
        code_hash=hash_password(code),
        expires_at=now + timedelta(minutes=settings.VERIFY_CODE_EXPIRE_MINUTES),
        failed_attempts=0,
        last_sent_at=now,
        client_ip=client_ip,
        created_at=now,
    )
    db.add(yeu_cau)
    db.commit()

    # Người dùng CHỦ ĐỘNG xin mã: gửi hỏng phải báo, và xóa yêu cầu để lần thử lại không vướng thời gian chờ.
    if not _gui_ma(mailer, email, code):
        db.delete(yeu_cau)
        db.commit()
        raise AppException("Chưa gửi được mã xác nhận. Vui lòng thử lại sau.")

    db.refresh(yeu_cau)
    return yeu_cau, che_email(email)


def _lay_yeu_cau_dang_cho(db: Session, request_id: str) -> RegistrationRequest:
    yeu_cau = db.query(RegistrationRequest).filter(RegistrationRequest.id == request_id).first()
    if yeu_cau is None or yeu_cau.completed_at is not None:
        raise NotFoundException(KHONG_TIM_THAY_YEU_CAU)
    return yeu_cau


def gui_lai_ma(db: Session, request_id: str, mailer: Mailer) -> None:
    """Gửi mã mới cho yêu cầu đang chờ. Mã cũ hết hiệu lực, số lần sai về 0."""
    yeu_cau = _lay_yeu_cau_dang_cho(db, request_id)
    now = utcnow()
    da_qua = (now - yeu_cau.last_sent_at).total_seconds()
    if da_qua < settings.VERIFY_CODE_RESEND_COOLDOWN_SECONDS:
        con_lai = int(settings.VERIFY_CODE_RESEND_COOLDOWN_SECONDS - da_qua) + 1
        raise BusinessRuleException(f"Vui lòng đợi {con_lai} giây trước khi yêu cầu mã mới.")

    code = _sinh_ma()
    if not _gui_ma(mailer, yeu_cau.email, code):
        raise AppException("Chưa gửi được mã xác nhận. Vui lòng thử lại sau.")
    yeu_cau.code_hash = hash_password(code)
    yeu_cau.expires_at = now + timedelta(minutes=settings.VERIFY_CODE_EXPIRE_MINUTES)
    yeu_cau.failed_attempts = 0
    yeu_cau.last_sent_at = now
    db.commit()


def _tai_khoan_moi(yeu_cau: RegistrationRequest) -> User:
    """BR-39: tài khoản người tham gia, email đã xác nhận (vừa nhập đúng mã), CHƯA có mật khẩu."""
    return User(
        email=yeu_cau.email,
        full_name=yeu_cau.full_name,
        # Chuỗi băm của một bí mật ngẫu nhiên không ai giữ: đăng nhập bằng mật khẩu luôn sai cho tới khi tự đặt.
        hashed_password=hash_password(secrets.token_urlsafe(32)),
        has_password=False,
        roles=[ROLE_PARTICIPANT],
        organization=yeu_cau.organization,
        student_code=extract_student_code(yeu_cau.email, settings.INTERNAL_EMAIL_DOMAIN),
        phone=yeu_cau.phone,
        email_verified=True,
        is_active=True,
        must_change_password=False,
        token_version=1,
    )


def xac_nhan(db: Session, request_id: str, code: str) -> KetQuaXacNhan:
    """Nhập mã. Đúng mã thì tạo tài khoản (nếu cần) và ghi đăng ký; mọi điều kiện đăng ký kiểm lại tại đây."""
    yeu_cau = _lay_yeu_cau_dang_cho(db, request_id)
    now = utcnow()

    if yeu_cau.failed_attempts >= settings.VERIFY_CODE_MAX_ATTEMPTS or yeu_cau.expires_at < now:
        raise BusinessRuleException(THONG_BAO_SAI_MA, details=DETAILS_SAI_MA)
    if not verify_password(code, yeu_cau.code_hash):
        yeu_cau.failed_attempts += 1
        db.commit()
        raise BusinessRuleException(THONG_BAO_SAI_MA, details=DETAILS_SAI_MA)

    # Từ đây người gửi đã chứng minh giữ hộp thư -> mới được biết về tài khoản của email đó (BR-42).
    user: Optional[User] = find_by_email(db, yeu_cau.email)
    tao_tai_khoan = user is None
    if user is None:
        user = _tai_khoan_moi(yeu_cau)
        db.add(user)
        db.flush()
    else:
        if ROLE_ADMIN in user.roles:
            raise BusinessRuleException("Tài khoản quản trị viên không tham gia sự kiện.")
        if not user.is_active:
            raise BusinessRuleException(TAI_KHOAN_KHOA)
        # Nhập đúng mã gửi tới hộp thư = đã xác nhận email. Họ tên / đơn vị trong form KHÔNG ghi đè hồ sơ (BR-41).
        user.email_verified = True

    # Tài khoản chưa có mật khẩu: mã email là thông tin đăng nhập duy nhất -> đăng nhập luôn.
    dang_nhap = not user.has_password

    da_co = (
        db.query(Registration)
        .filter(Registration.event_id == yeu_cau.event_id, Registration.participant_id == user.id)
        .first()
    )
    yeu_cau.completed_at = now
    if da_co is not None:
        db.commit()
        db.refresh(user)
        return KetQuaXacNhan(True, yeu_cau.event_id, da_co.registered_at, tao_tai_khoan, dang_nhap, user)

    # register_event tự commit (cả tài khoản mới và đánh dấu yêu cầu đã xong) — hoặc ném lỗi và
    # KHÔNG commit gì: hết chỗ ở bước này thì không để lại tài khoản rỗng.
    dang_ky = register_event(db, user, yeu_cau.event_id)
    db.refresh(user)
    return KetQuaXacNhan(False, yeu_cau.event_id, dang_ky.registered_at, tao_tai_khoan, dang_nhap, user)
