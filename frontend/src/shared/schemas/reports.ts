import { z } from 'zod';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  MANUAL_REASON,
  MOVEMENT_DIRECTION,
  SESSION_STATUS,
} from '@/shared/constants/attendance';
import { idSchema, isoDateTimeSchema } from './common';

/**
 * Thong ke va xuat danh sach tham gia cua MOT su kien — UC-18, actor la nguoi quan ly
 * va Admin. Chi tinh khi phien da dong hoac da xac nhan; phien dang mo thi so lieu
 * con chay nen chi la tam thoi.
 */
export const eventReportRowSchema = z.object({
  /**
   * id ban ghi diem danh — bam mot nguoi de mo dong thoi gian ra / vao (GET /attendance/:recordId/movements).
   * Khong bat buoc: du lieu cu chua co thi chi an nut "Xem luot".
   */
  recordId: idSchema.optional(),
  participantId: idSchema,
  fullName: z.string().min(1),
  organization: z.string().min(1),
  studentCode: z.string().min(1).nullable(),
  status: z.enum(ATTENDANCE_STATUS),
  source: z.enum(ATTENDANCE_SOURCE).nullable(),
  manualReason: z.enum(MANUAL_REASON).nullable(),
  recordedAt: isoDateTimeSchema.nullable(),
  /* Ra / vao (docs/09 muc 5) — may chu tinh; thieu = du lieu cu, man hinh coi la 0 / khong co. */
  lastOutAt: isoDateTimeSchema.nullable().optional(),
  movementCount: z.number().int().nonnegative().optional(),
  presenceSeconds: z.number().int().nonnegative().optional(),
  presenceEstimated: z.boolean().optional(),
  earlyLeave: z.boolean().optional(),
  noCheckout: z.boolean().optional(),
  enoughPresence: z.boolean().nullable().optional(),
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

  /* Ra / vao (docs/09 muc 5) — chi tinh tren nguoi Co mat. */
  insideCount: z.number().int().nonnegative().optional(),
  checkedOutCount: z.number().int().nonnegative().optional(),
  earlyLeaveCount: z.number().int().nonnegative().optional(),
  noCheckoutCount: z.number().int().nonnegative().optional(),
  /** BR-79: false = phien chi check-in -> an the / cot ra-vao. Thieu (may chu cu) = coi nhu co, giu hien thi nhu truoc. */
  checkoutEnabled: z.boolean().optional(),
  avgPresenceSeconds: z.number().int().nonnegative().optional(),
  /** BR-66: null = su kien khong xet du thoi luong. */
  minPresencePercent: z.number().int().min(1).max(100).nullable().optional(),
  /** null khi khong xet hoac phien con mo (chua ket luan giua chung). */
  enoughPresenceCount: z.number().int().nonnegative().nullable().optional(),
});

export type EventReportSummary = z.infer<typeof eventReportSummarySchema>;

/** GET /reports/events/:eventId */
export const eventReportResponseSchema = z.object({
  summary: eventReportSummarySchema,
  rows: z.array(eventReportRowSchema),
});

export type EventReportResponse = z.infer<typeof eventReportResponseSchema>;

/** GET /reports/events/:eventId/flow — luot vao / ra theo tung khoang (docs/09 muc 5). */
export const eventFlowBucketSchema = z.object({
  start: isoDateTimeSchema,
  inCount: z.number().int().nonnegative(),
  outCount: z.number().int().nonnegative(),
  /** So nguoi dang o trong hoi truong o CUOI khoang. */
  inside: z.number().int().nonnegative(),
});

export const eventFlowResponseSchema = z.object({
  bucketMinutes: z.number().int().positive(),
  buckets: z.array(eventFlowBucketSchema),
});

export type EventFlowBucket = z.infer<typeof eventFlowBucketSchema>;
export type EventFlowResponse = z.infer<typeof eventFlowResponseSchema>;

/** Mot luot vao / ra trong "Nhat ky ra/vao" cua su kien (GET /reports/events/:id/movements, docs/09 muc 5b). */
export const movementLogRowSchema = z
  .object({
    recordId: idSchema,
    participantId: idSchema,
    fullName: z.string(),
    organization: z.string(),
    direction: z.enum(MOVEMENT_DIRECTION),
    at: isoDateTimeSchema,
    source: z.enum(ATTENDANCE_SOURCE),
    /** Luot VAO dau tien (check-in) — lay tu ban ghi diem danh, khong tu bang luot. */
    firstIn: z.boolean(),
    stationLabel: z.string().nullable(),
    manualReason: z.string().nullable(),
    reasonNote: z.string().nullable(),
    actorName: z.string().nullable(),
  })
  .strict();
export type MovementLogRow = z.infer<typeof movementLogRowSchema>;
