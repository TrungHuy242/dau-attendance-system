import { useScopedQuery } from '@/shared/api/scopedQuery';
import type { AttendanceChange, AuditLog, Paginated } from '@/shared/schemas';
import {
  fetchAttendanceChanges,
  fetchAuditLogs,
  type AuditLogListQuery,
} from '../api/auditLogApi';
import { adminKeys } from '../api/queryKeys';

export function useAuditLogs(q: AuditLogListQuery) {
  return useScopedQuery<Paginated<AuditLog>>({
    queryKey: adminKeys.auditLogs(q),
    queryFn: () => fetchAuditLogs(q),
    placeholderData: (truoc) => truoc,
  });
}

/** Chi goi khi Drawer mo va dong duoc chon la mot lan sua diem danh. */
export function useAttendanceChanges(recordId: string | null) {
  return useScopedQuery<AttendanceChange[]>({
    queryKey: adminKeys.attendanceChanges(recordId ?? 'khong-co'),
    queryFn: () => fetchAttendanceChanges(recordId!),
    enabled: recordId !== null,
  });
}
