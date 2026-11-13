"""Service quản trị tài khoản người dùng (Chức năng 4)."""

import secrets
import unicodedata
from typing import List, Optional, Tuple

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import BusinessRuleException, ConflictException, NotFoundException, ValidationException
from app.core.pagination import LIKE_ESCAPE, like_pattern, paginate, parse_sort
from app.core.security import hash_password
from app.core.time import utcnow
from app.models.event import Event
from app.models.event_member import EventMember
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
from app.schemas.base import MAX_TEXT_LENGTH
from app.schemas.admin import (
    OrganizerGrantRequest,
    ResetPasswordRequest,
    UserAdminCreateRequest,
    UserAdminUpdateRequest,
    UserImportRequest,
    UserImportResponse,
    UserImportSkipped,
    UserLockRequest,
)
from app.services.audit_service import log_action
from app.services.auth_service import go_gioi_han_dang_nhap
from app.core.student_code import is_student_code

EMAIL_TRUNG = "Email này đã được dùng cho tài khoản khác."
DETAILS_EMAIL_TRUNG = {"email": "Email đã tồn tại"}
MSSV_TRUNG = "MSSV này đã có tài khoản khác."
DETAILS_MSSV_TRUNG = {"studentCode": "MSSV đã có tài khoản"}
NHAP_LOI = "File có dòng chưa hợp lệ — chưa tạo tài khoản nào. Sửa các dòng dưới đây rồi tải lên lại."

# Bảng chữ cái sinh mật khẩu tạm: 12 ký tự, bỏ các ký tự dễ nhầm lẫn (0/O, 1/l/I)
TEMP_PASSWORD_CHARS = "23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ"


def sinh_email_sinh_vien(full_name: str, mssv: str) -> str:
    """Email sinh viên theo quy ước của trường (BR-45): tên cuối bỏ dấu, gạch dưới, MSSV.

    Nguyễn Văn Hùng, 2251229905 -> hung_2251229905@dau.edu.vn. Giữ khớp `emailSinhVien` ở frontend.
    """
    cac_tu = full_name.split()
    cuoi = (cac_tu[-1] if cac_tu else "").replace("đ", "d").replace("Đ", "D")
    ten = "".join(c for c in unicodedata.normalize("NFD", cuoi) if c.isascii() and c.isalnum()).lower()
    return f"{ten or 'sv'}_{mssv}@{settings.INTERNAL_EMAIL_DOMAIN.strip().lower()}"


def generate_temporary_password(length: int = 12) -> str:
    """Sinh mật khẩu tạm 12 ký tự an toàn bằng secrets."""
    return "".join(secrets.choice(TEMP_PASSWORD_CHARS) for _ in range(length))


def _flush_bat_trung_email(db: Session) -> None:
    """Đẩy thay đổi xuống database. Hai yêu cầu cùng email (hoặc cùng MSSV) chạy song song đều qua bước
    kiểm trước, yêu cầu thứ hai đụng ràng buộc duy nhất — đổi thành 409, không để ra 500."""
    try:
        db.flush()
    except IntegrityError as e:
        db.rollback()
        if "student_code" in str(e.orig):
            raise ConflictException(message=MSSV_TRUNG, details=DETAILS_MSSV_TRUNG)
        raise ConflictException(message=EMAIL_TRUNG, details=DETAILS_EMAIL_TRUNG)


