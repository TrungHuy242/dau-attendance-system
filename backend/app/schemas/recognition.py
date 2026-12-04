"""Schemas cho Nhận diện khuôn mặt tại sự kiện và Danh sách chờ xác minh (Chức năng 12, BR-12..BR-16, BR-36)."""

from typing import Literal, Optional

from pydantic import Field

from app.schemas.base import ApiSchema, UtcDateTime
from app.schemas.face_profile import ChallengeResponse
from app.schemas.session import AttendanceRecordResponse


class RecognizedParticipantBrief(ApiSchema):
    """Thông tin rút gọn của người tham gia được nhận ra (khớp recognizedParticipantSchema).
    
    Chỉ 3 trường: id, fullName, organization. Không email, MSSV, SĐT (SEC-02).
    """

    id: str
    full_name: str
    organization: str


class RecognizeRequest(ApiSchema):
    """Body gửi lên khi nhận diện tại sự kiện (POST /sessions/{id}/recognize)."""

    image_base64: str = ""
    challenge_id: Optional[str] = None
    # Hướng của TRẠM gửi khung hình (docs/09 mục 3). Mặc định IN: màn check-in cũ không gửi trường này vẫn chạy
    # đúng như trước. Ở pha 2, máy chủ dùng hướng đã lưu trong thử thách, không dùng trường này.
    direction: Literal["IN", "OUT"] = "IN"


class RecognizeResponse(ApiSchema):
    """Phản hồi nhận diện tại sự kiện (khớp recognizeResponseSchema: luôn đủ 9 trường).
    
    Quy tắc nghiệp vụ:
    - participant khác null khi và chỉ khi outcome là ACCEPTED, ALREADY_RECORDED hoặc NEEDS_VERIFICATION.
    - record khác null khi và chỉ khi ACCEPTED hoặc ALREADY_RECORDED.
    - challenge khác null khi và chỉ khi CHALLENGE_PENDING.
    - verificationId khác null khi và chỉ khi NEEDS_VERIFICATION.
    """

    outcome: str
    participant: Optional[RecognizedParticipantBrief] = None
    similarity_score: Optional[float] = None
    liveness_passed: Optional[bool] = None
    latency_ms: int
    message: str
    record: Optional[AttendanceRecordResponse] = None
    challenge: Optional[ChallengeResponse] = None
    verification_id: Optional[str] = None
    # CHỈ cho tệp đo (không vào JSON): điểm của CHÍNH khung này. ALREADY_RECORDED trả `similarity_score` của lần check-in
    # đầu; tệp đo cần điểm khung hiện tại để chốt ngưỡng (đo thực địa 04/12/2026).
    diem_khung: Optional[float] = Field(default=None, exclude=True)


class SessionVerificationResponse(ApiSchema):
    """Một dòng trong danh sách chờ xác minh của phiên (GET /sessions/{id}/verifications).
    
    Khớp identityVerificationSchema: đúng 6 trường strict (id, sessionId, fullName, organization, createdAt, status).
    """

    id: str
    session_id: str
    full_name: str
    organization: str
    created_at: UtcDateTime
    status: str


class VerificationMatchResponse(ApiSchema):
    """Phản hồi khi xác minh giấy tờ khớp (POST /sessions/{id}/verifications/{vid}/match).
    
    Đúng 2 khóa ở cấp ngoài cùng: verification và record (khớp verificationMatchResponseSchema).
    """

    verification: SessionVerificationResponse
    record: AttendanceRecordResponse


class VerificationMismatchRequest(ApiSchema):
    """Body gửi lên khi xác minh giấy tờ không khớp (POST /sessions/{id}/verifications/{vid}/mismatch)."""

    reason: str = ""


class VerificationMismatchResponse(ApiSchema):
    """Phản hồi khi xác minh giấy tờ không khớp (POST /sessions/{id}/verifications/{vid}/mismatch).
    
    Đúng 1 khóa ở cấp ngoài cùng: verification.
    """

    verification: SessionVerificationResponse
