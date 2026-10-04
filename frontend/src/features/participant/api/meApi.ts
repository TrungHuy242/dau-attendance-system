import axios from 'axios';
import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  faceProfileSchema,
  myAttendanceRowSchema,
  mySessionDetailSchema,
  type FaceProfile,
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