def _mssv_da_co(db: Session, student_code: str, tru_user_id: Optional[str] = None) -> bool:
    q = select(User.id).where(User.student_code == student_code)
    if tru_user_id:
        q = q.where(User.id != tru_user_id)
    return db.scalar(q) is not None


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
                # Tài khoản trường cấp theo MSSV (docs/06): tra theo MSSV khi sinh viên báo quên mật khẩu.
                User.student_code.ilike(pattern, escape=LIKE_ESCAPE),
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
    # 1. MSSV (BR-45): CHỈ lấy từ ô MSSV — là tên đăng nhập của sinh viên; mỗi MSSV một tài khoản.
    #    Bỏ trống: giảng viên, cán bộ, quản trị viên, đăng nhập bằng email.
    student_code = data.student_code
    if student_code and ROLE_ADMIN in data.roles:
        raise ValidationException(
            message="Tài khoản quản trị không gắn MSSV.", details={"studentCode": "Bỏ trống MSSV cho quản trị viên"}
        )
    if student_code and _mssv_da_co(db, student_code):
        raise ConflictException(message=MSSV_TRUNG, details=DETAILS_MSSV_TRUNG)

    # 2. Email: sinh viên tự sinh theo quy ước của trường; còn lại lấy email người quản trị nhập.
    email_clean = sinh_email_sinh_vien(data.full_name, student_code) if student_code else data.email
    if not email_clean:
        raise ValidationException(message="Nhập email.", details={"email": "Nhập email"})
    existing = db.scalar(select(User).where(User.email == email_clean))
    if existing:
        raise ConflictException(message=EMAIL_TRUNG, details=DETAILS_EMAIL_TRUNG)

    # 3. Mật khẩu ban đầu (BR-46): có MSSV -> là MSSV; không có -> mật khẩu tạm ngẫu nhiên.
    #    Cả hai đều bắt đổi ở lần đăng nhập đầu (must_change_password=True bên dưới).
    temp_password = student_code or generate_temporary_password(12)
    hashed_password = hash_password(temp_password)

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
            # MSSV là tên đăng nhập (BR-47): đổi email KHÔNG đụng tới MSSV.
            user.email = email_clean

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
    """Cấp lại mật khẩu tạm (BR-46): có MSSV thì về MSSV, không có thì sinh ngẫu nhiên. Luôn bắt đổi ở lần đăng nhập kế tiếp."""
    user = get_user_by_id(db, user_id)

    # Không cấp lại cho chính mình
    if user.id == actor.id:
        raise BusinessRuleException(
            message="Không dùng chức năng cấp lại mật khẩu cho chính mình. Hãy đổi mật khẩu ở màn hình Đổi mật khẩu."
        )

    # Quy trình của trường: sinh viên quên mật khẩu thì về MSSV rồi tự đổi lại, quản trị viên không phải chuyển mật khẩu.
    temp_password = user.student_code or generate_temporary_password(12)
    user.hashed_password = hash_password(temp_password)
    user.must_change_password = True
    # Tài khoản tạo qua link / QR (chưa có mật khẩu) giờ đã có mật khẩu tạm -> đăng nhập bằng mật khẩu được.
    user.has_password = True
    user.token_version += 1  # Mọi phiên cũ chết ngay
    go_gioi_han_dang_nhap(user)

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

        dang_la_thanh_vien = db.scalar(
            select(func.count())
            .select_from(EventMember)
            .join(Event, EventMember.event_id == Event.id)
            .where(
                EventMember.user_id == user.id,
                Event.ends_at > utcnow(),
            )
        ) or 0
        if dang_la_thanh_vien > 0:
            raise BusinessRuleException(
                message="Người này đang là thành viên ban tổ chức sự kiện chưa kết thúc. Rút khỏi ban tổ chức trước khi thu quyền."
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


def _loi_dong_nhap(full_name: str, organization: str, nhap_mssv: str) -> Tuple[Optional[str], List[str]]:
    """Kiểm một dòng CSV (BR-48). Trả (mssv, các lỗi)."""
    loi: List[str] = []
    if not full_name:
        loi.append("Thiếu họ tên")
    elif len(full_name) > MAX_TEXT_LENGTH:
        loi.append(f"Họ tên tối đa {MAX_TEXT_LENGTH} ký tự")
    if not organization:
        loi.append("Thiếu đơn vị")
    elif len(organization) > MAX_TEXT_LENGTH:
        loi.append(f"Đơn vị tối đa {MAX_TEXT_LENGTH} ký tự")
    # Cột MSSV bắt buộc: là tên đăng nhập, mật khẩu ban đầu và một phần của email (BR-45, BR-46, BR-47).
    if not nhap_mssv:
        loi.append("Thiếu MSSV")
        return None, loi
    if not is_student_code(nhap_mssv):
        loi.append("MSSV gồm 10 chữ số")
        return None, loi
    return nhap_mssv, loi


def import_users(db: Session, actor: User, data: UserImportRequest) -> UserImportResponse:
    """Nhập danh sách sinh viên (BR-48): tất cả hoặc không.

    - Một dòng sai -> 400, `details` theo SỐ DÒNG CSV ("2", "3"... — dòng 1 là tiêu đề), không tạo gì.
    - MSSV đã có tài khoản -> bỏ qua, báo lại; nhập lại cùng file không tạo trùng.
    - Email tự sinh từ tên và MSSV (BR-45). Mật khẩu ban đầu = MSSV, bắt đổi lần đầu (BR-46); email coi như đã xác nhận.
    """
    loi: dict[str, str] = {}
    hop_le: List[Tuple[int, str, str, str]] = []  # (dòng, họ tên, đơn vị, mssv)
    mssv_trong_file: dict[str, int] = {}

    for i, r in enumerate(data.rows):
        dong = i + 2
        full_name = r.full_name.strip()
        organization = r.organization.strip()
        mssv, cac_loi = _loi_dong_nhap(full_name, organization, (r.student_code or "").strip())
        if mssv and mssv in mssv_trong_file:
            cac_loi.append(f"Trùng MSSV với dòng {mssv_trong_file[mssv]}")
        if mssv:
            mssv_trong_file.setdefault(mssv, dong)
        if cac_loi:
            loi[str(dong)] = "; ".join(cac_loi)
        elif mssv:
            hop_le.append((dong, full_name, organization, mssv))

    # Đối chiếu CSDL: MSSV đã có -> bỏ qua. Xét theo MSSV vì email tự sinh đổi theo cách ghi tên.
    cac_mssv = [x[3] for x in hop_le]
    da_co_mssv = set(db.scalars(select(User.student_code).where(User.student_code.in_(cac_mssv))).all()) if cac_mssv else set()
    bo_qua: List[UserImportSkipped] = []
    can_tao: List[Tuple[int, str, str, str]] = []
    for dong, full_name, organization, mssv in hop_le:
        if mssv in da_co_mssv:
            bo_qua.append(UserImportSkipped(row=dong, student_code=mssv))
        else:
            can_tao.append((dong, full_name, organization, mssv))

    if loi:
        raise ValidationException(message=NHAP_LOI, details=dict(sorted(loi.items(), key=lambda kv: int(kv[0]))))

    for _, full_name, organization, mssv in can_tao:
        user = User(
            full_name=full_name,
            email=sinh_email_sinh_vien(full_name, mssv),
            hashed_password=hash_password(mssv),
            roles=[ROLE_PARTICIPANT],
            organization=organization,
            student_code=mssv,
            email_verified=True,
            must_change_password=True,
            is_active=True,
            token_version=1,
        )
        db.add(user)
        _flush_bat_trung_email(db)
        log_action(
            db=db,
            actor=actor,
            action=ACTION_USER_CREATE,
            target_type=TARGET_TYPE_USER,
            target_id=user.id,
            target_label=user.email,
            reason=data.reason,
        )
    db.commit()
    return UserImportResponse(created=len(can_tao), skipped=bo_qua)
