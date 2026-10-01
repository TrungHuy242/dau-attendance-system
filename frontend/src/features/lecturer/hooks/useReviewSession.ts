import { invalidateScoped, setScopedData, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { AttendanceChange, AttendanceRecord, PatchAttendanceRequest, Session } from '@/shared/schemas';
import { lecturerKeys } from '../api/queryKeys';
import { confirmSession, fetchAttendanceChanges, updateAttendance } from '../api/reviewApi';

/** Xac nhan buoi. Xong thi lam moi buoi + bang + lich su buoi cua lop (S-21). */
export function useConfirmSession(session: Session) {
  return useScopedMutation<Session, unknown, void>({
    mutationFn: () => confirmSession(session.id),
    onSuccess: () =>
      invalidateScoped(
        lecturerKeys.session(session.id),
        lecturerKeys.sessionAttendance(session.id),
        lecturerKeys.classSessions(session.classSectionId),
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
      setScopedData<AttendanceRecord[]>(lecturerKeys.sessionAttendance(sessionId), (cu) =>
        cu?.map((r) => (r.id === rec.id ? rec : r)),
      );
      await invalidateScoped(lecturerKeys.attendanceChanges(rec.id));
    },
  });
}

export function useAttendanceChanges(recordId: string | null) {
  return useScopedQuery<AttendanceChange[]>({
    queryKey: lecturerKeys.attendanceChanges(recordId ?? ''),
    queryFn: () => fetchAttendanceChanges(recordId!),
    enabled: recordId !== null,
  });
}

