/**
 * Bieu mau dang ky theo mau that cua truong (docs/09 muc 4) — khop backend `app/schemas/registration_form.py`
 * va `app/services/bieu_mau_dang_ky.py`.
 */

/** O chuan bat / tat (rut tu 6 bieu mau that 26/11). Thu tu = thu tu hien tren bieu mau. */
export const STANDARD_FIELD = {
  studentCode: 'studentCode',
  className: 'className',
  faculty: 'faculty',
  major: 'major',
  position: 'position',
  club: 'club',
} as const;

export type StandardField = (typeof STANDARD_FIELD)[keyof typeof STANDARD_FIELD];

export const STANDARD_FIELD_ORDER: readonly StandardField[] = Object.values(STANDARD_FIELD);

export const STANDARD_FIELD_LABEL: Record<StandardField, string> = {
  studentCode: 'MSSV',
  className: 'Lớp / Chi đoàn',
  faculty: 'Khoa',
  major: 'Ngành',
  position: 'Chức vụ',
  club: 'CLB / Đội, nhóm',
};

export const FIELD_MODE = {
  OFF: 'OFF',
  OPTIONAL: 'OPTIONAL',
  REQUIRED: 'REQUIRED',
} as const;

export type FieldMode = (typeof FIELD_MODE)[keyof typeof FIELD_MODE];

export const FIELD_MODE_LABEL: Record<FieldMode, string> = {
  OFF: 'Tắt',
  OPTIONAL: 'Không bắt buộc',
  REQUIRED: 'Bắt buộc',
};

export const QUESTION_TYPE = {
  SHORT: 'SHORT',
  PARAGRAPH: 'PARAGRAPH',
  SINGLE: 'SINGLE',
  MULTI: 'MULTI',
} as const;

export type QuestionType = (typeof QUESTION_TYPE)[keyof typeof QUESTION_TYPE];

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  SHORT: 'Trả lời ngắn',
  PARAGRAPH: 'Đoạn văn',
  SINGLE: 'Chọn một',
  MULTI: 'Chọn nhiều',
};

/** Khoa cua truong (bieu mau tap huan CD03, 26/11) — o "Khoa" la chon mot trong danh sach nay. */
export const FACULTIES = [
  'Kiến trúc',
  'Thiết kế nội thất',
  'Kinh tế',
  'Ngoại ngữ',
  'Công nghệ Kỹ thuật Điện - Điện tử',
  'Công nghệ thông tin',
  'Du lịch',
  'Xây dựng',
] as const;

export const FORM_LIMIT = {
  questions: 10,
  options: 15,
  label: 200,
  option: 100,
  thankYou: 500,
  shortAnswer: 255,
  paragraphAnswer: 2000,
} as const;
