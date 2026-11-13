"""Schemas dữ liệu cho Thành viên ban tổ chức sự kiện (Event Member)."""

from typing import Optional

from app.schemas.base import ApiSchema, UtcDateTime


class EventMemberResponse(ApiSchema):
    """Phản hồi thông tin thành viên ban tổ chức."""

    id: str
    user_id: str
    full_name: str
    organization: str
    team: str
    added_at: UtcDateTime


class EventMemberCandidateResponse(ApiSchema):
    """Ứng viên có thể thêm vào ban tổ chức (BR-51)."""

    id: str
    full_name: str
    email: str
    organization: str
    student_code: Optional[str] = None


class EventMemberCreateRequest(ApiSchema):
    """Body gửi lên khi thêm thành viên ban tổ chức."""

    user_id: str
    team: str


class EventMemberUpdateRequest(ApiSchema):
    """Body gửi lên khi đổi nhóm thành viên ban tổ chức."""

    team: str

