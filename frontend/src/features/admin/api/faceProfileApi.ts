import { axiosClient } from '@/shared/api/axiosClient';
import {
  faceProfileSchema,
  paginatedSchema,
  type FaceProfile,
  type Paginated,
} from '@/shared/schemas';

const trangSchema = paginatedSchema(faceProfileSchema);

export interface FaceProfileListQuery {
  page: number;
  pageSize: number;
  search: string;
  status?: string;
}

/**
 * GET /face-profiles
 *
 * Phan hoi parse qua chinh `faceProfileSchema` — schema do KHONG co truong anh
 * hay embedding. Neu backend lo tay them mot truong `imageUrl`, no se khong lot
 * duoc vao kieu du lieu cua man hinh nay (BR-27).
 */
export async function fetchFaceProfiles(
  q: FaceProfileListQuery,
): Promise<Paginated<FaceProfile>> {
  const res = await axiosClient.get('/face-profiles', {
    params: {
      page: q.page,
      pageSize: q.pageSize,
      search: q.search || undefined,
      status: q.status || undefined,
      sort: 'fullName:asc',
    },
  });
  return trangSchema.parse(res.data);
}

/** POST /face-profiles/:userId/disable — bat buoc ly do. */
export async function disableFaceProfile(userId: string, reason: string): Promise<FaceProfile> {
  const res = await axiosClient.post(`/face-profiles/${userId}/disable`, { reason });
  return faceProfileSchema.parse(res.data);
}

/** DELETE /face-profiles/:userId — xoa dac trung, trang thai ve NOT_ENROLLED. */
export async function deleteFaceProfile(userId: string, reason: string): Promise<FaceProfile> {
  const res = await axiosClient.delete(`/face-profiles/${userId}`, { data: { reason } });
  return faceProfileSchema.parse(res.data);
}
