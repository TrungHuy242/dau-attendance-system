import { axiosClient } from '@/shared/api/axiosClient';
import { attendanceReportResponseSchema, type AttendanceReportResponse } from '@/shared/schemas';

/** GET /reports/attendance — GV BAT BUOC truyen lop va chi lop duoc phan cong (A.6.3). */
export async function fetchAttendanceReport(classSectionId: string): Promise<AttendanceReportResponse> {
  const res = await axiosClient.get('/reports/attendance', { params: { classSectionId } });
  return attendanceReportResponseSchema.parse(res.data);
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

/**
 * GET /reports/attendance/export — tai file ve may. Object URL thu hoi NGAY sau khi
 * bam tai: khong giu du lieu SV trong bo nho lau hon can thiet.
 */
export async function downloadAttendanceReport(classSectionId: string, fileName: string): Promise<void> {
  const res = await axiosClient.get<Blob>('/reports/attendance/export', {
    params: { classSectionId },
    responseType: 'blob',
  });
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
