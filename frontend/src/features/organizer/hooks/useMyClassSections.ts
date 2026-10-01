import { useScopedQuery } from '@/shared/api/scopedQuery';
import type { ClassSection } from '@/shared/schemas';
import { fetchMyClassSections } from '../api/classSectionApi';
import { organizerKeys } from '../api/queryKeys';

/**
 * Danh sach lop hoc phan cua giang vien dang dang nhap (S-20).
 *
 * Di qua `useScopedQuery` chu khong `useQuery` truc tiep: khoa cache bat buoc
 * mang `user.id` (xem SEC-01 trong TODO.md).
 */
export function useMyClassSections() {
  return useScopedQuery<ClassSection[]>({
    queryKey: organizerKeys.classSections(),
    queryFn: fetchMyClassSections,
  });
}
