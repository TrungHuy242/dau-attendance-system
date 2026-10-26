import { z } from 'zod';
import { ROLE } from '@/shared/constants/roles';
import { isValidRoleSet } from '@/shared/utils/roles';
import { idSchema, isoDateTimeSchema } from './common';

/**
 * Vai tro CONG DON (docs/04 muc 1). Tap hop le: {ADMIN}, {PARTICIPANT},
 * {PARTICIPANT, ORGANIZER} — may chu tra tap khac la loi hop dong.
 */
export const rolesSchema = z
  .array(z.enum(ROLE))
  .refine(isValidRoleSet, { message: 'Tập vai trò không hợp lệ' });

export const userSchema = z.object({
  id: idSchema,
  fullName: z.string().min(1),
  email: z.email(),
  roles: rolesSchema,
  /** Don vi: khoa, truong, co quan (BR-04). Hien tren man check-in thay MSSV (BR-16). */
  organization: z.string().min(1),
  /** MSSV — chi sinh vien DAU co; khach ngoai truong la null. */
  studentCode: z.string().min(1).nullable(),
  /** BR-04 — so dien thoai KHONG bat buoc; khong bao gio hien o man check-in. */
  phone: z.string().min(1).nullable().optional(),
  /** BR-03 — phai xac nhan email truoc khi gui khuon mat; BR-06 — dang ky su kien noi bo. */
  emailVerified: z.boolean(),
  isActive: z.boolean(),
  /**
   * `true` khi Admin vua cap lai mat khau tam. Nguoi dung bi ep doi mat khau
   * truoc khi lam bat cu viec gi khac — chan o CA server lan router, vi an nut
   * tren giao dien khong phai la phan quyen (CLAUDE.md muc 6).
   * Them 22/09/2026.
   */
  mustChangePassword: z.boolean(),
  /**
   * `false` khi tai khoan tao ngam luc dang ky qua link / QR (docs/05, BR-39): chua tung dat mat khau,
   * vao bang ma email. Man Doi mat khau chuyen thanh "Dat mat khau" (BR-40).
   */
  hasPassword: z.boolean(),
  /**
   * `true` = tai khoan KHACH tao tu bieu mau dang ky qua link / QR (docs/05 v0.2): khong co ma email nen
   * gui khuon mat khong doi xac nhan email, va anh luon "Cho xac minh" (doi chieu giay to tai su kien).
   */
  isGuest: z.boolean(),
  createdAt: isoDateTimeSchema,
});

export type User = z.infer<typeof userSchema>;

// --- Xac thuc ---

/**
 * Do dai toi thieu khi DAT mat khau moi.
 *
 * Khong ap cho form dang nhap: tai khoan mock dang dung `123456` (6 ky tu) va
 * van phai dang nhap duoc. Quy tac do dai la rang buoc luc ĐẶT mat khau, khong
 * phai luc kiem tra mat khau da ton tai.
 */
export const MIN_PASSWORD_LENGTH = 8;

export const loginRequestSchema = z.object({
  email: z.email('Email không hợp lệ'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

/** Dung chung cho /auth/login va /auth/refresh. Refresh token nam o cookie httpOnly. */
export const authResponseSchema = z.object({
  accessToken: z.string().min(1),
  user: userSchema,
});

export type AuthResponse = z.infer<typeof authResponseSchema>;

/**
 * POST /auth/register — MH-02. Tu tao tai khoan = PARTICIPANT (BR-01), email chua xac nhan.
 * BR-04: ho ten, email, don vi bat buoc; so dien thoai khong bat buoc.
 */
export const registerRequestSchema = z
  .object({
    fullName: z.string().trim().min(1, 'Nhập họ tên'),
    email: z.email('Email không hợp lệ'),
    password: z.string().min(MIN_PASSWORD_LENGTH, `Mật khẩu tối thiểu ${MIN_PASSWORD_LENGTH} ký tự`),
    confirmPassword: z.string().min(1, 'Nhập lại mật khẩu'),
    organization: z.string().trim().min(1, 'Nhập đơn vị (khoa, trường hoặc cơ quan)'),
    phone: z
      .string()
      .trim()
      .regex(/^$|^[0-9+ ]{8,15}$/, 'Số điện thoại chỉ gồm chữ số, 8–15 ký tự'),
  })
  .refine((v) => v.password === v.confirmPassword, { message: 'Mật khẩu nhập lại không khớp', path: ['confirmPassword'] });

export type RegisterRequest = z.infer<typeof registerRequestSchema>;

/** Do dai ma xac nhan email (mock: ma gia, hien trong cong cu dev). */
export const VERIFY_CODE_LENGTH = 6;

/** POST /auth/verify-email — MH-03. */
export const verifyEmailRequestSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(new RegExp(`^[0-9]{${VERIFY_CODE_LENGTH}}$`), `Mã gồm ${VERIFY_CODE_LENGTH} chữ số`),
});

export type VerifyEmailRequest = z.infer<typeof verifyEmailRequestSchema>;

export const changePasswordRequestSchema = z
  .object({
    currentPassword: z.string().min(1, 'Nhập mật khẩu hiện tại'),
    newPassword: z
      .string()
      .min(MIN_PASSWORD_LENGTH, `Mật khẩu mới tối thiểu ${MIN_PASSWORD_LENGTH} ký tự`),
    confirmPassword: z.string().min(1, 'Nhập lại mật khẩu mới'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: 'Mật khẩu nhập lại không khớp',
    path: ['confirmPassword'],
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: 'Mật khẩu mới phải khác mật khẩu hiện tại',
    path: ['newPassword'],
  });

export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

/** POST /auth/set-password — dat mat khau LAN DAU, khong hoi mat khau cu (BR-40). */
export const setPasswordRequestSchema = z
  .object({
    newPassword: z.string().min(MIN_PASSWORD_LENGTH, `Mật khẩu mới tối thiểu ${MIN_PASSWORD_LENGTH} ký tự`),
    confirmPassword: z.string().min(1, 'Nhập lại mật khẩu mới'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: 'Mật khẩu nhập lại không khớp',
    path: ['confirmPassword'],
  });

export type SetPasswordRequest = z.infer<typeof setPasswordRequestSchema>;

// --- Quan ly tai khoan (Admin, UC-19) ---

export const createUserRequestSchema = z.object({
  fullName: z.string().trim().min(1, 'Nhập họ tên'),
  email: z.email('Email không hợp lệ'),
  organization: z.string().trim().min(1, 'Nhập đơn vị'),
  roles: rolesSchema,
});

export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;

export const updateUserRequestSchema = createUserRequestSchema.partial();

export type UpdateUserRequest = z.infer<typeof updateUserRequestSchema>;

/** Khoa tai khoan — RBAC danh 📝 nen bat buoc ly do. */
export const lockUserRequestSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().trim().min(5, 'Nhập lý do, tối thiểu 5 ký tự'),
});

export type LockUserRequest = z.infer<typeof lockUserRequestSchema>;
