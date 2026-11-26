"""Kiểm câu trả lời và kiểm sửa biểu mẫu đăng ký (docs/09 mục 4, BR-80..BR-83). Hàm THUẦN, không đụng CSDL.

Máy chủ kiểm lại TOÀN BỘ (BR-83): ô bắt buộc, lựa chọn có nằm trong danh sách không, độ dài tối đa — không tin
frontend. Lỗi trả theo từng ô: khóa `field.<tên ô>` / `question.<id câu hỏi>` để frontend gắn đúng chỗ.
"""

from typing import Dict, List, Optional, Tuple

from app.core.errors import BusinessRuleException, ValidationException
from app.schemas.registration_form import (
    MAX_PARAGRAPH_ANSWER,
    MAX_SHORT_ANSWER,
    FormAnswers,
    RegistrationFormConfig,
)

# Nhãn ô chuẩn — khớp STANDARD_FIELD_LABEL ở frontend
STANDARD_FIELD_LABEL: Dict[str, str] = {
    "studentCode": "MSSV",
    "className": "Lớp / Chi đoàn",
    "faculty": "Khoa",
    "major": "Ngành",
    "position": "Chức vụ",
    "club": "CLB / Đội, nhóm",
}
STANDARD_FIELD_ORDER = tuple(STANDARD_FIELD_LABEL.keys())

# Khoa của trường (biểu mẫu tập huấn CĐ03, 26/11) — ô "Khoa" là chọn một trong danh sách này.
FACULTIES: Tuple[str, ...] = (
    "Kiến trúc",
    "Thiết kế nội thất",
    "Kinh tế",
    "Ngoại ngữ",
    "Công nghệ Kỹ thuật Điện - Điện tử",
    "Công nghệ thông tin",
    "Du lịch",
    "Xây dựng",
)

MSG_BAT_BUOC = "Câu này bắt buộc"
MSG_KHONG_HOP_LE = "Lựa chọn không hợp lệ"


def doc_cau_hinh(raw: Optional[dict]) -> Optional[RegistrationFormConfig]:
    return RegistrationFormConfig.model_validate(raw) if raw else None


def co_o_them(cfg: Optional[RegistrationFormConfig]) -> bool:
    """Biểu mẫu có ô nào ngoài các ô cố định không (để frontend biết có cần hiện biểu mẫu khi đã đăng nhập)."""
    if cfg is None:
        return False
    return any(m != "OFF" for m in cfg.fields.values()) or any(not q.hidden for q in cfg.questions)


def kiem_cau_tra_loi(raw_cfg: Optional[dict], data: Optional[FormAnswers]) -> Optional[dict]:
    """Câu trả lời -> dạng lưu `{"version", "fields", "answers"}`; sai -> ValidationException theo từng ô.

    Bỏ qua (không lưu) giá trị của ô đang TẮT và câu đang ẨN / không tồn tại: người gửi không được nhét thêm dữ liệu
    ngoài biểu mẫu. Không có biểu mẫu và không có gì gửi lên -> None.
    """
    cfg = doc_cau_hinh(raw_cfg)
    data = data or FormAnswers()
    if cfg is None:
        return None

    loi: Dict[str, str] = {}
    fields: Dict[str, str] = {}
    for khoa in STANDARD_FIELD_ORDER:
        mode = cfg.fields.get(khoa, "OFF")
        if mode == "OFF":
            continue
        gia_tri = (data.fields.get(khoa) or "").strip()
        if not gia_tri:
            if mode == "REQUIRED":
                loi[f"field.{khoa}"] = MSG_BAT_BUOC
            continue
        if len(gia_tri) > MAX_SHORT_ANSWER:
            loi[f"field.{khoa}"] = f"Tối đa {MAX_SHORT_ANSWER} ký tự"
        elif khoa == "faculty" and gia_tri not in FACULTIES:
            loi[f"field.{khoa}"] = MSG_KHONG_HOP_LE
        else:
            fields[khoa] = gia_tri

    answers: Dict[str, object] = {}
    for q in cfg.questions:
        if q.hidden:
            continue
        khoa_loi = f"question.{q.id}"
        tho = data.answers.get(q.id)
        if q.type in ("SHORT", "PARAGRAPH", "SINGLE"):
            if isinstance(tho, list):
                loi[khoa_loi] = MSG_KHONG_HOP_LE
                continue
            gia_tri = (tho or "").strip()
            if not gia_tri:
                if q.required:
                    loi[khoa_loi] = MSG_BAT_BUOC
                continue
            toi_da = MAX_PARAGRAPH_ANSWER if q.type == "PARAGRAPH" else MAX_SHORT_ANSWER
            if len(gia_tri) > toi_da:
                loi[khoa_loi] = f"Tối đa {toi_da} ký tự"
            elif q.type == "SINGLE" and gia_tri not in q.options and not q.allow_other:
                loi[khoa_loi] = MSG_KHONG_HOP_LE
            else:
                answers[q.id] = gia_tri
        else:  # MULTI
            ds = tho if isinstance(tho, list) else ([tho] if isinstance(tho, str) and tho.strip() else [])
            sach: List[str] = []
            for x in ds:
                x = (x or "").strip()
                if x and x not in sach:
                    sach.append(x)
            if not sach:
                if q.required:
                    loi[khoa_loi] = MSG_BAT_BUOC
                continue
            ngoai = [x for x in sach if x not in q.options]
            if len(ngoai) > (1 if q.allow_other else 0) or any(len(x) > MAX_SHORT_ANSWER for x in sach):
                loi[khoa_loi] = MSG_KHONG_HOP_LE
            else:
                answers[q.id] = sach

    if loi:
        raise ValidationException(message="Biểu mẫu đăng ký chưa hợp lệ. Vui lòng kiểm tra lại.", details=loi)
    return {"version": cfg.version, "fields": fields, "answers": answers}


