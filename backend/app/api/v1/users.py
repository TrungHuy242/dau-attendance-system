"""API Router Quản trị tài khoản người dùng (chỉ ADMIN)."""

from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.pagination import PaginationParams
from app.db.session import get_db
from app.models.user import ROLE_ADMIN, User
from app.schemas.admin import (
    OrganizerGrantRequest,
    ResetPasswordRequest,
    ResetPasswordResponse,
    UserAdminCreateRequest,
    UserAdminCreateResponse,
    UserAdminUpdateRequest,
    UserImportRequest,
    UserImportResponse,
    UserLockRequest,
)
from app.schemas.auth import UserResponse
from app.schemas.pagination import PaginatedResponse
from app.services import user_admin_service

router = APIRouter(
    prefix="/users",
    tags=["Quản trị tài khoản"],
    dependencies=[Depends(require_roles([ROLE_ADMIN]))],
)


@router.get("", response_model=PaginatedResponse[UserResponse])
def get_users_list(
    params: PaginationParams = Depends(),
    role: Optional[Literal["ADMIN", "ORGANIZER", "PARTICIPANT"]] = Query(None, description="Lọc vai trò (kiểm tra có chứa)"),
    must_change_password: Optional[bool] = Query(None, alias="mustChangePassword", description="Lọc theo trạng thái đổi mật khẩu"),
    db: Session = Depends(get_db),
):
    """Danh sách người dùng: lọc role, mustChangePassword, tìm theo họ tên/email, sắp xếp."""
    items, total = user_admin_service.list_users(
        db=db,
        page=params.page,
        page_size=params.page_size,
        role=role,
        must_change_password=must_change_password,
        search=params.search,
        sort=params.sort,
    )
    return PaginatedResponse(
        items=[UserResponse.model_validate(u) for u in items],
        total=total,
        page=params.page,
        page_size=params.page_size,
    )


@router.post("", response_model=UserAdminCreateResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    data: UserAdminCreateRequest,
    admin: User = Depends(require_roles([ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Quản trị viên tạo tài khoản hộ (BR-35) kèm mật khẩu tạm."""
    new_user, temp_password = user_admin_service.create_user_by_admin(
        db=db,
        actor=admin,
        data=data,
    )
    user_dict = UserResponse.model_validate(new_user).model_dump()
    user_dict["temporaryPassword"] = temp_password
    return UserAdminCreateResponse.model_validate(user_dict)


@router.post("/import", response_model=UserImportResponse, status_code=status.HTTP_201_CREATED)
def import_users(
    data: UserImportRequest,
    admin: User = Depends(require_roles([ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Nhập danh sách sinh viên từ CSV (BR-48, docs/06): mật khẩu ban đầu là MSSV, bắt đổi lần đầu."""
    return user_admin_service.import_users(db=db, actor=admin, data=data)


@router.get("/{id}", response_model=UserResponse)
def get_user_detail(
    id: str,
    db: Session = Depends(get_db),
):
    """Xem chi tiết thông tin người dùng theo ID."""
    user = user_admin_service.get_user_by_id(db, id)
    return UserResponse.model_validate(user)


@router.patch("/{id}", response_model=UserResponse)
def update_user_info(
    id: str,
    data: UserAdminUpdateRequest,
    admin: User = Depends(require_roles([ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Sửa thông tin người dùng (không được tự đổi vai trò của chính mình)."""
    updated_user = user_admin_service.update_user(
        db=db,
        actor=admin,
        user_id=id,
        data=data,
    )
    return UserResponse.model_validate(updated_user)


@router.post("/{id}/lock", response_model=UserResponse)
def lock_user(
    id: str,
    data: UserLockRequest,
    admin: User = Depends(require_roles([ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Khóa hoặc mở khóa tài khoản (không được tự khóa chính mình)."""
    user = user_admin_service.lock_or_unlock_user(
        db=db,
        actor=admin,
        user_id=id,
        data=data,
    )
    return UserResponse.model_validate(user)


@router.post("/{id}/reset-password", response_model=ResetPasswordResponse)
def reset_password(
    id: str,
    data: ResetPasswordRequest,
    admin: User = Depends(require_roles([ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Cấp lại mật khẩu tạm (không dùng cho chính mình)."""
    temp_password = user_admin_service.reset_user_password(
        db=db,
        actor=admin,
        user_id=id,
        data=data,
    )
    return ResetPasswordResponse(temporary_password=temp_password)


@router.post("/{id}/organizer", response_model=UserResponse)
def grant_or_revoke_organizer(
    id: str,
    data: OrganizerGrantRequest,
    admin: User = Depends(require_roles([ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Cấp hoặc thu quyền Người quản lý sự kiện (ORGANIZER)."""
    user = user_admin_service.manage_organizer_role(
        db=db,
        actor=admin,
        user_id=id,
        data=data,
    )
    return UserResponse.model_validate(user)
