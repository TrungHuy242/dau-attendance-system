import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  paginatedSchema,
  userSchema,
  userImportResultSchema,
  type CreateUserRequest,
  type Paginated,
  type User,
  type UserImportResult,
  type UserImportRow,
} from '@/shared/schemas';

const trangUserSchema = paginatedSchema(userSchema);

export interface UserQuery {
  page: number;
  pageSize: number;
  search: string;
  role?: string;
  /** `true` = chi tai khoan chua doi mat khau lan dau. */
  mustChangePassword?: boolean;
}

export async function fetchUsers(q: UserQuery): Promise<Paginated<User>> {
  const res = await axiosClient.get('/users', {
    params: {
      page: q.page,
      pageSize: q.pageSize,
      search: q.search || undefined,
      role: q.role || undefined,
      mustChangePassword: q.mustChangePassword ? 'true' : undefined,
      sort: 'fullName:asc',
    },
  });
  return trangUserSchema.parse(res.data);
}

/**
 * POST /users tra 11 truong User + `temporaryPassword` NAM PHANG cung cap (BR-35). Mat khau tam chi
 * xuat hien DUNG MOT LAN o day: khong hien cho Admin thi tai khoan moi khong ai dang nhap duoc.
 */
const createUserResponseSchema = userSchema.extend({ temporaryPassword: z.string().min(1) });

export interface CreatedUser {
  user: User;
  temporaryPassword: string;
}

/** Thao tac mang nhan 📝 trong ma tran phan quyen (docs/04 muc 4) — bat buoc ly do. */
export async function createUser(values: CreateUserRequest, reason: string): Promise<CreatedUser> {
  const res = await axiosClient.post('/users', { ...values, reason });
  const { temporaryPassword, ...user } = createUserResponseSchema.parse(res.data);
  return { user, temporaryPassword };
}

/**
 * POST /users/import — nhap danh sach sinh vien (BR-48). Tat ca hoac khong: mot dong sai -> 400, `details`
 * theo so dong. Thoi gian cho rieng: may chu bam Argon2 tung mat khau (~0,18 s), 200 dong ~36 s — vuot
 * muc 15 s chung cua axiosClient.
 */
const IMPORT_TIMEOUT_MS = 120_000;

export async function importUsers(rows: UserImportRow[], reason: string): Promise<UserImportResult> {
  const res = await axiosClient.post('/users/import', { rows, reason }, { timeout: IMPORT_TIMEOUT_MS });
  return userImportResultSchema.parse(res.data);
}

export async function lockUser(id: string, isActive: boolean, reason: string): Promise<User> {
  const res = await axiosClient.post(`/users/${id}/lock`, { isActive, reason });
  return userSchema.parse(res.data);
}

const resetResponseSchema = z.object({ temporaryPassword: z.string().min(1) });

/**
 * POST /users/:id/reset-password
 *
 * Mat khau tam tra ve DUNG MOT LAN trong phan hoi nay. Khong co endpoint nao
 * xem lai duoc, va no khong bao gio xuat hien trong `GET /users` — dong modal
 * la mat. Ke ca thao tac nay cung vo hieu moi phien cu cua nguoi bi reset.
 */
export async function resetPassword(id: string, reason: string): Promise<string> {
  const res = await axiosClient.post(`/users/${id}/reset-password`, { reason });
  return resetResponseSchema.parse(res.data).temporaryPassword;
}

/** POST /users/:id/organizer — cap / thu quyen Nguoi quan ly su kien, bat buoc ly do (BR-01). */
export async function setOrganizer(userId: string, grant: boolean, reason: string): Promise<User> {
  const res = await axiosClient.post(`/users/${userId}/organizer`, { grant, reason });
  return userSchema.parse(res.data);
}
