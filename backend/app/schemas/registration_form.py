"""Biểu mẫu đăng ký theo mẫu thật của trường (docs/09 mục 4, BR-80..BR-86).

Ba lớp ô: cố định (Họ tên, Email, Đơn vị, SĐT — giữ như cũ) · ô chuẩn bật / tắt · câu hỏi riêng (tối đa 10).
Lưu ở `events.registration_form` dạng `model_dump(mode="json")` (khóa snake_case); trả ra camelCase.
"""

import re
from typing import Dict, List, Literal, Optional, Union

from pydantic import Field, field_validator, model_validator

from app.schemas.base import ApiSchema

# Ô chuẩn (rút từ 6 biểu mẫu thật 26/11) — khớp STANDARD_FIELD ở frontend/src/shared/constants/registrationForm.ts
StandardFieldKey = Literal["studentCode", "className", "faculty", "major", "position", "club"]
FieldMode = Literal["OFF", "OPTIONAL", "REQUIRED"]
QuestionType = Literal["SHORT", "PARAGRAPH", "SINGLE", "MULTI"]

MAX_QUESTIONS = 10
MAX_OPTIONS = 15
MAX_LABEL = 200
MAX_OPTION = 100
MAX_THANK_YOU = 500
MAX_SHORT_ANSWER = 255
MAX_PARAGRAPH_ANSWER = 2000
_ID_HOP_LE = re.compile(r"^[A-Za-z0-9_-]{1,40}$")


class FormQuestion(ApiSchema):
    """Một câu hỏi riêng. `id` do frontend sinh, ổn định qua các lần sửa (câu trả lời cũ trỏ theo id)."""

    id: str
    type: QuestionType
    label: str
    required: bool = False
    options: List[str] = Field(default_factory=list)
    allow_other: bool = False
    # BR-81: đã có người đăng ký thì câu cũ chỉ ẩn được, không xóa.
    hidden: bool = False

    @field_validator("id")
    @classmethod
    def validate_id(cls, v: str) -> str:
        if not _ID_HOP_LE.match(v):
            raise ValueError("Mã câu hỏi không hợp lệ")
        return v

    @field_validator("label")
    @classmethod
    def validate_label(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Nhập nội dung câu hỏi")
        if len(v) > MAX_LABEL:
            raise ValueError(f"Câu hỏi tối đa {MAX_LABEL} ký tự")
        return v

    @field_validator("options")
    @classmethod
    def validate_options(cls, v: List[str]) -> List[str]:
        sach = [o.strip() for o in v]
        if any(not o for o in sach):
            raise ValueError("Lựa chọn không được để trống")
        if any(len(o) > MAX_OPTION for o in sach):
            raise ValueError(f"Mỗi lựa chọn tối đa {MAX_OPTION} ký tự")
        if len(sach) > MAX_OPTIONS:
            raise ValueError(f"Tối đa {MAX_OPTIONS} lựa chọn")
        if len(set(sach)) != len(sach):
            raise ValueError("Các lựa chọn không được trùng nhau")
        return sach

    @model_validator(mode="after")
    def validate_type(self) -> "FormQuestion":
        co_lua_chon = self.type in ("SINGLE", "MULTI")
        if co_lua_chon and len(self.options) < 2:
            raise ValueError("Câu chọn một / chọn nhiều cần ít nhất 2 lựa chọn")
        if not co_lua_chon and (self.options or self.allow_other):
            raise ValueError("Câu trả lời ngắn / đoạn văn không có lựa chọn")
        return self


class RegistrationFormConfig(ApiSchema):
    """Cấu hình biểu mẫu của một sự kiện. `version` do MÁY CHỦ đặt (tăng mỗi lần đổi), giá trị gửi lên bị bỏ qua."""

    fields: Dict[StandardFieldKey, FieldMode] = Field(default_factory=dict)
    questions: List[FormQuestion] = Field(default_factory=list)
    thank_you: Optional[str] = None
    version: int = 1

    @field_validator("questions")
    @classmethod
    def validate_questions(cls, v: List[FormQuestion]) -> List[FormQuestion]:
        if len(v) > MAX_QUESTIONS:
            raise ValueError(f"Tối đa {MAX_QUESTIONS} câu hỏi riêng")
        ids = [q.id for q in v]
        if len(set(ids)) != len(ids):
            raise ValueError("Mã câu hỏi bị trùng")
        return v

    @field_validator("thank_you")
    @classmethod
    def validate_thank_you(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        v = v.strip()
        if len(v) > MAX_THANK_YOU:
            raise ValueError(f"Lời cảm ơn tối đa {MAX_THANK_YOU} ký tự")
        return v or None


AnswerValue = Union[str, List[str]]


class FormAnswers(ApiSchema):
    """Câu trả lời gửi lên. Kiểm theo cấu hình của sự kiện ở services/bieu_mau_dang_ky.py (BR-83)."""

    fields: Dict[str, str] = Field(default_factory=dict)
    answers: Dict[str, AnswerValue] = Field(default_factory=dict)


class StoredFormAnswers(FormAnswers):
    """Câu trả lời đã lưu, kèm phiên bản biểu mẫu lúc gửi (BR-80)."""

    version: int = 1
