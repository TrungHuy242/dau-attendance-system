import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { MovementDirection } from '@/shared/constants/attendance';
import type { AttendanceMovement, EventFlowResponse, EventReportResponse, MovementLogRow } from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import {
  addMovement,
  deleteMovement,
  downloadEventContacts,
  downloadEventReport,
  downloadEventMovements,
  downloadEventRegistrations,
  downloadEventReportWithEmail,
  fetchEventFlow,
  fetchEventMovements,
  fetchEventReport,
  fetchMovements,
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

export function useEventFlow(eventId: string | null) {
  return useScopedQuery<EventFlowResponse>({
    queryKey: organizerKeys.reportFlow(eventId ?? ''),
    queryFn: () => fetchEventFlow(eventId!),
    enabled: eventId !== null,
  });
}

/** Dong thoi gian mot nguoi — chi tai khi mo ngan keo (recordId khac null). */
export function useMovements(recordId: string | null) {
  return useScopedQuery<AttendanceMovement[]>({
    queryKey: organizerKeys.movements(recordId ?? ''),
    queryFn: () => fetchMovements(recordId!),
    enabled: recordId !== null,
  });
}

/** Nhat ky ra/vao cua su kien (docs/09 muc 5b). Dang chay su kien thi lam moi moi 10 giay. */
/** `lamMoiMs`: trang nhat ky 10 giay; the "Luot ra/vao" tren man check-in (N12) hoi nhanh hon vi phien dang chay. */
export function useEventMovements(eventId: string, lamMoiMs = 10_000) {
  return useScopedQuery<MovementLogRow[]>({
    queryKey: organizerKeys.eventMovements(eventId),
    queryFn: () => fetchEventMovements(eventId),
    refetchInterval: lamMoiMs,
  });
}

/** BR-67: them / xoa luot sau xac nhan. Thanh cong thi tai lai dong thoi gian + moi bao cao / nhat ky (cung tien to). */
function lamMoiSauSua(recordId: string) {
  return invalidateScoped(organizerKeys.movements(recordId), organizerKeys.reportsAll(), organizerKeys.sessionsAll());
}

export function useAddMovement(recordId: string) {
  return useScopedMutation<AttendanceMovement[], unknown, { direction: MovementDirection; at: string; reason: string }>({
    mutationFn: (body) => addMovement(recordId, body),
    onSuccess: () => lamMoiSauSua(recordId),
  });
}

export function useDeleteMovement(recordId: string) {
  return useScopedMutation<AttendanceMovement[], unknown, { movementId: string; reason: string }>({
    mutationFn: ({ movementId, reason }) => deleteMovement(recordId, movementId, reason),
    onSuccess: () => lamMoiSauSua(recordId),
  });
}

export function useExportMovements() {
  return useScopedMutation<void, unknown, { eventId: string; fileName: string }>({
    mutationFn: ({ eventId, fileName }) => downloadEventMovements(eventId, fileName),
  });
}

export function useExportRegistrations() {
  return useScopedMutation<void, unknown, { eventId: string; fileName: string }>({
    mutationFn: ({ eventId, fileName }) => downloadEventRegistrations(eventId, fileName),
  });
}
