import { axiosClient } from '@/shared/api/axiosClient';
import {
  attendanceChangeSchema,
  auditLogSchema,
  paginatedSchema,
  type AttendanceChange,
  type AuditLog,
  type Paginated,
} from '@/shared/schemas';
import { z } from 'zod';

const trangSchema = paginatedSchema(auditLogSchema);

export interface AuditLogListQuery {
  page: number;
  pageSize: number;
  search: string;
  actorRole?: string;
  action?: string;
  targetType?: string;
  from?: string;
  to?: string;
}

export async function fetchAuditLogs(q: AuditLogListQuery): Promise<Paginated<AuditLog>> {
  const res = await axiosClient.get('/audit-logs', {
    params: {
      page: q.page,
      pageSize: q.pageSize,
      search: q.search || undefined,
      actorRole: q.actorRole || undefined,
      action: q.action || undefined,
      targetType: q.targetType || undefined,
      from: q.from || undefined,
      to: q.to || undefined,
      sort: 'createdAt:desc',
    },
  });
  return trangSchema.parse(res.data);
}

/**
 * Lich su sua ket qua diem danh cua mot ban ghi.
 * Dung cho Drawer chi tiet: hanh dong sua ket qua check-in phai hien gia tri CU -> MOI,
 * khong chi noi "co ai do da sua" (CLAUDE.md muc 8).
 */
export async function fetchAttendanceChanges(recordId: string): Promise<AttendanceChange[]> {
  const res = await axiosClient.get(`/attendance/${recordId}/changes`);
  return z.array(attendanceChangeSchema).parse(res.data);
}
