import { useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { AttendanceReportResponse } from '@/shared/schemas';
import { lecturerKeys } from '../api/queryKeys';
import { downloadAttendanceReport, fetchAttendanceReport } from '../api/reportApi';

export function useAttendanceReport(classSectionId: string | null) {
  return useScopedQuery<AttendanceReportResponse>({
    queryKey: lecturerKeys.report(classSectionId ?? ''),
    queryFn: () => fetchAttendanceReport(classSectionId!),
    enabled: classSectionId !== null,
  });
}

export function useExportReport() {
  return useScopedMutation<void, unknown, { classSectionId: string; fileName: string }>({
    mutationFn: ({ classSectionId, fileName }) => downloadAttendanceReport(classSectionId, fileName),
  });
}
