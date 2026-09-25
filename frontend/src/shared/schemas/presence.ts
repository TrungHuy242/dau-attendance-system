import { z } from 'zod';
import {
  INSIDE_SIDE,
  INTERVAL_CLOSED_BY,
  PRESENCE_EVENT_ORIGIN,
  PRESENCE_EVENT_TYPE,
} from '@/shared/constants/presence';
import { validateLine } from '@/shared/utils/virtualLine';
import { idSchema, isoDateTimeSchema, reasonSchema } from './common';

/**
 * Su kien ra/vao.
 * BR-23 — track khong dinh danh duoc thi KHONG luu dinh danh: ca ba truong
 * studentId / studentCode / fullName deu nullable. Xem STEP5 Phu luc A.2 muc 1.
 * BR-26 — khong luu frame hay video, chi luu su kien.
 */
export const presenceEventSchema = z
  .object({
    id: idSchema,
    sessionId: idSchema,
    studentId: idSchema.nullable(),
    studentCode: z.string().nullable(),
    fullName: z.string().nullable(),
    eventType: z.enum(PRESENCE_EVENT_TYPE),
    occurredAt: isoDateTimeSchema,
    confidence: z.number().min(0).max(1).nullable(),
    /** Phu luc A.3 muc 5 — de truy vet track nao sinh ra su kien. */
    trackId: z.string().nullable(),
    /** Ten truong la `origin`, KHONG phai `source`. Phu luc A.2 muc 4. */
    origin: z.enum(PRESENCE_EVENT_ORIGIN),
    corrected: z.boolean(),
  })
  .refine((e) => e.studentId !== null || (e.studentCode === null && e.fullName === null), {
    message: 'BR-23: track khong dinh danh duoc thi khong duoc mang MSSV hay ho ten',
    path: ['studentCode'],
  });

export type PresenceEvent = z.infer<typeof presenceEventSchema>;

/**
 * Mot khoang SV o trong phong.
 * `endedAt` va `durationSeconds` null khi khoang con dang mo (buoi chua dong).
 */
export const presenceIntervalSchema = z.object({
  /** Phu luc A.3 muc 6. */
  sessionId: idSchema,
  studentId: idSchema,
  startedAt: isoDateTimeSchema,
  endedAt: isoDateTimeSchema.nullable(),
  durationSeconds: z.number().int().nonnegative().nullable(),
  closedBy: z.enum(INTERVAL_CLOSED_BY).nullable(),
});

export type PresenceInterval = z.infer<typeof presenceIntervalSchema>;

/**
 * BR-29 — thoi luong co mat luon hien kem nhan "uoc tinh" VA so su kien
 * da duoc GV hieu chinh. Phu luc A.3 muc 7.
 */
export const presenceSummarySchema = z.object({
  studentId: idSchema,
  presenceMinutes: z.number().int().nonnegative(),
  correctedEventCount: z.number().int().nonnegative(),
  /** Luon true o phien ban nay. Giu truong de man hinh khong hard-code nhan. */
  isEstimated: z.boolean(),
});

export type PresenceSummary = z.infer<typeof presenceSummarySchema>;

/** GET /sessions/:id/presence */
export const sessionPresenceResponseSchema = z.object({
  events: z.array(presenceEventSchema),
  intervals: z.array(presenceIntervalSchema),
  summary: z.array(presenceSummarySchema),
  /**
   * BR-23 — bo dem an danh, KHONG kem bat ky dinh danh nao.
   * Timeline hien dang ghi chu nho. Phu luc A.3 muc 13.
   */
  unidentifiedTrackCount: z.number().int().nonnegative(),
});

export type SessionPresenceResponse = z.infer<typeof sessionPresenceResponseSchema>;

/** PATCH /presence-events/:id — UC-23, BR-28. Bat buoc ly do. */
export const patchPresenceEventRequestSchema = z
  .object({
    eventType: z.enum(PRESENCE_EVENT_TYPE).optional(),
    occurredAt: isoDateTimeSchema.optional(),
    studentId: idSchema.nullable().optional(),
    reason: reasonSchema,
  })
  .refine(
    (v) =>
      v.eventType !== undefined || v.occurredAt !== undefined || v.studentId !== undefined,
    { message: 'Chua thay doi truong nao', path: ['eventType'] },
  );

export type PatchPresenceEventRequest = z.infer<typeof patchPresenceEventRequestSchema>;

/** Lich su hieu chinh su kien ra/vao. BR-28, Phu luc A.3 muc 8. */
export const presenceEventChangeSchema = z.object({
  id: idSchema,
  eventId: idSchema,
  field: z.string().min(1),
  oldValue: z.string().nullable(),
  newValue: z.string().nullable(),
  reason: z.string().min(1),
  changedByName: z.string().min(1),
  changedAt: isoDateTimeSchema,
});

export type PresenceEventChange = z.infer<typeof presenceEventChangeSchema>;

// --- Cau hinh camera phong hoc (UC-20) ---

/** GET /rooms — Phu luc A.15. `hasCameraConfig` de S-22 chan chon phong chua ve vach. */
export const roomSchema = z.object({
  roomId: idSchema,
  name: z.string().min(1),
  hasCameraConfig: z.boolean(),
});

export type Room = z.infer<typeof roomSchema>;

export const linePointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

export type LinePoint = z.infer<typeof linePointSchema>;

export const roomCameraConfigSchema = z.object({
  roomId: idSchema,
  cameraSource: z.string().min(1),
  /** Vach ao: dung hai diem, toa do chuan hoa 0..1 theo khung hinh. */
  linePoints: z.tuple([linePointSchema, linePointSchema]),
  insideSide: z.enum(INSIDE_SIDE),
  /** UC-25 (Should) — nguong canh bao SV roi phong. Phu luc A.3 muc 9. */
  awayAlertMinutes: z.number().int().positive().nullable(),
  /** Phu luc A.3 muc 10. */
  createdBy: z.string().nullable(),
});

export type RoomCameraConfig = z.infer<typeof roomCameraConfigSchema>;

/**
 * PUT /rooms/:roomId/camera-config — chat hon ban doc (Phu luc A.15, 25/09/2026).
 * `roomId` lay tu duong dan, `createdBy` do may chu gan — body khong dat duoc hai
 * truong do (truoc day mock trai `...body` len sau, nen body ghi de duoc `createdBy`).
 *
 * Loi cua vach tra ve MA (`TOO_SHORT`, `TOO_STEEP`), khong tra cau chu: man hinh
 * tu dich ra nhan tieng Viet, may chu va FE dung chung mot dinh nghia "vach hop le".
 */
export const updateRoomCameraConfigRequestSchema = z
  .object({
    cameraSource: z.string().trim().min(1).max(500),
    linePoints: z.tuple([linePointSchema, linePointSchema]),
    insideSide: z.enum(INSIDE_SIDE),
    /** UC-25 — null = tat canh bao. Tran 240 phut: lon hon mot buoi 5 tiet la vo nghia. */
    awayAlertMinutes: z.number().int().min(1).max(240).nullable(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const loi = validateLine(v.linePoints);
    if (loi) ctx.addIssue({ code: 'custom', message: loi, path: ['linePoints'] });
  });

export type UpdateRoomCameraConfigRequest = z.infer<typeof updateRoomCameraConfigRequestSchema>;
