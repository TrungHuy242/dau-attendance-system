"""API đăng ký khách qua link / QR (docs/05 v0.2) — công khai, không cần đăng nhập, không mã email.

Route chỉ: lấy IP người gửi, gọi service, cấp phiên khi service cho phép (vừa tạo tài khoản khách).
"""

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.core.security import set_refresh_cookie
from app.db.session import get_db
from app.schemas.auth import UserResponse
from app.schemas.guest_registration import (
    KET_QUA_DA_DANG_KY,
    KET_QUA_DANG_KY_TU_TRUOC,
    GuestRegistrationCreate,
    GuestRegistrationResult,
)
from app.services import auth_service, guest_registration_service

router = APIRouter(tags=["Đăng ký khách qua link / QR"])

_DIA_CHI_NOI_BO = {"127.0.0.1", "::1", "localhost"}


def ip_nguoi_gui(request: Request) -> str:
    """IP để giới hạn số lượt đăng ký khách.

    Backend chỉ nghe trên máy này (HOST=127.0.0.1); điện thoại đi qua proxy của Vite nên kết nối tới backend
    luôn từ 127.0.0.1. Chỉ khi kết nối đến từ chính máy này mới tin header `X-Forwarded-For` (proxy thêm vào)
    — kết nối từ nơi khác mà tự gửi header này thì bỏ qua, không cho giả IP để lách giới hạn.
    """
    goc = request.client.host if request.client else "unknown"
    chuyen_tiep = request.headers.get("x-forwarded-for")
    if goc in _DIA_CHI_NOI_BO and chuyen_tiep:
        return chuyen_tiep.split(",")[0].strip()[:45] or goc
    return goc


@router.post(
    "/public/events/{id}/guest-registrations",
    response_model=GuestRegistrationResult,
    status_code=status.HTTP_201_CREATED,
)
def create_guest_registration(
    id: str,
    data: GuestRegistrationCreate,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> GuestRegistrationResult:
    """Biểu mẫu chung -> ghi đăng ký ngay. Email trùng tài khoản trường (họ tên khớp): ghi vào tài khoản đó, không
    cấp phiên. Email mới: tạo tài khoản khách + cấp phiên để gửi ảnh."""
    kq = guest_registration_service.dang_ky_khach(db, id, data, ip_nguoi_gui(request))
    access_token = None
    user = None
    if kq.dang_nhap:
        tokens = auth_service.issue_tokens(kq.user)
        set_refresh_cookie(response, tokens.refresh_token)
        access_token = tokens.access_token
        user = UserResponse.model_validate(kq.user)
    return GuestRegistrationResult(
        outcome=KET_QUA_DANG_KY_TU_TRUOC if kq.da_dang_ky_tu_truoc else KET_QUA_DA_DANG_KY,
        event_id=kq.event_id,
        registered_at=kq.registered_at,
        account_created=kq.tao_tai_khoan,
        signed_in=kq.dang_nhap,
        school_account=kq.tai_khoan_truong,
        access_token=access_token,
        user=user,
    )
