import { z } from 'zod';
import { LIVENESS_MODE } from '@/shared/constants/attendance';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { idSchema, isoDateTimeSchema } from './common';

export const sessionStatsSchema = z.object({
  total: z.number().int().nonnegative(),
  present: z.number().int().nonnegative(),
  absent: z.number().int().nonnegative(),
  byFace: z.number().int().nonnegative(),
  byManual: z.number().int().nonnegative(),
  /** Ra / vao (docs/09): trong so nguoi Co mat, bao nhieu nguoi dang o trong / da ra. */
  inside: z.number().int().nonnegative().default(0),
  checkedOut: z.number().int().nonnegative().default(0),
});

export type SessionStats = z.infer<typeof sessionStatsSchema>;

/**
 * Phien check-in — moi su kien dung MOT phien (BR-10). Trang thai phien la mot may
 * rieng, tach khoi vong doi su kien (docs/04 muc 5.2, 5.3).
 */
export const sessionSchema = z.object({
  id: idSchema,
  eventId: idSchema,
  eventCode: z.string().min(1),
  eventName: z.string().min(1),
  /**
   * Nguoi quan ly DA MO phien, chup lai tai thoi diem mo (BR-09): doi nguoi quan ly ve
   * sau khong sua nguoc ten tren ket qua da xac nhan.
   */
  organizerId: idSchema,
  organizerName: z.string().min(1),
  status: z.enum(SESSION_STATUS),
  openedAt: isoDateTimeSchema,
  closedAt: isoDateTimeSchema.nullable(),
  confirmedAt: isoDateTimeSchema.nullable(),
  stats: sessionStatsSchema,
  /**
   * Che do chong gia mao theo TUNG CUA (docs/09 muc 3.4-3.5, BR-74, BR-77) — chi phan hoi cho ban to chuc. Man
   * nguoi tham gia (`/me/sessions/:id`) khong nhan hai truong nay nen mac dinh PASSIVE.
   */
  livenessModeIn: z.enum(LIVENESS_MODE).default(LIVENESS_MODE.PASSIVE),
  livenessModeOut: z.enum(LIVENESS_MODE).default(LIVENESS_MODE.PASSIVE),
  /**
   * Co theo doi check-out khong (docs/09 muc 3.7, BR-79). Mac dinh false = phien CHI check-in: khong cua RA, khong
   * check-out thu cong. Chi Truong ban doi; may chu chan moi duong RA khi tat (an cong tac khong phai phan quyen).
   */
  checkoutEnabled: z.boolean().default(false),
});

export type Session = z.infer<typeof sessionSchema>;
