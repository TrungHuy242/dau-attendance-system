import { useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { EventReportResponse } from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import { downloadEventReport, fetchEventReport } from '../api/reportApi';

export function useEventReport(eventId: string | null) {
  return useScopedQuery<EventReportResponse>({
    queryKey: organizerKeys.report(eventId ?? ''),
    queryFn: () => fetchEventReport(eventId!),
    enabled: eventId !== null,
  });
}

export function useExportReport() {
  return useScopedMutation<void, unknown, { eventId: string; fileName: string }>({
    mutationFn: ({ eventId, fileName }) => downloadEventReport(eventId, fileName),
  });
}