def chuan_bi_cau_hinh_moi(
    cu_raw: Optional[dict], moi: Optional[RegistrationFormConfig], co_dang_ky: bool
) -> Optional[dict]:
    """Cấu hình gửi lên -> dạng lưu, đặt `version` (tăng khi nội dung đổi) và giữ BR-81.

    BR-81: đã có người đăng ký thì câu hỏi cũ KHÔNG được xóa hay đổi kiểu (chỉ ẩn), để câu trả lời cũ còn đọc được.
    """
    cu = doc_cau_hinh(cu_raw)
    if moi is None:
        if cu is not None and co_dang_ky and cu.questions:
            raise BusinessRuleException(message="Đã có người đăng ký: không gỡ biểu mẫu có câu hỏi, chỉ ẩn từng câu được.")
        return None

    if cu is not None and co_dang_ky:
        moi_theo_id = {q.id: q for q in moi.questions}
        for q in cu.questions:
            q_moi = moi_theo_id.get(q.id)
            if q_moi is None:
                raise BusinessRuleException(
                    message=f'Đã có người đăng ký: không xóa câu hỏi "{q.label}", chỉ ẩn được.'
                )
            if q_moi.type != q.type:
                raise BusinessRuleException(message=f'Đã có người đăng ký: không đổi kiểu câu hỏi "{q.label}".')

    noi_dung_moi = moi.model_dump(mode="json", exclude={"version"})
    if cu is None:
        version = 1
    else:
        version = cu.version + (1 if cu.model_dump(mode="json", exclude={"version"}) != noi_dung_moi else 0)
    return {**noi_dung_moi, "version": version}


def cot_xuat(raw_cfg: Optional[dict]) -> List[Tuple[str, str]]:
    """Các cột thêm của file xuất danh sách đăng ký (BR-85): [(khóa, tiêu đề)]. Ô chuẩn đang bật + MỌI câu hỏi."""
    cfg = doc_cau_hinh(raw_cfg)
    if cfg is None:
        return []
    cot = [(f"field.{k}", STANDARD_FIELD_LABEL[k]) for k in STANDARD_FIELD_ORDER if cfg.fields.get(k, "OFF") != "OFF"]
    cot += [(f"question.{q.id}", q.label + (" (đã ẩn)" if q.hidden else "")) for q in cfg.questions]
    return cot


def gia_tri_xuat(stored: Optional[dict], khoa: str) -> str:
    """Giá trị một ô trong file xuất; chọn nhiều nối bằng '; '."""
    if not stored:
        return ""
    loai, _, ten = khoa.partition(".")
    nguon = stored.get("fields" if loai == "field" else "answers") or {}
    v = nguon.get(ten)
    if isinstance(v, list):
        return "; ".join(str(x) for x in v)
    return str(v) if v else ""
