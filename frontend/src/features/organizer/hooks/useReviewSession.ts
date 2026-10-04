import { invalidateScoped, setScopedData, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { AttendanceChange, AttendanceRecord, PatchAttendanceRequest, Session } from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import { confirmSession, fetchAttendanceChanges, updateAttendance } from '../api/reviewApi';

/** Xac nhan danh sach. Xong thi lam moi phien + bang + su kien (tom tat phien o MH-20, MH-22). */
export function useConfirmSession(session: Session) {
  return useScopedMutation<Session, unknown, void>({
    mutationFn: () => confirmSession(session.id),
    onSuccess: () =>
      invalidateScoped(
        organizerKeys.session(session.id),
        organizerKeys.sessionAttendance(session.id),
        organizerKeys.event(session.eventId),
        organizerKeys.myEvents(),
      ),
  });
}

/**
 * Sua mot ban ghi sau khi xac nhan. Chen thang ban ghi moi vao bang, va lam moi
 * lich su cua chinh ban ghi do (BR-07) — de mo lich su ngay sau khi sua la thay.
 */
export function useUpdateAttendance(sessionId: string) {
  return useScopedMutation<AttendanceRecord, unknown, { recordId: string; patch: PatchAttendanceRequest }>({
    mutationFn: ({ recordId, patch }) => updateAttendance(recordId, patch),
    onSuccess: async (rec) => {
      setScopedData<AttendanceRecord[]>(organizerKeys.sessionAttendance(sessionId), (cu) =>
        cu?.map((r) => (r.id === rec.id ? rec : r)),
      );
      await invalidateScoped(organizerKeys.attendanceChanges(rec.id));
    },
  });
}

export function useAttendanceChanges(recordId: string | null) {
  return useScopedQuery<AttendanceChange[]>({
    queryKey: organizerKeys.attendanceChanges(recordId ?? ''),
    queryFn: () => fetchAttendanceChanges(recordId!),
    enabled: recordId !== null,
  });
}

