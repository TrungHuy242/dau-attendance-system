import { z } from 'zod';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { idSchema, isoDateTimeSchema } from './common';

export const sessionStatsSchema = z.object({
  total: z.number().int().nonnegative(),
  present: z.number().int().nonnegative(),
  absent: z.number().int().nonnegative(),
  byFace: z.number().int().nonnegative(),
  byManual: z.number().int().nonnegative(),
});

export type SessionStats = z.infer<typeof sessionStatsSchema>;

export const sessionSchema = z.object({
  id: idSchema,
  classSectionId: idSchema,
  classSectionCode: z.string().min(1),
  classSectionName: z.string().min(1),
  /**
   * Giang vien DA MO buoi nay, chup lai tai thoi diem mo.
   *
   * KHONG doc qua `classSection.lecturerId` luc hien thi: phan cong co the doi
   * giua hoc ky, va khi do moi buoi da dien ra se hien ten nguoi khong he day
   * buoi do. Audit Log ghi viec doi phan cong, con day ghi su that lich su.
   * Them 22/09/2026, ngoai pham vi STEP5 muc 2.
   */
  lecturerId: idSchema.nullable(),
  lecturerName: z.string().nullable(),
  status: z.enum(SESSION_STATUS),
  openedAt: isoDateTimeSchema,
  closedAt: isoDateTimeSchema.nullable(),
  confirmedAt: isoDateTimeSchema.nullable(),
  stats: sessionStatsSchema,
});

export type Session = z.infer<typeof sessionSchema>;

/** POST /sessions — chi GV phu trach; toi da 1 buoi OPEN moi lop. */
export const createSessionRequestSchema = z.object({
  classSectionId: idSchema,
});

export type CreateSessionRequest = z.infer<typeof createSessionRequestSchema>;
