import { z } from 'zod';
import { INVITATION_STATUS } from '@/shared/constants/events';
import { idSchema, isoDateTimeSchema } from './common';

/**
 * Thong tin mot khach moi su kien — docs/08 muc 7, BR-54.
 * 11 truong camelCase khop backend InvitationResponse. `checkedInAt` / `checkedOutAt` (docs/09 muc 7): gio VAO dau
 * tien va gio RA khi dang o ngoai; chi danh sach GET tinh, phan hoi them / sua de null.
 * Email nullable vi OPERATIONS chi thay null.
 */
export const invitationSchema = z.object({
  id: idSchema,
  eventId: idSchema,
  fullName: z.string(),
  email: z.string().nullable(),
  organization: z.string(),
  note: z.string().nullable(),
  status: z.enum(INVITATION_STATUS),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  checkedInAt: isoDateTimeSchema.nullable().default(null),
  checkedOutAt: isoDateTimeSchema.nullable().default(null),
});

export type Invitation = z.infer<typeof invitationSchema>;

/** Body them mot khach moi (POST /events/:id/invitations). */
export const addInvitationSchema = z.object({
  fullName: z.string().trim().min(1, 'Họ tên không được để trống').max(255, 'Tối đa 255 ký tự'),
  email: z.string().trim().email('Email không đúng định dạng').max(255, 'Tối đa 255 ký tự'),
  organization: z.string().trim().min(1, 'Đơn vị không được để trống').max(255, 'Tối đa 255 ký tự'),
  note: z.string().trim().max(255, 'Ghi chú tối đa 255 ký tự').optional().or(z.literal('')),
});

export type AddInvitationInput = z.infer<typeof addInvitationSchema>;

/** Body sua khach moi (PATCH /events/:id/invitations/:invitationId). Moi truong tuy chon. */
export const updateInvitationSchema = z.object({
  fullName: z.string().trim().min(1, 'Họ tên không được để trống').max(255, 'Tối đa 255 ký tự').optional(),
  email: z.string().trim().email('Email không đúng định dạng').max(255, 'Tối đa 255 ký tự').optional(),
  organization: z.string().trim().min(1, 'Đơn vị không được để trống').max(255, 'Tối đa 255 ký tự').optional(),
  note: z.string().trim().max(255, 'Ghi chú tối đa 255 ký tự').nullable().optional(),
});

export type UpdateInvitationInput = z.infer<typeof updateInvitationSchema>;

/** Mot dong nhap trong file CSV — de chuoi long de mot dong sai khong lam hong ca request. */
export const invitationImportRowSchema = z.object({
  fullName: z.string().default(''),
  email: z.string().default(''),
  organization: z.string().default(''),
  note: z.string().optional(),
});

export type InvitationImportRow = z.infer<typeof invitationImportRowSchema>;

/** Body nhap danh sach khach moi (POST /events/:id/invitations/import) toi da 200 dong. */
export const importInvitationsSchema = z.object({
  rows: z.array(invitationImportRowSchema).max(200, 'Tối đa 200 dòng mỗi lần nhập'),
});

export type ImportInvitationsInput = z.infer<typeof importInvitationsSchema>;

/** Dong bi bo qua khi nhap khach moi kem ly do tieng Viet. */
export const invitationImportSkippedItemSchema = z.object({
  index: z.number().int().positive(),
  // Backend Optional[str]: dong thieu email tra `null` — khong nullable thi man ket qua nhap vo khi chay may chu that.
  email: z.string().nullable(),
  reason: z.string(),
});

export type InvitationImportSkippedItem = z.infer<typeof invitationImportSkippedItemSchema>;

/** Ket qua nhap danh sach khach moi. */
export const invitationImportResultSchema = z.object({
  created: z.number().int().nonnegative(),
  skipped: z.array(invitationImportSkippedItemSchema),
});

export type InvitationImportResult = z.infer<typeof invitationImportResultSchema>;
