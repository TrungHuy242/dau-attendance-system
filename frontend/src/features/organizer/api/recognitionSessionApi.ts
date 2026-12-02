import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import type { LivenessMode, MovementDirection } from '@/shared/constants/attendance';
import {
  attendanceRecordSchema,
  sessionSchema,
  type AttendanceRecord,
  type ManualAttendanceRequest,
  type ManualMovementRequest,
  type Session,
} from '@/shared/schemas';

/** GET /sessions/:id */
export async function fetchSession(sessionId: string): Promise<Session> {
  const res = await axiosClient.get(`/sessions/${sessionId}`);
  return sessionSchema.parse(res.data);
}

/** GET /sessions/:id/attendance */
export async function fetchSessionAttendance(sessionId: string): Promise<AttendanceRecord[]> {
  const res = await axiosClient.get(`/sessions/${sessionId}/attendance`);
  return z.array(attendanceRecordSchema).parse(res.data);
}

/**
 * POST /sessions/:id/attendance/manual — UC-15, BR-17: bat buoc nguyen nhan + ly do.
 *
 * Day la CHO DUY NHAT FE gui `participantId`, va la dung: nguoi quan ly chon nguoi bang tay, co ly
 * do, co Audit Log. Duong nhan dien tu dong thi KHONG BAO GIO gui (CLAUDE.md muc 6).
 */
export async function recordManualAttendance(
  sessionId: string,
  body: ManualAttendanceRequest,
): Promise<AttendanceRecord> {
  const res = await axiosClient.post(`/sessions/${sessionId}/attendance/manual`, body);
  return attendanceRecordSchema.parse(res.data);
}

/**
 * POST /sessions/:id/attendance/manual-movement — BR-63: check-out (OUT) / vao lai (IN) thu cong,
 * bat buoc nguyen nhan + ly do. Nguoi quan ly chon nguoi bang tay, co Audit Log — giong check-in thu cong.
 */
export async function recordManualMovement(sessionId: string, body: ManualMovementRequest): Promise<AttendanceRecord> {
  const res = await axiosClient.post(`/sessions/${sessionId}/attendance/manual-movement`, body);
  return attendanceRecordSchema.parse(res.data);
}

/** POST /sessions/:id/close — "Ket thuc phien" o MH-23 (chot 24/09/2026). */
export async function closeSession(sessionId: string): Promise<Session> {
  const res = await axiosClient.post(`/sessions/${sessionId}/close`);
  return sessionSchema.parse(res.data);
}

/** PUT /sessions/:id/checkout — Truong ban bat / tat theo doi check-out (docs/09 BR-79). Da co luot ra thi may chu 409. */
export async function setSessionCheckout(sessionId: string, enabled: boolean): Promise<Session> {
  const res = await axiosClient.put(`/sessions/${sessionId}/checkout`, { enabled });
  return sessionSchema.parse(res.data);
}

/** PUT /sessions/:id/liveness — Truong ban doi che do chong gia mao MOT cua (docs/09 BR-74, BR-77). May chu chan nguoi khac. */
export async function setSessionLiveness(sessionId: string, direction: MovementDirection, mode: LivenessMode): Promise<Session> {
  const res = await axiosClient.put(`/sessions/${sessionId}/liveness`, { direction, mode });
  return sessionSchema.parse(res.data);
}
