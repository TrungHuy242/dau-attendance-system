import { useScopedQuery } from '@/shared/api/scopedQuery';
import type { FaceProfile, Paginated } from '@/shared/schemas';
import { fetchFaceProfiles, type FaceProfileListQuery } from '../api/faceProfileApi';
import { adminKeys } from '../api/queryKeys';

/** Danh sach trang thai ho so khuon mat (MH-13). Khong co anh, khong co embedding. */
export function useFaceProfiles(q: FaceProfileListQuery) {
  return useScopedQuery<Paginated<FaceProfile>>({
    queryKey: adminKeys.faceProfiles(q),
    queryFn: () => fetchFaceProfiles(q),
    placeholderData: (truoc) => truoc,
  });
}
