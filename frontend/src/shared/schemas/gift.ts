import { z } from 'zod';
import { ATTENDANCE_STATUS } from '@/shared/constants/attendance';
import { idSchema, isoDateTimeSchema, reasonSchema } from './common';

/**
 * Tong quan qua tang su kien — docs/08 muc 7, BR-55.
 * quantity: null neu khong gioi han; remaining: null neu khong gioi han.
 */
export const giftSummarySchema = z.object({
  quantity: z.number().int().positive().nullable(),
  given: z.number().int().nonnegative(),
  remaining: z.number().int().nullable(),
});

export type GiftSummary = z.infer<typeof giftSummarySchema>;

/**
 * Thong tin mot dong nguoi tham gia trong danh sach qua tang.
 * Dung 8 truong camelCase khop backend GiftRowResponse. Khong email, khong MSSV.
 */
export const giftRowSchema = z.object({
  participantId: idSchema,
  fullName: z.string(),
  organization: z.string(),
  isGuest: z.boolean(),
  attendanceStatus: z.enum(ATTENDANCE_STATUS),
  giftReceived: z.boolean(),
  givenAt: isoDateTimeSchema.nullable(),
  givenByName: z.string().nullable(),
});

export type GiftRow = z.infer<typeof giftRowSchema>;

/** Phan hoi danh sach qua tang su kien (GET /events/:id/gifts). */
export const giftListSchema = z.object({
  summary: giftSummarySchema,
  rows: z.array(giftRowSchema),
});

export type GiftList = z.infer<typeof giftListSchema>;

/** Body gui len khi phat qua (POST /events/:id/gifts). */
export const giveGiftSchema = z.object({
  participantId: idSchema,
});

export type GiveGiftInput = z.infer<typeof giveGiftSchema>;

/** Body gui len khi thu hoi/bo danh dau nhan qua (DELETE /events/:id/gifts/:participantId). */
export const revokeGiftSchema = z.object({
  reason: reasonSchema,
});

export type RevokeGiftInput = z.infer<typeof revokeGiftSchema>;
