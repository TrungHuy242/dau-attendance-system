import { z } from 'zod';
import { REGISTRATION_OUTCOME } from '@/shared/constants/registration';
import { idSchema, isoDateTimeSchema } from './common';
import { userSchema } from './user';

/**
 * Dang ky su kien qua link / QR (docs/05, BR-37..BR-42).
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
});

export type RegistrationForm = z.infer<typeof registrationFormSchema>;

/** POST /public/events/:id/registration-requests — cung mot hinh dang cho moi email (BR-42). */
export const registrationRequestCreatedSchema = z
  .object({
    requestId: idSchema,
    /** `n•••@dau.edu.vn` — du de nguoi gui nhan ra, khong lo dia chi cho nguoi dung canh. */
    emailMasked: z.string().min(1),
    resendAfterSeconds: z.number().int().nonnegative(),
  })
  .strict();

export type RegistrationRequestCreated = z.infer<typeof registrationRequestCreatedSchema>;

/**
 * POST /public/registration-requests/:id/verify.
 * `signedIn` = tai khoan CHUA co mat khau (moi tao, hoac tao qua link truoc do): may chu cap phien luon.
 * Tai khoan da co mat khau thi KHONG cap phien (BR-41) — `accessToken`, `user` la null.
 */
export const registrationRequestResultSchema = z
  .object({
    outcome: z.enum(REGISTRATION_OUTCOME),
    eventId: idSchema,
    registeredAt: isoDateTimeSchema,
    accountCreated: z.boolean(),
    signedIn: z.boolean(),
    accessToken: z.string().min(1).nullable(),
    user: userSchema.nullable(),
  })
  .strict();

export type RegistrationRequestResult = z.infer<typeof registrationRequestResultSchema>;
