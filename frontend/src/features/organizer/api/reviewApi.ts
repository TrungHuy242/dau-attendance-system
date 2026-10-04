import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  attendanceChangeSchema,
  attendanceRecordSchema,
  sessionSchema,
  type AttendanceChange,
  type AttendanceRecord,
  type PatchAttendanceRequest,
  type Session,
} from '@/shared/schemas';

/** POST /sessions/:id/confirm — chot danh sach cua phien da dong. */
export async function confirmSession(sessionId: string): Promise<Session> {
  const res = await axiosClient.post(`/sessions/${sessionId}/confirm`);
  return sessionSchema.parse(res.data);
}

/** PATCH /attendance/:recordId — UC-17, BR-19: moi lan sua luu cu -> moi, ly do, nguoi, luc. */
export async function updateAttendance(recordId: string, body: PatchAttendanceRequest): Promise<AttendanceRecord> {
  const res = await axiosClient.patch(`/attendance/${recordId}`, body);
  return attendanceRecordSchema.parse(res.data);
}

/** GET /attendance/:recordId/changes — lich su sua cua mot ban ghi. */
export async function fetchAttendanceChanges(recordId: string): Promise<AttendanceChange[]> {
  const res = await axiosClient.get(`/attendance/${recordId}/changes`);
  return z.array(attendanceChangeSchema).parse(res.data);
}

