import { z } from 'zod';
import { SESSION_STATUS } from '@/shared/constants/attendance';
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
    openedAt: isoDateTimeSchema,
    status: z.enum(SESSION_STATUS),
  }),
});

export type MyAttendanceRow = z.infer<typeof myAttendanceRowSchema>;

/** GET /me/class-sections — chuyen can CUA CHINH SV theo lop, chi tinh buoi DA XAC NHAN. */
export const myClassSummarySchema = z.object({
  classSectionId: idSchema,
  code: z.string().min(1),
  name: z.string().min(1),
  sessionsConfirmed: z.number().int().nonnegative(),
  presentCount: z.number().int().nonnegative(),
  absentCount: z.number().int().nonnegative(),
});

export type MyClassSummary = z.infer<typeof myClassSummarySchema>;

/** GET /me/sessions/:id — chi tiet mot buoi cua SV. */
export const mySessionDetailSchema = z.object({
  session: sessionSchema,
  record: attendanceRecordSchema,
});

export type MySessionDetail = z.infer<typeof mySessionDetailSchema>;
