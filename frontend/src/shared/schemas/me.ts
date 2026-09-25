import { z } from 'zod';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { ABSENCE_LEVEL } from '@/shared/theme/tokens';
import { attendanceRecordSchema } from './attendance';
import { idSchema, isoDateTimeSchema } from './common';
import { sessionSchema } from './session';

/**
 * Endpoint cua SINH VIEN — RBAC 4.3: chi du lieu cua chinh minh, danh tinh lay tu
 * token, khong co tham so studentId o bat ky dau.
 */

/** GET /me/attendance — mot dong = mot buoi DA DONG / DA XAC NHAN cua SV. */
export const myAttendanceRowSchema = z.object({
  record: attendanceRecordSchema,
  session: z.object({
    id: idSchema,
    /** Phu luc A.16. */
    classSectionId: idSchema,
    classSectionCode: z.string().min(1),
    classSectionName: z.string().min(1),
    periods: z.number().int().positive(),
    openedAt: isoDateTimeSchema,
    status: z.enum(SESSION_STATUS),
  }),
});

export type MyAttendanceRow = z.infer<typeof myAttendanceRowSchema>;

/**
 * GET /me/class-sections — Phu luc A.16. Chuyen can theo lop, may chu tinh (cung
 * cong thuc voi bao cao GV). BR-09: chi CANH BAO, khong ket luan dieu kien du thi.
 */
export const myClassSummarySchema = z.object({
  classSectionId: idSchema,
  code: z.string().min(1),
  name: z.string().min(1),
  totalPeriods: z.number().int().positive(),
  absenceThresholdPercent: z.number().min(0).max(100),
  /** So buoi DA XAC NHAN — chi buoi da xac nhan moi co so tiet vang (BR-08). */
  sessionsConfirmed: z.number().int().nonnegative(),
  absentPeriods: z.number().int().nonnegative(),
  /** BR-10 — nam TRONG absentPeriods, van tinh vao nguong. */
  excusedPeriods: z.number().int().nonnegative(),
  absencePercent: z.number().min(0),
  exceedsThreshold: z.boolean(),
  absenceLevel: z.enum(ABSENCE_LEVEL),
});

export type MyClassSummary = z.infer<typeof myClassSummarySchema>;

/**
 * GET /me/sessions/:id — chi tiet mot buoi cua SV. BR-29: thoi luong la UOC TINH,
 * kem so su kien GV da hieu chinh (Phu luc A.16 them `correctedEventCount`).
 */
export const mySessionDetailSchema = z.object({
  session: sessionSchema,
  record: attendanceRecordSchema,
  presenceMinutes: z.number().int().nonnegative().nullable(),
  correctedEventCount: z.number().int().nonnegative(),
  isEstimated: z.boolean(),
});

export type MySessionDetail = z.infer<typeof mySessionDetailSchema>;
