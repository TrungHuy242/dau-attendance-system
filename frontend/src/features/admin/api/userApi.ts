import { axiosClient } from '@/shared/api/axiosClient';
import { paginatedSchema, userSchema, type User } from '@/shared/schemas';

const trangUserSchema = paginatedSchema(userSchema);

/** Danh sach giang vien de chon khi phan cong (S-14). */
export async function fetchLecturers(): Promise<User[]> {
  const res = await axiosClient.get('/users', {
    params: { role: 'LECTURER', pageSize: 200, sort: 'fullName:asc' },
  });
  return trangUserSchema.parse(res.data).items;
}
