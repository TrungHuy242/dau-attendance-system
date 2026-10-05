import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  paginatedSchema,
  userSchema,
  type CreateUserRequest,
  type Paginated,
  type User,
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

/** Thao tac mang nhan 📝 trong ma tran phan quyen (docs/04 muc 4) — bat buoc ly do. */
export async function createUser(values: CreateUserRequest, reason: string): Promise<User> {
  const res = await axiosClient.post('/users', { ...values, reason });
  return userSchema.parse(res.data);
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
