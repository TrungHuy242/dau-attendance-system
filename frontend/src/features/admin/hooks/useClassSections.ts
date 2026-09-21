import { useScopedQuery } from '@/shared/api/scopedQuery';
import type { ClassSection, Paginated } from '@/shared/schemas';
import { fetchClassSections, type ClassSectionQuery } from '../api/classSectionApi';
import { adminKeys } from '../api/queryKeys';

/** Danh sach lop hoc phan toan truong (S-12, S-14). */
export function useClassSections(q: ClassSectionQuery) {
  return useScopedQuery<Paginated<ClassSection>>({
    queryKey: adminKeys.classSections(q),
    queryFn: () => fetchClassSections(q),
    // Giu trang cu trong luc doi trang moi, tranh bang nhay ve rong roi day lai.
    placeholderData: (truoc) => truoc,
  });
}
