import { z } from 'zod';
import { MANUAL_REASON } from '@/shared/constants/attendance';
import { ROLE, type Role } from '@/shared/constants/roles';
import { idSchema, isoDateTimeSchema } from './common';

/**
 * Thong ke chuyen can — UC-13, actor la CA GV VA Admin.
 * STEP5 Phu luc A.6.3.
 */
export const attendanceReportRowSchema = z.object({
  studentId: idSchema,
  studentCode: z.string().min(1),
  fullName: z.string().min(1),

  sessionsTotal: z.number().int().nonnegative(),
  presentCount: z.number().int().nonnegative(),
  absentCount: z.number().int().nonnegative(),

  /** BR-10 — hien 2 so: tong tiet vang, trong do co phep bao nhieu. */
  absentPeriods: z.number().int().nonnegative(),
  excusedPeriods: z.number().int().nonnegative(),

  /** absentPeriods / classSection.totalPeriods * 100. BR-09 tinh tren TONG TIET HOC PHAN. */
  absencePercent: z.number().min(0).max(100),
  /** BR-09 — CHI CANH BAO. He thong khong tu ket luan cam thi. */
  exceedsThreshold: z.boolean(),

  byFaceCount: z.number().int().nonnegative(),
  byManualCount: z.number().int().nonnegative(),
});

export type AttendanceReportRow = z.infer<typeof attendanceReportRowSchema>;

/**
 * Chi so van hanh NFR-01 — Ty le thu cong (file 01 muc 6.3).
 *
 *   manualRatePercent = manualStudentSessions / totalStudentSessions * 100
 *
 * - Don vi la CAP (sinh vien, buoi). Mot SV trong mot buoi dem DUNG MOT LAN,
 *   du da thu nhan dien nhieu luot.
 * - SV vang hoan toan, khong tham gia diem danh: KHONG vao mau so.
 * - 20% la tin hieu can phan tich, khong tu ket luan.
 */
export const attendanceReportSummarySchema = z.object({
  classSectionCode: z.string().min(1),
  classSectionName: z.string().min(1),
  totalPeriods: z.number().int().positive(),
  absenceThresholdPercent: z.number().min(0).max(100),
  generatedAt: isoDateTimeSchema,

  totalStudentSessions: z.number().int().nonnegative(),
  manualStudentSessions: z.number().int().nonnegative(),
  manualRatePercent: z.number().min(0).max(100),
  manualByReason: z.record(z.enum(MANUAL_REASON), z.number().int().nonnegative()),

  /**
   * Phu luc A.14 — so lan GV sua ban ghi KHUON MAT tu Co mat -> Vang voi ly do
   * "He thong nhan nham nguoi". Ca FA thuc dia (file 01 muc 6.4): ty le thu cong
   * khong bat duoc no, day la nguon so lieu duy nhat o lop B.
   * CHI la so GV phat hien — ca nhan nham ma GV khong phat hien khong nam o day.
   */
  faceFalseAcceptCount: z.number().int().nonnegative(),
});

export type AttendanceReportSummary = z.infer<typeof attendanceReportSummarySchema>;

/** GET /reports/attendance */
export const attendanceReportResponseSchema = z.object({
  summary: attendanceReportSummarySchema,
  rows: z.array(attendanceReportRowSchema),
});

export type AttendanceReportResponse = z.infer<typeof attendanceReportResponseSchema>;

/**
 * Admin: classSectionId tuy chon, khong truyen thi lay toan truong.
 * Giang vien: BAT BUOC truyen, va chi lop duoc phan cong — sai thi backend tra 403.
 */
export const attendanceReportQuerySchema = z.object({
  classSectionId: idSchema.optional(),
});

export type AttendanceReportQuery = z.infer<typeof attendanceReportQuerySchema>;

/** Rang buoc theo role, giong cach lam cua makeConfirmSessionRequestSchema. */
export function makeAttendanceReportQuerySchema(role: Role) {
  if (role === ROLE.ADMIN) return attendanceReportQuerySchema;
  return z.object({
    classSectionId: idSchema.refine((v) => v.length > 0, {
      message: 'Giảng viên phải chọn một lớp học phần',
    }),
  });
}
