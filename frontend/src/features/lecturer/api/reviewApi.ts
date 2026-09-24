import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  attendanceChangeSchema,
  attendanceRecordSchema,
  sessionPresenceResponseSchema,
  sessionSchema,
  type AttendanceChange,
  type AttendanceRecord,
  type ConfirmSessionRequest,
  type PatchAttendanceRequest,
  type Session,
  type SessionPresenceResponse,
} from '@/shared/schemas';

/**
 * POST /sessions/:id/confirm — UC-11. Phai gui DU moi SV cua buoi dung mot dong;
 * may chu tu choi danh sach thieu (xem handler — truoc day no lang le bo qua).
 */
export async function confirmSession(sessionId: string, body: ConfirmSessionRequest): Promise<Session> {
  const res = await axiosClient.post(`/sessions/${sessionId}/confirm`, body);
  return sessionSchema.parse(res.data);
}

/** PATCH /attendance/:recordId — UC-12, BR-07: moi lan sua luu cu -> moi, ly do, nguoi, luc. */
export async function updateAttendance(recordId: string, body: PatchAttendanceRequest): Promise<AttendanceRecord> {
  const res = await axiosClient.patch(`/attendance/${recordId}`, body);
  return attendanceRecordSchema.parse(res.data);
}

/** GET /attendance/:recordId/changes — lich su sua cua mot ban ghi. */
export async function fetchAttendanceChanges(recordId: string): Promise<AttendanceChange[]> {
  const res = await axiosClient.get(`/attendance/${recordId}/changes`);
  return z.array(attendanceChangeSchema).parse(res.data);
}

/**
 * GET /sessions/:id/presence — dung o S-25 lay `summary` (BR-29: thoi luong UOC TINH
 * + so su kien da hieu chinh), va o S-27 lay ca timeline.
 */
export async function fetchSessionPresence(sessionId: string): Promise<SessionPresenceResponse> {
  const res = await axiosClient.get(`/sessions/${sessionId}/presence`);
  return sessionPresenceResponseSchema.parse(res.data);
}
