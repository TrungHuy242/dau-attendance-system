"""Service quản trị tài khoản người dùng (Chức năng 4)."""

import secrets
from typing import List, Optional, Tuple

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import BusinessRuleException, ConflictException, NotFoundException
from app.core.pagination import LIKE_ESCAPE, like_pattern, paginate, parse_sort
from app.core.security import hash_password
from app.core.time import utcnow
from app.models.event import Event
from app.models.audit_log import (
    ACTION_USER_CREATE,
    ACTION_USER_GRANT_ORGANIZER,
    ACTION_USER_LOCK,
    ACTION_USER_RESET_PASSWORD,
    ACTION_USER_REVOKE_ORGANIZER,
    ACTION_USER_UNLOCK,
    ACTION_USER_UPDATE,
    TARGET_TYPE_USER,
)
from app.models.user import ROLE_ADMIN, ROLE_ORGANIZER, ROLE_PARTICIPANT, User
from app.schemas.admin import (
    OrganizerGrantRequest,
    ResetPasswordRequest,
    UserAdminCreateRequest,
    UserAdminUpdateRequest,
    UserLockRequest,
)
from app.services.audit_service import log_action
from app.services.registration_service import extract_student_code

EMAIL_TRUNG = "Email này đã được dùng cho tài khoản khác."
DETAILS_EMAIL_TRUNG = {"email": "Email đã tồn tại"}

# Bảng chữ cái sinh mật khẩu tạm: 12 ký tự, bỏ các ký tự dễ nhầm lẫn (0/O, 1/l/I)
TEMP_PASSWORD_CHARS = "23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ"


def generate_temporary_password(length: int = 12) -> str:
    """Sinh mật khẩu tạm 12 ký tự an toàn bằng secrets."""
    return "".join(secrets.choice(TEMP_PASSWORD_CHARS) for _ in range(length))


def _flush_bat_trung_email(db: Session) -> None:
    """Đẩy thay đổi xuống database. Hai yêu cầu cùng email chạy song song đều qua bước kiểm trước,
    yêu cầu thứ hai đụng ràng buộc duy nhất — đổi thành 409 giống bước kiểm, không để ra 500."""
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise ConflictException(message=EMAIL_TRUNG, details=DETAILS_EMAIL_TRUNG)


def get_user_by_id(db: Session, user_id: str) -> User:
    """Lấy người dùng theo ID, ném NotFoundException nếu không tìm thấy."""
    user = db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise NotFoundException(message="Không tìm thấy tài khoản.")
    return user


def list_users(
    db: Session,
    page: int,
    page_size: int,
    role: Optional[str] = None,
    must_change_password: Optional[bool] = None,
    search: Optional[str] = None,
    sort: Optional[str] = None,
) -> Tuple[List[User], int]:
    """Danh sách người dùng có phân trang, lọc và tìm kiếm."""
    query = select(User)

    if role:
        # "Có chứa" đúng nghĩa trên JSONB (toán tử @>); `role` đã được route kiểm thuộc 3 vai trò.
        query = query.where(User.roles.contains([role]))

    if must_change_password is not None:
        query = query.where(User.must_change_password == must_change_password)

    if search:
        pattern = like_pattern(search)
        query = query.where(
            or_(
                User.full_name.ilike(pattern, escape=LIKE_ESCAPE),
                User.email.ilike(pattern, escape=LIKE_ESCAPE),
            )
        )

    allowed_sort_fields = {
        "fullName": User.full_name,
        "email": User.email,
        "createdAt": User.created_at,
    }
    default_order = [User.created_at.desc()]
    order_by_clauses = parse_sort(sort, allowed_sort_fields, default_order, tie_breaker=User.id)
    query = query.order_by(*order_by_clauses)

    return paginate(db, query, page, page_size)


def create_user_by_admin(
    db: Session,
    actor: User,
    data: UserAdminCreateRequest,
) -> Tuple[User, str]:
    """Quản trị viên tạo tài khoản hộ (BR-35)."""
    # 1. Kiểm tra email trùng
    email_clean = data.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == email_clean))
    if existing:
        raise ConflictException(message=EMAIL_TRUNG, details=DETAILS_EMAIL_TRUNG)

    # 2. Sinh mật khẩu tạm và băm
    temp_password = generate_temporary_password(12)
    hashed_password = hash_password(temp_password)

    # 3. Tự suy mã sinh viên từ email
    student_code = extract_student_code(email_clean, settings.INTERNAL_EMAIL_DOMAIN)

    # 4. Khởi tạo người dùng: emailVerified=True, mustChangePassword=True
    new_user = User(
        full_name=data.full_name,
        email=email_clean,
        hashed_password=hashed_password,
        roles=data.roles,
        organization=data.organization,
        student_code=student_code,
        email_verified=True,
        must_change_password=True,
        is_active=True,
        token_version=1,
    )
    db.add(new_user)
    _flush_bat_trung_email(db)

    # 5. Ghi nhật ký thao tác (cùng transaction, KHÔNG commit riêng)
    log_action(
        db=db,
        actor=actor,
        action=ACTION_USER_CREATE,
        target_type=TARGET_TYPE_USER,
        target_id=new_user.id,
        target_label=new_user.email,
        reason=data.reason,
    )

    db.commit()
    db.refresh(new_user)
    return new_user, temp_password


