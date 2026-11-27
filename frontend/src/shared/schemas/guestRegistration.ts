import { z } from 'zod';
import { REGISTRATION_OUTCOME } from '@/shared/constants/registration';
import { idSchema, isoDateTimeSchema } from './common';
import { formAnswersSchema } from './registrationForm';
import { userSchema } from './user';

/**
 * Dang ky KHACH qua link / QR (docs/05 v0.2) — khong ma email.
 * Bieu mau co dinh dung BR-04: ho ten, email, don vi; so dien thoai khong bat buoc.
 */
export const registrationFormSchema = z.object({
  fullName: z.string().trim().min(1, 'Nhập họ tên'),
  email: z.email('Email không hợp lệ'),
  organization: z.string().trim().min(1, 'Nhập đơn vị (khoa, lớp hoặc cơ quan)'),
  phone: z
    .string()
    .trim()
    .regex(/^$|^[0-9+ ]{8,15}$/, 'Số điện thoại chỉ gồm chữ số, 8–15 ký tự'),
  contactConsent: z.boolean(),
  /** Cau tra loi bieu mau cua su kien (docs/09 muc 4) — may chu kiem lai (BR-83). */
  formAnswers: formAnswersSchema.optional(),
});

export type RegistrationForm = z.infer<typeof registrationFormSchema>;

/**
 * POST /public/events/:id/guest-registrations.
 * `signedIn` CHI khi vua tao tai khoan khach moi (de gui anh ngay). Khach quay lai lan sau thi khong cap
 * phien — go email cua khach khac khong chiem duoc tai khoan nguoi do.
 */
export const guestRegistrationResultSchema = z
  .object({
    outcome: z.enum(REGISTRATION_OUTCOME),
    eventId: idSchema,
    registeredAt: isoDateTimeSchema,
    accountCreated: z.boolean(),
    signedIn: z.boolean(),
    /** Email trung tai khoan truong (ho ten khop) -> dang ky ghi vao tai khoan do, KHONG cap phien (docs/05 v0.3). */
    schoolAccount: z.boolean(),
    accessToken: z.string().min(1).nullable(),
    user: userSchema.nullable(),
  })
  .strict();

export type GuestRegistrationResult = z.infer<typeof guestRegistrationResultSchema>;
