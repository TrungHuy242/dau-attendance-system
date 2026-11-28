import { z } from 'zod';
import { API_ERROR_CODE } from '@/shared/constants/errors';

/** ISO 8601 co mui gio. FE hien thi bang Day.js, khong tu cong tru gio. */
export const isoDateTimeSchema = z.iso.datetime({ offset: true });

/** Dinh danh dang chuoi do backend sinh. */
export const idSchema = z.string().min(1);

/**
 * Ly do bat buoc cho moi thao tac co nhan 📝 trong ma tran phan quyen (docs/04 muc 4).
 * Toi thieu 5 ky tu de chan ly do kieu "ok", "x".
 */
export const reasonSchema = z
  .string()
  .trim()
  .min(5, 'Nhập lý do, tối thiểu 5 ký tự')
  .max(300, 'Lý do tối đa 300 ký tự');

/**
 * N12 (28/11/2026): ly do chu TUY CHON cua check-in / check-out / vao lai thu cong (nguyen nhan van bat buoc).
 * Rong = khong ghi; may chu luu NULL.
 */
export const optionalReasonSchema = z.string().trim().max(300, 'Lý do tối đa 300 ký tự');

/** Bao loi chung cho moi ma 4xx/5xx. */
export const apiErrorSchema = z.object({
  code: z.enum(API_ERROR_CODE),
  message: z.string(),
  /** Loi theo tung truong cua form: { email: "Email da ton tai" } */
  details: z.record(z.string(), z.string()).optional(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

/** Bao phan trang cho moi endpoint danh sach. */
export function paginatedSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
  });
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Tham so chung: ?page=1&pageSize=20&search=&sort=field:asc */
export const listQuerySchema = z.object({
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().max(200).default(20),
  search: z.string().trim().optional(),
  sort: z
    .string()
    .regex(/^[a-zA-Z][a-zA-Z0-9]*:(asc|desc)$/, 'Định dạng sắp xếp phải là "truong:asc"')
    .optional(),
});

export type ListQuery = z.infer<typeof listQuerySchema>;

/** Than request chi chua ly do — dung cho disable / delete / xoa su kien. */
export const reasonOnlyRequestSchema = z.object({ reason: reasonSchema });

export type ReasonOnlyRequest = z.infer<typeof reasonOnlyRequestSchema>;
