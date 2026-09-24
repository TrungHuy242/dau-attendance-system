import { axiosClient } from '@/shared/api/axiosClient';
import {
  enrollmentCaptureResponseSchema,
  faceProfileSchema,
  type EnrollmentCaptureResponse,
  type FaceProfile,
} from '@/shared/schemas';

/**
 * POST /enrollment/capture — BR-18: anh CHI den tu webcam, chup truc tiep.
 * Khong co ham nao trong feature nay nhan mot File hay Blob tu may nguoi dung.
 */
export async function captureEnrollment(
  studentId: string,
  imageBase64: string,
): Promise<EnrollmentCaptureResponse> {
  const res = await axiosClient.post('/enrollment/capture', { studentId, imageBase64 });
  return enrollmentCaptureResponseSchema.parse(res.data);
}

/**
 * POST /enrollment/confirm — BR-14. `identityVerified` luon la `true` o day vi nut
 * chi bat duoc sau khi GV tick o doi chieu the; may chu van tu kiem lai.
 */
export async function confirmEnrollment(studentId: string): Promise<FaceProfile> {
  const res = await axiosClient.post('/enrollment/confirm', { studentId, identityVerified: true });
  return faceProfileSchema.parse(res.data);
}
