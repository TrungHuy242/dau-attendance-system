import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { AttendanceRecord, ManualAttendanceRequest, Session } from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import {
  closeSession,
  fetchSession,
  fetchSessionAttendance,
  recordManualAttendance,
} from '../api/recognitionSessionApi';

export function useSession(sessionId: string) {
  return useScopedQuery<Session>({
    queryKey: organizerKeys.session(sessionId),
    queryFn: () => fetchSession(sessionId),
  });
}

/**
 * Bang diem danh cua buoi, cho S-23.
 *
 * `staleTime: Infinity` + khong tu refetch: dac ta S-23 va Phu luc A.8 — chi tai
 * lai o HAI thoi diem, mo man hinh va dong buoi. Giua hai luc do, ban ghi moi den
 * tu phan hoi nhan dien va duoc chen thang vao cache. De Query tu refetch theo
 * `staleTime` mac dinh thi bang se nhay ve trang thai cu mot nhip moi 30 giay.
 */
export function useSessionAttendance(sessionId: string) {
  return useScopedQuery<AttendanceRecord[]>({
    queryKey: organizerKeys.sessionAttendance(sessionId),
    queryFn: () => fetchSessionAttendance(sessionId),
    staleTime: Infinity,
    refetchOnMount: 'always',
  });
}

export function useManualAttendance(sessionId: string) {
  return useScopedMutation<AttendanceRecord, unknown, ManualAttendanceRequest>({
    mutationFn: (body) => recordManualAttendance(sessionId, body),
  });
}

export function useCloseSession(sessionId: string) {
  return useScopedMutation<Session, unknown, void>({
    mutationFn: () => closeSession(sessionId),
    // Thoi diem thu hai duoc refetch: dong buoi.
    onSuccess: () =>
      invalidateScoped(organizerKeys.session(sessionId), organizerKeys.sessionAttendance(sessionId)),
  });
}
