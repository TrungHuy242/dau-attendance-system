import { z } from 'zod';
import { FIELD_MODE, FORM_LIMIT, QUESTION_TYPE, STANDARD_FIELD } from '@/shared/constants/registrationForm';

/**
 * Bieu mau dang ky cua mot su kien (docs/09 muc 4, BR-80). May chu kiem lai toan bo (BR-83) — schema o day de
 * nguoi tao su kien biet sai som va de doc phan hoi.
 */
export const formQuestionSchema = z
  .object({
    /** On dinh qua cac lan sua: cau tra loi cu tro theo id (BR-81). */
    id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
    type: z.enum(QUESTION_TYPE),
    label: z.string().trim().min(1, 'Nhập nội dung câu hỏi').max(FORM_LIMIT.label, `Tối đa ${FORM_LIMIT.label} ký tự`),
    required: z.boolean(),
    options: z.array(z.string().trim().min(1, 'Lựa chọn không được để trống').max(FORM_LIMIT.option)).max(FORM_LIMIT.options),
    allowOther: z.boolean(),
    /** Da co nguoi dang ky thi cau cu chi an duoc, khong xoa (BR-81). */
    hidden: z.boolean(),
  })
  .refine((q) => (q.type === 'SINGLE' || q.type === 'MULTI' ? q.options.length >= 2 : q.options.length === 0 && !q.allowOther), {
    message: 'Câu chọn một / chọn nhiều cần ít nhất 2 lựa chọn',
    path: ['options'],
  })
  .refine((q) => new Set(q.options).size === q.options.length, { message: 'Các lựa chọn không được trùng nhau', path: ['options'] });

export type FormQuestion = z.infer<typeof formQuestionSchema>;

export const registrationFormConfigSchema = z.object({
  fields: z.partialRecord(z.enum(STANDARD_FIELD), z.enum(FIELD_MODE)),
  questions: z.array(formQuestionSchema).max(FORM_LIMIT.questions, `Tối đa ${FORM_LIMIT.questions} câu hỏi`),
  thankYou: z.string().trim().max(FORM_LIMIT.thankYou, `Tối đa ${FORM_LIMIT.thankYou} ký tự`).nullable(),
  /** May chu dat, tang moi lan noi dung doi. Gui len bi bo qua. */
  version: z.number().int().positive(),
});

export type RegistrationFormConfig = z.infer<typeof registrationFormConfigSchema>;

export const formAnswersSchema = z.object({
  fields: z.record(z.string(), z.string()),
  answers: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
});

export type FormAnswers = z.infer<typeof formAnswersSchema>;

/** Cau tra loi da luu, kem phien ban bieu mau luc gui. Null voi Nhom Check-in (BR-84). */
export const storedFormAnswersSchema = formAnswersSchema.extend({ version: z.number().int().positive() });
export type StoredFormAnswers = z.infer<typeof storedFormAnswersSchema>;

export const EMPTY_FORM_ANSWERS: FormAnswers = { fields: {}, answers: {} };
