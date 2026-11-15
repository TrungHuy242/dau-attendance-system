import { useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { EventReportResponse } from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import {
  downloadEventContacts,
  downloadEventReport,
  downloadEventReportWithEmail,
  fetchEventReport,
} from '../api/reportApi';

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

export function useExportReportWithEmail() {
  return useScopedMutation<void, unknown, { eventId: string; fileName: string }>({
    mutationFn: ({ eventId, fileName }) => downloadEventReportWithEmail(eventId, fileName),
  });
}

export function useExportContacts() {
  return useScopedMutation<void, unknown, { eventId: string; fileName: string }>({
    mutationFn: ({ eventId, fileName }) => downloadEventContacts(eventId, fileName),
  });
}
