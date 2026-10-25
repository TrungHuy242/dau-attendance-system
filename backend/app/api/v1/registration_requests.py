"""API đăng ký sự kiện qua link / QR (docs/05) — công khai, không cần đăng nhập.

Route chỉ: lấy IP người gửi, gọi service, cấp phiên khi service cho phép (tài khoản chưa có mật khẩu).
"""

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.mailer import Mailer, get_mailer
from app.core.security import set_refresh_cookie
from app.db.session import get_db
from app.schemas.auth import UserResponse
from app.schemas.registration_request import (
    KET_QUA_DA_DANG_KY,
    KET_QUA_DANG_KY_TU_TRUOC,
    RegistrationRequestCreate,
    RegistrationRequestCreated,
    RegistrationRequestResult,
    RegistrationRequestVerify,
)
from app.services import auth_service, registration_request_service

router = APIRouter(tags=["Đăng ký qua link / QR"])

_DIA_CHI_NOI_BO = {"127.0.0.1", "::1", "localhost"}


def ip_nguoi_gui(request: Request) -> str:
    """IP để giới hạn số yêu cầu gửi mã.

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
    "/public/events/{id}/registration-requests",
    response_model=RegistrationRequestCreated,
    status_code=status.HTTP_201_CREATED,
)
def create_registration_request(
    id: str,
    data: RegistrationRequestCreate,
    request: Request,
    db: Session = Depends(get_db),
    mailer: Mailer = Depends(get_mailer),
) -> RegistrationRequestCreated:
    """Nhận biểu mẫu đăng ký và gửi mã 6 số về email (BR-38). Chưa tạo tài khoản, chưa ghi đăng ký."""
    yeu_cau, email_che = registration_request_service.tao_yeu_cau(db, id, data, ip_nguoi_gui(request), mailer)
    return RegistrationRequestCreated(
        request_id=yeu_cau.id,
        email_masked=email_che,
        resend_after_seconds=settings.VERIFY_CODE_RESEND_COOLDOWN_SECONDS,
    )


@router.post(
    "/public/registration-requests/{id}/resend",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def resend_registration_code(
    id: str,
    db: Session = Depends(get_db),
    mailer: Mailer = Depends(get_mailer),
) -> None:
    """Gửi lại mã cho yêu cầu đang chờ (cách nhau tối thiểu 60 giây)."""
    registration_request_service.gui_lai_ma(db, id, mailer)


@router.post(
    "/public/registration-requests/{id}/verify",
    response_model=RegistrationRequestResult,
)
def verify_registration_request(
    id: str,
    data: RegistrationRequestVerify,
    response: Response,
    db: Session = Depends(get_db),
) -> RegistrationRequestResult:
    """Nhập mã: tạo tài khoản nếu email mới, ghi đăng ký; đăng nhập luôn nếu tài khoản chưa có mật khẩu (BR-39, BR-41)."""
    kq = registration_request_service.xac_nhan(db, id, data.code)
    access_token = None
    user = None
    if kq.dang_nhap:
        tokens = auth_service.issue_tokens(kq.user)
        set_refresh_cookie(response, tokens.refresh_token)
        access_token = tokens.access_token
        user = UserResponse.model_validate(kq.user)
    return RegistrationRequestResult(
        outcome=KET_QUA_DANG_KY_TU_TRUOC if kq.da_dang_ky_tu_truoc else KET_QUA_DA_DANG_KY,
        event_id=kq.event_id,
        registered_at=kq.registered_at,
        account_created=kq.tao_tai_khoan,
        signed_in=kq.dang_nhap,
        access_token=access_token,
        user=user,
    )
