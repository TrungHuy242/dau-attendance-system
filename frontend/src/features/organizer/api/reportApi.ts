import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import type { MovementDirection } from '@/shared/constants/attendance';
import {
  attendanceMovementSchema,
  eventFlowResponseSchema,
  eventReportResponseSchema,
  movementLogRowSchema,
  type AttendanceMovement,
  type EventFlowResponse,
  type EventReportResponse,
  type MovementLogRow,
} from '@/shared/schemas';

/** GET /reports/events/:id — chi su kien minh quan ly (may chu tra 403 neu khong). */
export async function fetchEventReport(eventId: string): Promise<EventReportResponse> {
  const res = await axiosClient.get(`/reports/events/${eventId}`);
  return eventReportResponseSchema.parse(res.data);
}

/** Ba byte BOM UTF-8: EF BB BF. */
const BOM = new Uint8Array([0xef, 0xbb, 0xbf]);

/**
 * Excel tren Windows mo CSV khong co BOM theo bang ma ANSI -> ten co dau vo thanh
 * "Nguyá»…n". Mock da ghi BOM, nhung FE van tu dam bao: backend that quen ghi thi
 * file tai ve van mo dung. Da co BOM thi giu nguyen, khong ghi hai lan.
 */
export async function withUtf8Bom(blob: Blob): Promise<Blob> {
  const dau = new Uint8Array(await blob.slice(0, 3).arrayBuffer());
  const daCo = dau.length === 3 && dau.every((b, i) => b === BOM[i]);
  return daCo ? blob : new Blob([BOM, blob], { type: blob.type || 'text/csv;charset=utf-8' });
}

async function taiBlob(path: string, fileName: string): Promise<void> {
  const res = await axiosClient.get<Blob>(path, { responseType: 'blob' });
  const url = URL.createObjectURL(await withUtf8Bom(res.data));
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * GET /reports/events/:id/export — tai file ve may. Object URL thu hoi NGAY sau khi bam
 * tai: khong giu du lieu nguoi tham gia trong bo nho lau hon can thiet.
 */
export async function downloadEventReport(eventId: string, fileName: string): Promise<void> {
  return taiBlob(`/reports/events/${eventId}/export`, fileName);
}

/**
 * GET /reports/events/:id/export?includeEmail=true — xuat bao cao co cot email (chi Truong ban va GUESTS).
 */
export async function downloadEventReportWithEmail(eventId: string, fileName: string): Promise<void> {
  return taiBlob(`/reports/events/${eventId}/export?includeEmail=true`, fileName);
}

/**
 * GET /reports/events/:id/contacts — xuat danh sach lien he nguoi dong y (chi Truong ban va GUESTS).
 */
export async function downloadEventContacts(eventId: string, fileName: string): Promise<void> {
  return taiBlob(`/reports/events/${eventId}/contacts`, fileName);
}

/** GET /reports/events/:id/flow — luot vao / ra moi khoang 10 phut cho bieu do (docs/09 muc 5). */
export async function fetchEventFlow(eventId: string): Promise<EventFlowResponse> {
  const res = await axiosClient.get(`/reports/events/${eventId}/flow`);
  return eventFlowResponseSchema.parse(res.data);
}

/** GET /attendance/:recordId/movements — dong thoi gian ra / vao cua mot nguoi. */
export async function fetchMovements(recordId: string): Promise<AttendanceMovement[]> {
  const res = await axiosClient.get(`/attendance/${recordId}/movements`);
  return z.array(attendanceMovementSchema).parse(res.data);
}

/** GET /reports/events/:id/movements — "Nhat ky ra/vao": moi luot vao / ra theo thoi gian (docs/09 muc 5b). */
export async function fetchEventMovements(eventId: string): Promise<MovementLogRow[]> {
  const res = await axiosClient.get(`/reports/events/${eventId}/movements`);
  return z.array(movementLogRowSchema).parse(res.data);
}

/** POST /attendance/:recordId/movements — Truong ban them luot SAU khi phien da xac nhan (docs/09 BR-67). */
export async function addMovement(
  recordId: string,
  body: { direction: MovementDirection; at: string; reason: string },
): Promise<AttendanceMovement[]> {
  const res = await axiosClient.post(`/attendance/${recordId}/movements`, body);
  return z.array(attendanceMovementSchema).parse(res.data);
}

/** DELETE /attendance/:recordId/movements/:movementId — xoa mot luot, bat buoc ly do (BR-67). */
export async function deleteMovement(recordId: string, movementId: string, reason: string): Promise<AttendanceMovement[]> {
  const res = await axiosClient.delete(`/attendance/${recordId}/movements/${movementId}`, { data: { reason } });
  return z.array(attendanceMovementSchema).parse(res.data);
}

/** GET /reports/events/:id/movements/export — CSV "Luot ra vao", moi luot mot dong. */
export async function downloadEventMovements(eventId: string, fileName: string): Promise<void> {
  return taiBlob(`/reports/events/${eventId}/movements/export`, fileName);
}

/** GET /events/:id/registrations/export — CSV dang ky kem cau tra loi bieu mau (Truong ban + Nhom Moi khach, BR-85). */
export async function downloadEventRegistrations(eventId: string, fileName: string): Promise<void> {
  return taiBlob(`/events/${eventId}/registrations/export`, fileName);
}
