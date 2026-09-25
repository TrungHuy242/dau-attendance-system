import { axiosClient } from '@/shared/api/axiosClient';
import { attendanceReportResponseSchema, type AttendanceReportResponse } from '@/shared/schemas';

/** GET /reports/attendance — GV BAT BUOC truyen lop va chi lop duoc phan cong (A.6.3). */
export async function fetchAttendanceReport(classSectionId: string): Promise<AttendanceReportResponse> {
  const res = await axiosClient.get('/reports/attendance', { params: { classSectionId } });
  return attendanceReportResponseSchema.parse(res.data);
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
  const url = URL.createObjectURL(res.data);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
