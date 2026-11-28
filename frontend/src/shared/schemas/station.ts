import { z } from 'zod';
import { RECOGNIZE_OUTCOME } from '@/shared/constants/recognition';
import { LIVENESS_MODE, MOVEMENT_DIRECTION, SESSION_STATUS } from '@/shared/constants/attendance';
import { STATION_STATUS } from '@/shared/constants/station';
import { idSchema, isoDateTimeSchema } from './common';

/**
 * Mot tram trong danh sach cua nguoi quan ly (GET /sessions/:id/stations). `.strict()`: may chu lo tay tra
 * them ma ghep / ma tram o day thi parse hong ngay, khong lang le dua bi mat len man hinh.
 */
export const stationLastResultSchema = z
  .object({
    outcome: z.enum(RECOGNIZE_OUTCOME),
    fullName: z.string().nullable(),
    organization: z.string().nullable(),
    at: isoDateTimeSchema,
  })
  .strict();
export type StationLastResult = z.infer<typeof stationLastResultSchema>;

export const stationSchema = z
  .object({
    id: idSchema,
    sessionId: idSchema,
    direction: z.enum(MOVEMENT_DIRECTION),
    label: z.string().min(1),
    status: z.enum(STATION_STATUS),
    /** Co tin hieu trong 30 giay gan nhat (den xanh, BR-72). */
    online: z.boolean(),
    createdByName: z.string().min(1),
    createdAt: isoDateTimeSchema,
    pairExpiresAt: isoDateTimeSchema,
    pairedAt: isoDateTimeSchema.nullable(),
    lastSeenAt: isoDateTimeSchema.nullable(),
    revokedAt: isoDateTimeSchema.nullable(),
    /** Ket qua nhan dien moi nhat cua tram (docs/09 BR-76): chi ho ten + don vi (BR-16). Bo nho may chu, khong luu. */
    lastResult: stationLastResultSchema.nullable(),
    /** May chu dang giu khung hinh gan day cua tram (de man quan ly ve o camera). */
    hasFrame: z.boolean(),
  })
  .strict();

export type Station = z.infer<typeof stationSchema>;

/** POST /sessions/:id/stations — ma ghep tra DUY NHAT mot lan, ngay luc tao. */
export const stationCreateResponseSchema = z.object({ station: stationSchema, pairCode: z.string().min(16) }).strict();
export type StationCreateResponse = z.infer<typeof stationCreateResponseSchema>;

export const stationCreateRequestSchema = z.object({
  direction: z.enum(MOVEMENT_DIRECTION),
  label: z.string().max(60).optional(),
});
export type StationCreateRequest = z.infer<typeof stationCreateRequestSchema>;

/** Tram tu xem minh (GET /stations/me) — chi nhung gi man tram can hien. */
export const stationSelfSchema = z
  .object({
    id: idSchema,
    direction: z.enum(MOVEMENT_DIRECTION),
    label: z.string().min(1),
    status: z.enum(STATION_STATUS),
    eventCode: z.string().min(1),
    eventName: z.string().min(1),
    endsAt: isoDateTimeSchema,
    sessionStatus: z.enum(SESSION_STATUS),
    /** Che do chong gia mao cua CUA tram nay (BR-74, BR-77) — man dien thoai bao bang chu. */
    livenessMode: z.enum(LIVENESS_MODE),
  })
  .strict();
export type StationSelf = z.infer<typeof stationSelfSchema>;

/** POST /stations/pair — ma tram tra DUY NHAT mot lan; dien thoai giu trong bo nho. */
export const stationPairResponseSchema = z.object({ stationToken: z.string().min(16), station: stationSelfSchema }).strict();
export type StationPairResponse = z.infer<typeof stationPairResponseSchema>;
