"""API Router cho Phiên check-in và Điểm danh thủ công (Chức năng 7)."""

import time
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, status
from sqlalchemy.orm import Session

from app.ai.chong_gia_mao_thu_dong import BasePassiveLivenessEngine, get_passive_liveness_engine
from app.ai.face_engine import BaseFaceEngine, get_face_engine
from app.ai.liveness import BaseLivenessEngine, get_liveness_engine
from app.api.deps import require_ban_to_chuc
from app.api.v1.khung_nhan_dien import doc_yeu_cau_nhan_dien
from app.core.do_so_lieu import ghi_luot, parse_client_rtt
from app.db.session import get_db
from app.models.user import User
from app.schemas.recognition import (
    RecognizeRequest,
    RecognizeResponse,
    SessionVerificationResponse,
    VerificationMatchResponse,
    VerificationMismatchRequest,
    VerificationMismatchResponse,
)
from app.schemas.session import (
    AttendanceChangeResponse,
    AttendanceMovementResponse,
    AttendanceRecordResponse,
    ManualAttendanceRequest,
    ManualMovementRequest,
    MovementAddRequest,
    MovementDeleteRequest,
    PatchAttendanceRequest,
    SessionCheckoutRequest,
    SessionLivenessRequest,
    SessionResponse,
)
from app.services import (
    identity_verification_service,
    ra_vao_service,
    recognition_service,
    session_service,
    sua_luot_service,
)

router = APIRouter(tags=["Phiên check-in"])



