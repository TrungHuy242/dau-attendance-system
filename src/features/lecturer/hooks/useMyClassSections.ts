import { useQuery } from '@tanstack/react-query';
import { fetchMyClassSections } from '../api/classSectionApi';
import { lecturerKeys } from '../api/queryKeys';

/** Danh sach lop hoc phan cua giang vien dang dang nhap (S-20). */
export function useMyClassSections() {
  return useQuery({
    queryKey: lecturerKeys.classSections(),
    queryFn: fetchMyClassSections,
  });
}
