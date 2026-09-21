import { useScopedQuery } from '@/shared/api/scopedQuery';
import type { User } from '@/shared/schemas';
import { adminKeys } from '../api/queryKeys';
import { fetchLecturers } from '../api/userApi';

/** Danh sach giang vien de chon khi phan cong (S-14). */
export function useLecturers() {
  return useScopedQuery<User[]>({
    queryKey: adminKeys.lecturers(),
    queryFn: fetchLecturers,
  });
}
