import { useScopedQuery } from '@/shared/api/scopedQuery';
import type { Paginated, User } from '@/shared/schemas';
import { adminKeys } from '../api/queryKeys';
import { fetchUsers, type UserQuery } from '../api/userApi';

/** Danh sach tai khoan toan he thong (MH-11). */
export function useUsers(q: UserQuery) {
  return useScopedQuery<Paginated<User>>({
    queryKey: adminKeys.users(q),
    queryFn: () => fetchUsers(q),
    placeholderData: (truoc) => truoc,
  });
}
