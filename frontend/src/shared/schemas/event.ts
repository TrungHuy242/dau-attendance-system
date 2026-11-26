import { z } from 'zod';
import { registrationFormConfigSchema, storedFormAnswersSchema } from './registrationForm';
import { FACE_PROFILE_STATUS, SESSION_STATUS } from '@/shared/constants/attendance';
import { EVENT_ACCESS, EVENT_AUDIENCE, EVENT_CAPACITY_MAX, EVENT_STATUS, EVENT_VENUE_TYPE } from '@/shared/constants/events';
import { idSchema, isoDateTimeSchema, reasonSchema } from './common';

/**
 * Su kien — docs/04 muc 8. `status` do MAY CHU tinh tu dong ho (muc 5.1); FE chi hien.
 * Moi su kien dung MOT phien check-in (BR-10): `checkinSession` la tom tat cua phien do.
 */
export const eventSchema = z.object({
  id: idSchema,
  /** Ma su kien nguoi dung nhin thay, vd "SK-2026-014". */
  code: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  startsAt: isoDateTimeSchema,
  endsAt: isoDateTimeSchema,
  venueName: z.string().min(1),
  venueType: z.enum(EVENT_VENUE_TYPE),
  /** null = khong gioi han. */
  capacity: z.number().int().positive().nullable(),
  registrationDeadline: isoDateTimeSchema,
  audience: z.enum(EVENT_AUDIENCE),
  status: z.enum(EVENT_STATUS),
  publishedAt: isoDateTimeSchema.nullable(),
  organizerId: idSchema,
  organizerName: z.string().min(1),
  registeredCount: z.number().int().nonnegative(),
  checkinSession: z
    .object({
      id: idSchema,
      status: z.enum(SESSION_STATUS),
    })
    .nullable(),
  createdAt: isoDateTimeSchema,
  myAccess: z.enum(EVENT_ACCESS).nullable(),
  hasGifts: z.boolean(),
  giftQuantity: z.number().int().positive().nullable(),
  /** BR-66 (docs/09): nguong "du thoi luong" (%), null = khong xet. */
  minPresencePercent: z.number().int().min(1).max(100).nullable().default(null),
  /** Bieu mau dang ky theo mau truong (docs/09 muc 4); null = chi cac o co dinh. */
  registrationForm: registrationFormConfigSchema.nullable().default(null),
});

export type Event = z.infer<typeof eventSchema>;

/**
 * Form tao / sua su kien (MH-21). Rang buoc thoi gian kiem ca o day lan o may chu:
 * may chu la noi chan, form chi de nguoi dung biet sai som.
 */
export const eventFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Nhập tên sự kiện').max(200, 'Tên tối đa 200 ký tự'),
    description: z.string().trim().max(4000, 'Mô tả tối đa 4000 ký tự'),
    startsAt: isoDateTimeSchema,
    endsAt: isoDateTimeSchema,
    venueName: z.string().trim().min(1, 'Nhập địa điểm'),
    venueType: z.enum(EVENT_VENUE_TYPE),
    // Bat buoc CHON: nhap so nguoi hoac tick "Khong gioi han" (null). Form moi de trong (undefined) -> bao loi.
    capacity: z
      .number({ error: 'Nhập số người tối đa hoặc chọn "Không giới hạn"' })
      .int('Số người phải là số nguyên')
      .positive('Số người tối đa phải lớn hơn 0')
      .max(EVENT_CAPACITY_MAX, `Tối đa ${EVENT_CAPACITY_MAX.toLocaleString('vi-VN')} người`)
      .nullable(),
    registrationDeadline: isoDateTimeSchema,
    audience: z.enum(EVENT_AUDIENCE),
    hasGifts: z.boolean(),
    giftQuantity: z
      .number({ error: 'Nhập số lượng quà hoặc để trống nếu không giới hạn' })
      .int('Số lượng quà phải là số nguyên')
      .positive('Số lượng quà phải lớn hơn 0')
      .max(EVENT_CAPACITY_MAX, `Tối đa ${EVENT_CAPACITY_MAX.toLocaleString('vi-VN')} phần quà`)
      .nullable(),
    /** BR-66 (docs/09): nguong "du thoi luong"; null = khong xet. Gui lai moi lan sua de khong bi xoa. */
    minPresencePercent: z
      .number({ error: 'Nhập phần trăm từ 1 đến 100' })
      .int('Phần trăm phải là số nguyên')
      .min(1, 'Từ 1 đến 100')
      .max(100, 'Từ 1 đến 100')
      .nullable(),
    /** Bieu mau dang ky (docs/09 muc 4). Gui lai moi lan sua: may chu giu BR-81. */
    registrationForm: registrationFormConfigSchema.nullable(),
  })
  .refine((v) => Date.parse(v.endsAt) > Date.parse(v.startsAt), {
    message: 'Giờ kết thúc phải sau giờ bắt đầu',
    path: ['endsAt'],
  })
  .refine((v) => Date.parse(v.registrationDeadline) <= Date.parse(v.endsAt), {
    message: 'Hạn đăng ký không được sau giờ kết thúc',
    path: ['registrationDeadline'],
  })
  .refine((v) => !(!v.hasGifts && v.giftQuantity !== null && v.giftQuantity !== undefined), {
    message: 'Không được nhập số lượng quà khi không bật tính năng quà tặng',
    path: ['giftQuantity'],
  });

export type EventForm = z.infer<typeof eventFormSchema>;

/**
 * PATCH /events/:id — BR-33: sau khi cong bo, doi THOI GIAN hoac DIA DIEM bat buoc ly do.
 * May chu quyet dinh khi nao can ly do; FE gui kem khi no hoi.
 */
export const updateEventRequestSchema = z.object({
  values: eventFormSchema,
  reason: reasonSchema.optional(),
});

export type UpdateEventRequest = z.infer<typeof updateEventRequestSchema>;

/**
 * Mot dong trong danh sach dang ky — man hinh nguoi quan ly (MH-22). Ho so khuon mat
 * CHI co TRANG THAI (BR-27): khong anh, khong dac trung.
 */
export const registrationRowSchema = z.object({
  id: idSchema,
  eventId: idSchema,
  participantId: idSchema,
  fullName: z.string().min(1),
  email: z.email().nullable(),
  organization: z.string().min(1),
  studentCode: z.string().min(1).nullable(),
  registeredAt: isoDateTimeSchema,
  faceProfileStatus: z.enum(FACE_PROFILE_STATUS),
  contactConsent: z.boolean(),
  /** Cau tra loi bieu mau (docs/09). null voi Nhom Check-in — khong thay, nhu khong thay email (BR-84). */
  formAnswers: storedFormAnswersSchema.nullable().optional(),
});

export type RegistrationRow = z.infer<typeof registrationRowSchema>;

/**
 * GET /me/registrations — su kien minh da dang ky (MH-30, MH-06). Danh tinh tu token.
 * POST /events/:id/registrations tra cung hinh nay.
 */
export const myRegistrationSchema = z.object({
  registrationId: idSchema,
  registeredAt: isoDateTimeSchema,
  event: eventSchema,
});

export type MyRegistration = z.infer<typeof myRegistrationSchema>;

/** Bo loc danh sach cong khai (MH-05). */
export const publicEventQuerySchema = z.object({
  upcoming: z.boolean().optional(),
  venueType: z.enum(EVENT_VENUE_TYPE).optional(),
});

export type PublicEventQuery = z.infer<typeof publicEventQuerySchema>;
