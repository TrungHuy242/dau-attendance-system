import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import { faceVerificationSchema, type FaceVerification } from '@/shared/schemas';

/**
 * GET /admin/face-verifications — ho so "Cho xac minh", CHI XEM (UC-22). Parse bang schema `.strict()`:
 * may chu tra them truong anh / dac trung la hong ngay o day, khong bao gio ve len man hinh (BR-27).
 */
export async function fetchFaceVerifications(): Promise<FaceVerification[]> {
  const res = await axiosClient.get('/admin/face-verifications');
  return z.array(faceVerificationSchema).parse(res.data);
}
