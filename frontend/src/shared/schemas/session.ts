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
  /** So tiet cua buoi nay. STEP5 muc 2 ghi khoang 3-5; rang buoc do dat o request tao buoi. */
  periods: z.number().int().positive(),
  status: z.enum(SESSION_STATUS),
  /** BR-25 — mac dinh tat, GV bat cho tung buoi. */
  presenceTrackingEnabled: z.boolean(),
  /** Phu luc A.3 #11 — null khi buoi khong bat theo doi ra/vao. */
  roomId: idSchema.nullable(),
  openedAt: isoDateTimeSchema,
  closedAt: isoDateTimeSchema.nullable(),
  confirmedAt: isoDateTimeSchema.nullable(),
  stats: sessionStatsSchema,
});

export type Session = z.infer<typeof sessionSchema>;

/** POST /sessions — BR-01 chi GV duoc phan cong; BR-02 toi da 1 buoi OPEN moi lop. */
export const createSessionRequestSchema = z.object({
  classSectionId: idSchema,
  periods: z
    .number()
    .int()
    .min(3, 'So tiet mot buoi tu 3 den 5')
    .max(5, 'So tiet mot buoi tu 3 den 5'),
  presenceTrackingEnabled: z.boolean().default(false),
  /** Can thiet khi bat theo doi ra/vao, vi con phai nap cau hinh camera cua phong. */
  roomId: idSchema.nullable().default(null),
});

export type CreateSessionRequest = z.infer<typeof createSessionRequestSchema>;

/** PATCH /sessions/:id/presence-tracking — UC-21, Phu luc A.3 muc 12. */
export const togglePresenceTrackingRequestSchema = z.object({
  enabled: z.boolean(),
  /**
   * Phu luc A.11 — bat giua buoi ma buoi chua co phong thi gui kem phong (da cau
   * hinh vach ao). Tat thi bo qua: `roomId` cua buoi GIU NGUYEN.
   */
  roomId: idSchema.nullable().optional(),
});

export type TogglePresenceTrackingRequest = z.infer<typeof togglePresenceTrackingRequestSchema>;

/** Mot dong trong man hinh dong va xac nhan buoi. */
export const confirmSessionRecordSchema = z.object({
  studentId: idSchema,
  /** BR-08 — so NGUYEN, khong co nua tiet. Can tren kiem o makeConfirmSessionRequestSchema. */
  absentPeriods: z.number().int().min(0, 'So tiet vang khong duoc am'),
  /** BR-10 — vang co phep VAN tinh vao tong tiet vang va VAN tinh vao nguong. */
  excused: z.boolean(),
});

export type ConfirmSessionRecord = z.infer<typeof confirmSessionRecordSchema>;

export const confirmSessionRequestSchema = z.object({
  records: z.array(confirmSessionRecordSchema).min(1),
});

export type ConfirmSessionRequest = z.infer<typeof confirmSessionRequestSchema>;

/**
 * BR-08 day du: 0 <= absentPeriods <= session.periods.
 * Can tren phu thuoc tung buoi nen phai dung nha may thay vi hang so.
 */
export function makeConfirmSessionRequestSchema(sessionPeriods: number) {
  return z.object({
    records: z
      .array(
        confirmSessionRecordSchema.extend({
          absentPeriods: z
            .number()
            .int()
            .min(0, 'So tiet vang khong duoc am')
            .max(sessionPeriods, 'So tiet vang vuot qua so tiet cua buoi'),
        }),
      )
      .min(1),
  });
}
