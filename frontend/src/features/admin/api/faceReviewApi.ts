import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import { faceReviewSchema, type FaceReview } from '@/shared/schemas';

/**
 * GET /admin/face-reviews — hang cho duyet trung. Parse bang schema `.strict()`: may chu tra them
 * truong anh / dac trung la hong ngay o day, khong bao gio ve len man hinh (BR-27).
 */
export async function fetchFaceReviews(): Promise<FaceReview[]> {
  const res = await axiosClient.get('/admin/face-reviews', { params: { status: 'PENDING' } });
  return z.array(faceReviewSchema).parse(res.data);
}

/** POST /admin/face-reviews/:id/approve|reject — bat buoc ly do. */
export async function decideFaceReview(id: string, approve: boolean, reason: string): Promise<FaceReview> {
  const res = await axiosClient.post(`/admin/face-reviews/${id}/${approve ? 'approve' : 'reject'}`, { reason });
  return faceReviewSchema.parse(res.data);
}
