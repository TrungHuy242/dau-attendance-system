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
  classSectionId?: string;
  status?: string;
}

/**
 * GET /face-profiles
 *
 * Phan hoi parse qua chinh `faceProfileSchema` — schema do KHONG co truong anh
 * hay embedding. Neu backend lo tay them mot truong `imageUrl`, no se khong lot
 * duoc vao kieu du lieu cua man hinh nay (BR-13, file 01 muc 4.2).
 */
export async function fetchFaceProfiles(
  q: FaceProfileListQuery,
): Promise<Paginated<FaceProfile>> {
  const res = await axiosClient.get('/face-profiles', {
    params: {
      page: q.page,
      pageSize: q.pageSize,
      search: q.search || undefined,
      classSectionId: q.classSectionId || undefined,
      status: q.status || undefined,
      sort: 'studentCode:asc',
    },
  });
  return trangSchema.parse(res.data);
}

/** POST /face-profiles/:studentId/disable — RBAC 4.2 danh 📝. */
export async function disableFaceProfile(studentId: string, reason: string): Promise<FaceProfile> {
  const res = await axiosClient.post(`/face-profiles/${studentId}/disable`, { reason });
  return faceProfileSchema.parse(res.data);
}

/** DELETE /face-profiles/:studentId — xoa embedding, trang thai ve NOT_ENROLLED. */
export async function deleteFaceProfile(studentId: string, reason: string): Promise<FaceProfile> {
  const res = await axiosClient.delete(`/face-profiles/${studentId}`, { data: { reason } });
  return faceProfileSchema.parse(res.data);
}
