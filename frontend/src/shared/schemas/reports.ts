import { z } from 'zod';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  MANUAL_REASON,
  SESSION_STATUS,
} from '@/shared/constants/attendance';
import { idSchema, isoDateTimeSchema } from './common';

/**
 * Thong ke va xuat danh sach tham gia cua MOT su kien — UC-18, actor la nguoi quan ly
 * va Admin. Chi tinh khi phien da dong hoac da xac nhan; phien dang mo thi so lieu
 * con chay nen chi la tam thoi.
 */
export const eventReportRowSchema = z.object({
  participantId: idSchema,
  fullName: z.string().min(1),
  organization: z.string().min(1),
  studentCode: z.string().min(1).nullable(),
  status: z.enum(ATTENDANCE_STATUS),
  source: z.enum(ATTENDANCE_SOURCE).nullable(),
  manualReason: z.enum(MANUAL_REASON).nullable(),
  recordedAt: isoDateTimeSchema.nullable(),
});

export type EventReportRow = z.infer<typeof eventReportRowSchema>;

/**
 * Chi so van hanh — Ty le thu cong (BR-21):
 *
 *   manualRatePercent = manualParticipations / totalParticipations * 100
 *
 * - Don vi la CAP (nguoi, su kien). Moi cap dem DUNG MOT LAN.
 * - Nguoi dang ky ma KHONG DEN: KHONG vao mau so.
 * - 20% la tin hieu can phan tich, khong tu ket luan.
 */
export const eventReportSummarySchema = z.object({
  eventId: idSchema,
  eventCode: z.string().min(1),
  eventName: z.string().min(1),
  /** null khi su kien chua co phien check-in. */
  sessionStatus: z.enum(SESSION_STATUS).nullable(),
  generatedAt: isoDateTimeSchema,

  registeredCount: z.number().int().nonnegative(),
  presentCount: z.number().int().nonnegative(),
  absentCount: z.number().int().nonnegative(),
  byFace: z.number().int().nonnegative(),
  byManual: z.number().int().nonnegative(),

  totalParticipations: z.number().int().nonnegative(),
  manualParticipations: z.number().int().nonnegative(),
  manualRatePercent: z.number().min(0).max(100),
  manualByReason: z.record(z.enum(MANUAL_REASON), z.number().int().nonnegative()),

  /**
   * So lan nguoi quan ly sua ban ghi KHUON MAT tu Co mat -> Vang voi ly do "He thong nhan
   * nham nguoi" — ca nhan nham thuc dia. CHI la so duoc phat hien: ca khong ai phat hien
   * khong nam o day.
   */
  faceFalseAcceptCount: z.number().int().nonnegative(),
});

export type EventReportSummary = z.infer<typeof eventReportSummarySchema>;

/** GET /reports/events/:eventId */
export const eventReportResponseSchema = z.object({
  summary: eventReportSummarySchema,
  rows: z.array(eventReportRowSchema),
});

export type EventReportResponse = z.infer<typeof eventReportResponseSchema>;
