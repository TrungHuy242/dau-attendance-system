import axios from 'axios';
import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  faceProfileSchema,
  myAttendanceRowSchema,
  myClassSummarySchema,
  mySessionDetailSchema,
  type FaceProfile,
  type MyAttendanceRow,
  type MyClassSummary,
  type MySessionDetail,
} from '@/shared/schemas';

/**
 * Endpoint cua SV — RBAC 4.3. KHONG co tham so studentId o dau ca: danh tinh la
 * cua token. Ham nao nhan studentId o day la sai thiet ke.
 */

/** 404 = chua co ho so -> null (trang thai "Chua dang ky"), khong phai loi. */
export async function fetchMyFaceProfile(): Promise<FaceProfile | null> {
  try {
    const res = await axiosClient.get('/me/face-profile');
    return faceProfileSchema.parse(res.data);
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
}

export async function fetchMyClassSections(): Promise<MyClassSummary[]> {
  const res = await axiosClient.get('/me/class-sections');
  return z.array(myClassSummarySchema).parse(res.data);
}

/** `classSectionId` de trong = moi lop. Loc o MAY CHU, cung duong S-41 di. */
export async function fetchMyAttendance(classSectionId?: string): Promise<MyAttendanceRow[]> {
  const res = await axiosClient.get('/me/attendance', { params: classSectionId ? { classSectionId } : undefined });
  return z.array(myAttendanceRowSchema).parse(res.data);
}

export async function fetchMySession(sessionId: string): Promise<MySessionDetail> {
  const res = await axiosClient.get(`/me/sessions/${encodeURIComponent(sessionId)}`);
  return mySessionDetailSchema.parse(res.data);
}