# 1. POST /events/{id}/session - ORGANIZER chủ sự kiện mở phiên check-in
@router.post(
    "/events/{id}/session",
    response_model=SessionResponse,
    status_code=status.HTTP_201_CREATED,
)
def open_session_endpoint(
    id: str,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Mở phiên check-in cho sự kiện (BR-10, BR-11)."""
    return session_service.open_session(db=db, organizer=organizer, event_id=id)


# 2. GET /sessions/{id} - ORGANIZER chủ sự kiện hoặc ADMIN xem chi tiết phiên
@router.get(
    "/sessions/{id}",
    response_model=SessionResponse,
)
def get_session_endpoint(
    id: str,
    user: User = Depends(require_ban_to_chuc(admin=True)),
    db: Session = Depends(get_db),
):
    """Chi tiết phiên check-in kèm thống kê 5 chỉ số."""
    return session_service.get_session(db=db, user=user, session_id=id)


# 3. GET /sessions/{id}/attendance - ORGANIZER chủ sự kiện hoặc ADMIN xem danh sách điểm danh
@router.get(
    "/sessions/{id}/attendance",
    response_model=List[AttendanceRecordResponse],
)
def get_session_attendance_endpoint(
    id: str,
    user: User = Depends(require_ban_to_chuc(admin=True)),
    db: Session = Depends(get_db),
):
    """Danh sách điểm danh của phiên, sắp theo họ tên tăng dần."""
    return session_service.get_session_attendance(db=db, user=user, session_id=id)


# GET /sessions/{id}/verifications - danh sách "Chờ xác minh" của phiên (BR-36)
@router.get("/sessions/{id}/verifications", response_model=List[SessionVerificationResponse])
def get_session_verifications_endpoint(
    id: str,
    user: User = Depends(require_ban_to_chuc(admin=True)),
    db: Session = Depends(get_db),
):
    return session_service.get_session_verifications(db=db, user=user, session_id=id)


# POST /sessions/{id}/verifications/{vid}/match - "Xác nhận đúng người" (Chức năng 13, BR-36)
@router.post(
    "/sessions/{id}/verifications/{vid}/match",
    response_model=VerificationMatchResponse,
    status_code=status.HTTP_200_OK,
)
def match_verification_endpoint(
    id: str,
    vid: str,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Xác minh giấy tờ: Khớp (hồ sơ thành ACTIVE, ghi bản ghi FACE, identityVerified = True)."""
    return identity_verification_service.match_identity_verification(
        db=db,
        organizer=organizer,
        session_id=id,
        verification_id=vid,
    )


# POST /sessions/{id}/verifications/{vid}/mismatch - "Không đúng người" (Chức năng 13, BR-36)
@router.post(
    "/sessions/{id}/verifications/{vid}/mismatch",
    response_model=VerificationMismatchResponse,
    status_code=status.HTTP_200_OK,
)
def mismatch_verification_endpoint(
    id: str,
    vid: str,
    data: VerificationMismatchRequest,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Xác minh giấy tờ: Không khớp (hồ sơ về NOT_ENROLLED, xóa đặc trưng, không tạo bản ghi)."""
    return identity_verification_service.mismatch_identity_verification(
        db=db,
        organizer=organizer,
        session_id=id,
        verification_id=vid,
        data=data,
    )


# POST /sessions/{id}/recognize - ORGANIZER chủ sự kiện nhận diện khuôn mặt điểm danh (Chức năng 12, BR-12..BR-16)
@router.post(
    "/sessions/{id}/recognize",
    response_model=RecognizeResponse,
    status_code=status.HTTP_200_OK,
)
def recognize_participant_face_endpoint(
    id: str,
    data: RecognizeRequest = Depends(doc_yeu_cau_nhan_dien),  # N13: nhị phân image/jpeg hoặc JSON
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
    face_engine: BaseFaceEngine = Depends(get_face_engine),
    liveness_engine: BaseLivenessEngine = Depends(get_liveness_engine),
    passive_engine: BasePassiveLivenessEngine = Depends(get_passive_liveness_engine),
    x_client_rtt_ms: Optional[str] = Header(default=None, alias="X-Client-Rtt-Ms"),
):
    """Nhận diện khuôn mặt tại sự kiện (BR-12..BR-16)."""
    t0 = time.perf_counter()
    res = recognition_service.recognize_participant_face(
        db=db,
        organizer=organizer,
        session_id=id,
        data=data,
        face_engine=face_engine,
        liveness_engine=liveness_engine,
        passive_engine=passive_engine,
    )
    server_ms = round((time.perf_counter() - t0) * 1000, 2)
    ghi_luot(
        loai="RECOGNIZE",
        outcome=res.outcome,
        latency_ms=res.latency_ms,
        server_ms=server_ms,
        session_id=id,
        challenge_type=res.challenge.type if res.challenge else None,
        client_rtt_prev_ms=parse_client_rtt(x_client_rtt_ms),
        similarity_score=res.diem_khung if res.diem_khung is not None else res.similarity_score,
        nguon="LAPTOP",
        huong=data.direction,
        ly_do=recognition_service.ma_ly_do(res.outcome, res.message),
    )
    return res


# 4. POST /sessions/{id}/attendance/manual - ORGANIZER chủ sự kiện điểm danh thủ công
@router.post(
    "/sessions/{id}/attendance/manual",
    response_model=AttendanceRecordResponse,
    status_code=status.HTTP_200_OK,
)
def manual_attendance_endpoint(
    id: str,
    data: ManualAttendanceRequest,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Điểm danh thủ công có nguyên nhân và lý do (BR-17, BR-18)."""
    return session_service.manual_attendance(
        db=db,
        organizer=organizer,
        session_id=id,
        data=data,
    )


# 5. POST /sessions/{id}/close - ORGANIZER chủ sự kiện đóng phiên
@router.post(
    "/sessions/{id}/close",
    response_model=SessionResponse,
    status_code=status.HTTP_200_OK,
)
def close_session_endpoint(
    id: str,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Đóng phiên check-in (chỉ khi đang OPEN)."""
    return session_service.close_session(db=db, organizer=organizer, session_id=id)


# PUT /sessions/{id}/liveness - Trưởng ban bật / tắt chống giả mạo của một cửa (docs/09 BR-74)
@router.put("/sessions/{id}/liveness", response_model=SessionResponse, status_code=status.HTTP_200_OK)
def set_session_liveness_endpoint(
    id: str,
    data: SessionLivenessRequest,
    user: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Tắt thì cửa đó nhận ra là ghi ngay, không thử thách (người đi qua không phải dừng). Mỗi lần đổi ghi nhật ký."""
    return session_service.set_session_liveness(db=db, user=user, session_id=id, data=data)


# PUT /sessions/{id}/checkout - Trưởng ban bật / tắt theo dõi check-out của phiên (docs/09 BR-79)
@router.put("/sessions/{id}/checkout", response_model=SessionResponse, status_code=status.HTTP_200_OK)
def set_session_checkout_endpoint(
    id: str,
    data: SessionCheckoutRequest,
    user: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Mặc định tắt (chỉ check-in). Bật thì có cửa RA, check-out thủ công, nhãn về sớm. Đã có lượt ra thì không tắt."""
    return session_service.set_session_checkout(db=db, user=user, session_id=id, data=data)


# 6. POST /sessions/{id}/confirm - ORGANIZER chủ sự kiện xác nhận danh sách
@router.post(
    "/sessions/{id}/confirm",
    response_model=SessionResponse,
    status_code=status.HTTP_200_OK,
)
def confirm_session_endpoint(
    id: str,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Xác nhận danh sách điểm danh (chỉ khi đang CLOSED)."""
    return session_service.confirm_session(db=db, organizer=organizer, session_id=id)


# 7. PATCH /attendance/{record_id} - ORGANIZER chủ sự kiện sửa kết quả điểm danh
@router.patch(
    "/attendance/{record_id}",
    response_model=AttendanceRecordResponse,
    status_code=status.HTTP_200_OK,
)
def patch_attendance_endpoint(
    record_id: str,
    data: PatchAttendanceRequest,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Sửa kết quả điểm danh sau khi phiên đã CONFIRMED (BR-18, BR-19)."""
    return session_service.patch_attendance(
        db=db,
        organizer=organizer,
        record_id=record_id,
        data=data,
    )


# 8. GET /attendance/{record_id}/changes - ORGANIZER chủ sự kiện hoặc ADMIN xem lịch sử sửa
@router.get(
    "/attendance/{record_id}/changes",
    response_model=List[AttendanceChangeResponse],
)
def get_attendance_changes_endpoint(
    record_id: str,
    user: User = Depends(require_ban_to_chuc(admin=True)),
    db: Session = Depends(get_db),
):
    """Xem danh sách lịch sử sửa đổi của bản ghi điểm danh (BR-19)."""
    return session_service.get_attendance_changes(
        db=db,
        user=user,
        record_id=record_id,
    )

# 9. POST /sessions/{id}/attendance/manual-movement - check-out / vào lại thủ công (docs/09 BR-63)
@router.post(
    "/sessions/{id}/attendance/manual-movement",
    response_model=AttendanceRecordResponse,
    status_code=status.HTTP_200_OK,
)
def manual_movement_endpoint(
    id: str,
    data: ManualMovementRequest,
    organizer: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Check-out (OUT) hoặc vào lại (IN) thủ công, bắt buộc nguyên nhân + lý do (BR-63)."""
    return ra_vao_service.manual_movement(db=db, organizer=organizer, session_id=id, data=data)


# 10. GET /attendance/{record_id}/movements - dòng thời gian ra / vào của một người (docs/09 mục 5)
@router.get(
    "/attendance/{record_id}/movements",
    response_model=List[AttendanceMovementResponse],
)
def get_attendance_movements_endpoint(
    record_id: str,
    user: User = Depends(require_ban_to_chuc(admin=True)),
    db: Session = Depends(get_db),
):
    """Lượt vào đầu tiên + các lượt ra / vào lại, theo thứ tự thời gian."""
    return ra_vao_service.get_attendance_movements(db=db, user=user, record_id=record_id)


# BR-67 — Trưởng ban thêm / xóa lượt ra / vào SAU khi phiên đã xác nhận (bắt buộc lý do, có lịch sử)
@router.post(
    "/attendance/{record_id}/movements",
    response_model=List[AttendanceMovementResponse],
    status_code=status.HTTP_201_CREATED,
)
def add_attendance_movement_endpoint(
    record_id: str,
    data: MovementAddRequest,
    user: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Trả dòng thời gian mới của người đó."""
    return sua_luot_service.them_luot(db=db, user=user, record_id=record_id, data=data)


@router.delete(
    "/attendance/{record_id}/movements/{movement_id}",
    response_model=List[AttendanceMovementResponse],
)
def delete_attendance_movement_endpoint(
    record_id: str,
    movement_id: str,
    data: MovementDeleteRequest,
    user: User = Depends(require_ban_to_chuc()),
    db: Session = Depends(get_db),
):
    """Xóa một lượt (không phải lượt check-in đầu tiên). Trả dòng thời gian mới."""
    return sua_luot_service.xoa_luot(db=db, user=user, record_id=record_id, movement_id=movement_id, data=data)
