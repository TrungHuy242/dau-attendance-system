import axios from 'axios';
import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  faceProfileSchema,
  myRegistrationSchema,
  myAttendanceRowSchema,
  mySessionDetailSchema,
  type FaceProfile,
  type MyRegistration,
  type SubmitFaceRequest,
  type UploadFaceRequest,
  type MyAttendanceRow,
  type MySessionDetail,
} from '@/shared/schemas';

/**
 * Endpoint cua nguoi tham gia. KHONG co tham so id nguoi o dau ca: danh tinh la
 * cua token. Ham nao nhan participantId o day la sai thiet ke.
 */

/** 404 = chua co ho so -> null (trang thai "Chua co ho so"), khong phai loi. */
export async function fetchMyFaceProfile(): Promise<FaceProfile | null> {
  try {
    const res = await axiosClient.get('/me/face-profile');
    return faceProfileSchema.parse(res.data);
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
}

/** Ket qua cua minh o cac su kien da dong / da xac nhan phien (MH-32). */
export async function fetchMyAttendance(): Promise<MyAttendanceRow[]> {
  const res = await axiosClient.get('/me/attendance');
  return z.array(myAttendanceRowSchema).parse(res.data);
}

export async function fetchMySession(sessionId: string): Promise<MySessionDetail> {
  const res = await axiosClient.get(`/me/sessions/${encodeURIComponent(sessionId)}`);
  return mySessionDetailSchema.parse(res.data);
}

/** GET /me/registrations — su kien minh da dang ky (MH-30). */
export async function fetchMyRegistrations(): Promise<MyRegistration[]> {
  const res = await axiosClient.get('/me/registrations');
  return z.array(myRegistrationSchema).parse(res.data);
}

/** DELETE /events/:id/registrations/me — huy ngay tren tab "Sap toi" (MH-32). BR-34: truoc han, tra cho ngay. */
export async function cancelMyRegistration(eventId: string): Promise<void> {
  await axiosClient.delete(`/events/${encodeURIComponent(eventId)}/registrations/me`);
}

/** POST /me/face-profile — gui khuon mat kem ve thu thach va dong y (MH-31). */
export async function submitFace(values: SubmitFaceRequest): Promise<FaceProfile> {
  const res = await axiosClient.post('/me/face-profile', values);
  return faceProfileSchema.parse(res.data);
}

/** DELETE /me/face-profile — BR-28: tu xoa du lieu khuon mat. */
export async function deleteMyFace(): Promise<FaceProfile> {
  const res = await axiosClient.delete('/me/face-profile');
  return faceProfileSchema.parse(res.data);
}

/**
 * POST /me/face-profile/upload — gui khuon mat bang ANH TAI LEN (BR-24). `imageBase64` la anh DA VE
 * LAI qua canvas (xoa EXIF, canh dai <= 640px). Dat thi ho so PENDING_VERIFICATION (BR-26).
 */
export async function uploadFace(values: UploadFaceRequest): Promise<FaceProfile> {
  const res = await axiosClient.post('/me/face-profile/upload', values);
  return faceProfileSchema.parse(res.data);
}
