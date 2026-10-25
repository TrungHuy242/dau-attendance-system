"""API Router cho Hồ sơ khuôn mặt và Quản trị kiểm duyệt khuôn mặt (Chức năng 10)."""

import time
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, Query, status
from sqlalchemy.orm import Session

from app.ai.face_engine import BaseFaceEngine, get_face_engine
from app.ai.liveness import BaseLivenessEngine, get_liveness_engine
from app.api.deps import require_roles
from app.core.do_so_lieu import ghi_luot, parse_client_rtt
from app.core.pagination import PaginationParams
from app.db.session import get_db
from app.models.user import ROLE_ADMIN, ROLE_PARTICIPANT, User
from app.schemas.face_profile import (
    DeleteFaceProfileAdminRequest,
    DisableFaceProfileRequest,
    EnrollLivenessRequest,
    EnrollLivenessResponse,
    FaceProfilePageResponse,
    FaceProfileResponse,
    FaceVerificationResponse,
    SubmitFaceRequest,
    UploadFaceRequest,
)
from app.services import face_profile_service

router = APIRouter(tags=["Hồ sơ khuôn mặt"])


# =========================================================================
# Endpoints cho Người tham gia (PARTICIPANT)
# =========================================================================


@router.get(
    "/me/face-profile",
    response_model=FaceProfileResponse,
)
def get_my_face_profile_endpoint(
    current_user: User = Depends(require_roles([ROLE_PARTICIPANT])),
    db: Session = Depends(get_db),
):
    """Xem thông tin hồ sơ khuôn mặt của chính mình (Chức năng 10)."""
    return face_profile_service.get_my_face_profile(db=db, participant=current_user)


@router.post(
    "/me/face-profile/upload",
    response_model=FaceProfileResponse,
    status_code=status.HTTP_200_OK,
)
def upload_face_profile_endpoint(
    data: UploadFaceRequest,
    current_user: User = Depends(require_roles([ROLE_PARTICIPANT])),
    db: Session = Depends(get_db),
    face_engine: BaseFaceEngine = Depends(get_face_engine),
):
    """Tải ảnh khuôn mặt lên đăng ký hồ sơ (BR-24, BR-26)."""
    return face_profile_service.upload_face_profile(
        db=db,
        participant=current_user,
        data=data,
        face_engine=face_engine,
    )


@router.post(
    "/me/face-profile/liveness",
    response_model=EnrollLivenessResponse,
    status_code=status.HTTP_200_OK,
)
def enroll_liveness_endpoint(
    data: EnrollLivenessRequest,
    current_user: User = Depends(require_roles([ROLE_PARTICIPANT])),
    db: Session = Depends(get_db),
    liveness_engine: BaseLivenessEngine = Depends(get_liveness_engine),
    face_engine: BaseFaceEngine = Depends(get_face_engine),
    x_client_rtt_ms: Optional[str] = Header(default=None, alias="X-Client-Rtt-Ms"),
):
    """Thử thách chống giả mạo khi gửi hồ sơ khuôn mặt (BR-25)."""
    t0 = time.perf_counter()
    res = face_profile_service.process_enroll_liveness(
        db=db,
        participant=current_user,
        data=data,
        liveness_engine=liveness_engine,
        face_engine=face_engine,
    )
    server_ms = round((time.perf_counter() - t0) * 1000, 2)
    ghi_luot(
        loai="LIVENESS",
        outcome=res.outcome,
        latency_ms=res.latency_ms,
        server_ms=server_ms,
        session_id=None,
        challenge_type=res.challenge.type if res.challenge else None,
        client_rtt_prev_ms=parse_client_rtt(x_client_rtt_ms),
        similarity_score=None,
    )
    return res


@router.post(
    "/me/face-profile",
    response_model=FaceProfileResponse,
    status_code=status.HTTP_200_OK,
)
def submit_live_face_profile_endpoint(
    data: SubmitFaceRequest,
    current_user: User = Depends(require_roles([ROLE_PARTICIPANT])),
    db: Session = Depends(get_db),
    face_engine: BaseFaceEngine = Depends(get_face_engine),
):
    """Gửi ảnh chụp trực tiếp sau khi vượt qua thử thách chống giả mạo (BR-25)."""
    return face_profile_service.submit_live_face_profile(
        db=db,
        participant=current_user,
        data=data,
        face_engine=face_engine,
    )


@router.delete(
    "/me/face-profile",
    response_model=FaceProfileResponse,
    status_code=status.HTTP_200_OK,
)
def self_delete_face_profile_endpoint(
    current_user: User = Depends(require_roles([ROLE_PARTICIPANT])),
    db: Session = Depends(get_db),
):
    """Người tham gia tự xóa dữ liệu khuôn mặt và rút quyền đồng ý (BR-28)."""
    return face_profile_service.self_delete_face_profile(db=db, participant=current_user)


# =========================================================================
# Endpoints cho Quản trị viên (ADMIN)
# =========================================================================


@router.get(
    "/face-profiles",
    response_model=FaceProfilePageResponse,
)
def list_face_profiles_admin_endpoint(
    params: PaginationParams = Depends(),
    status: Optional[str] = Query(default=None),
    admin: User = Depends(require_roles([ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Quản trị viên xem danh sách hồ sơ khuôn mặt có phân trang (BR-27)."""
    return face_profile_service.list_face_profiles_admin(
        db=db,
        page=params.page,
        page_size=params.page_size,
        status_filter=status,
        search=params.search,
        sort=params.sort,
    )


@router.post(
    "/face-profiles/{user_id}/disable",
    response_model=FaceProfileResponse,
    status_code=status.HTTP_200_OK,
)
def disable_face_profile_admin_endpoint(
    user_id: str,
    data: DisableFaceProfileRequest,
    admin: User = Depends(require_roles([ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Quản trị viên vô hiệu hóa hồ sơ khuôn mặt (BR-27)."""
    return face_profile_service.disable_face_profile_admin(
        db=db,
        admin=admin,
        user_id=user_id,
        reason=data.reason,
    )


@router.delete(
    "/face-profiles/{user_id}",
    response_model=FaceProfileResponse,
    status_code=status.HTTP_200_OK,
)
def delete_face_profile_admin_endpoint(
    user_id: str,
    data: DeleteFaceProfileAdminRequest,
    admin: User = Depends(require_roles([ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Quản trị viên xóa hồ sơ khuôn mặt của người dùng (BR-27)."""
    return face_profile_service.delete_face_profile_admin(
        db=db,
        admin=admin,
        user_id=user_id,
        reason=data.reason,
    )


@router.get(
    "/admin/face-verifications",
    response_model=List[FaceVerificationResponse],
)
def get_admin_face_verifications_endpoint(
    admin: User = Depends(require_roles([ROLE_ADMIN])),
    db: Session = Depends(get_db),
):
    """Quản trị viên xem danh sách hàng chờ xác minh hồ sơ khuôn mặt."""
    return face_profile_service.get_admin_face_verifications(db=db)