def update_user(
    db: Session,
    actor: User,
    user_id: str,
    data: UserAdminUpdateRequest,
) -> User:
    """Quản trị viên sửa thông tin người dùng."""
    user = get_user_by_id(db, user_id)

    # Quản trị viên không được tự đổi vai trò của chính mình (so theo TẬP, không theo thứ tự)
    if user.id == actor.id and data.roles is not None and set(data.roles) != set(user.roles):
        raise BusinessRuleException(message="Không tự đổi vai trò của chính mình.")

    # Kiểm tra nếu đổi email
    if data.email is not None:
        email_clean = data.email.strip().lower()
        if email_clean != user.email:
            existing = db.scalar(select(User).where(User.email == email_clean, User.id != user.id))
            if existing:
                raise ConflictException(message=EMAIL_TRUNG, details=DETAILS_EMAIL_TRUNG)
            user.email = email_clean
            user.student_code = extract_student_code(email_clean, settings.INTERNAL_EMAIL_DOMAIN)

    if data.full_name is not None:
        user.full_name = data.full_name
    if data.organization is not None:
        user.organization = data.organization
    if data.roles is not None:
        user.roles = data.roles

    # Ghi nhật ký
    log_action(
        db=db,
        actor=actor,
        action=ACTION_USER_UPDATE,
        target_type=TARGET_TYPE_USER,
        target_id=user.id,
        target_label=user.email,
        reason=data.reason,
    )

    _flush_bat_trung_email(db)
    db.commit()
    db.refresh(user)
    return user


def lock_or_unlock_user(
    db: Session,
    actor: User,
    user_id: str,
    data: UserLockRequest,
) -> User:
    """Khóa hoặc mở khóa tài khoản."""
    user = get_user_by_id(db, user_id)

    # Không được tự khóa chính mình
    if user.id == actor.id and not data.is_active:
        raise BusinessRuleException(message="Không khóa tài khoản của chính mình.")

    user.is_active = data.is_active

    # Khi khóa: tăng token_version để vô hiệu hóa ngay mọi phiên cũ
    if not data.is_active:
        user.token_version += 1

    action = ACTION_USER_UNLOCK if data.is_active else ACTION_USER_LOCK
    log_action(
        db=db,
        actor=actor,
        action=action,
        target_type=TARGET_TYPE_USER,
        target_id=user.id,
        target_label=user.email,
        reason=data.reason,
    )

    db.commit()
    db.refresh(user)
    return user


def reset_user_password(
    db: Session,
    actor: User,
    user_id: str,
    data: ResetPasswordRequest,
) -> str:
    """Cấp lại mật khẩu tạm cho tài khoản."""
    user = get_user_by_id(db, user_id)

    # Không cấp lại cho chính mình
    if user.id == actor.id:
        raise BusinessRuleException(
            message="Không dùng chức năng cấp lại mật khẩu cho chính mình. Hãy đổi mật khẩu ở màn hình Đổi mật khẩu."
        )

    temp_password = generate_temporary_password(12)
    user.hashed_password = hash_password(temp_password)
    user.must_change_password = True
    # Tài khoản tạo qua link / QR (chưa có mật khẩu) giờ đã có mật khẩu tạm -> đăng nhập bằng mật khẩu được.
    user.has_password = True
    user.token_version += 1  # Mọi phiên cũ chết ngay

    log_action(
        db=db,
        actor=actor,
        action=ACTION_USER_RESET_PASSWORD,
        target_type=TARGET_TYPE_USER,
        target_id=user.id,
        target_label=user.email,
        reason=data.reason,
    )

    db.commit()
    return temp_password


def manage_organizer_role(
    db: Session,
    actor: User,
    user_id: str,
    data: OrganizerGrantRequest,
) -> User:
    """Cấp hoặc thu quyền Người quản lý sự kiện."""
    user = get_user_by_id(db, user_id)

    # ADMIN không kiêm vai trò khác
    if ROLE_ADMIN in user.roles:
        raise BusinessRuleException(message="Tài khoản quản trị viên không kiêm vai trò khác.")

    is_currently_organizer = ROLE_ORGANIZER in user.roles

    if data.grant:
        if is_currently_organizer:
            raise ConflictException(message="Tài khoản đã là người quản lý sự kiện.")
        user.roles = [ROLE_PARTICIPANT, ROLE_ORGANIZER]
        action = ACTION_USER_GRANT_ORGANIZER
    else:
        if not is_currently_organizer:
            raise ConflictException(message="Tài khoản chưa có quyền người quản lý.")

        dang_quan_ly = db.scalar(
            select(func.count()).select_from(Event).where(
                Event.organizer_id == user.id,
                Event.ends_at > utcnow(),
            )
        ) or 0
        if dang_quan_ly > 0:
            raise BusinessRuleException(
                message="Người này đang quản lý sự kiện chưa kết thúc. Đổi người quản lý trước khi thu quyền."
            )

        user.roles = [ROLE_PARTICIPANT]
        action = ACTION_USER_REVOKE_ORGANIZER

    log_action(
        db=db,
        actor=actor,
        action=action,
        target_type=TARGET_TYPE_USER,
        target_id=user.id,
        target_label=user.email,
        reason=data.reason,
    )

    db.commit()
    db.refresh(user)
    return user
