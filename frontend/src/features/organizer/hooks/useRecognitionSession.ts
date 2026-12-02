import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { LivenessMode, MovementDirection } from '@/shared/constants/attendance';
import type { AttendanceRecord, ManualAttendanceRequest, ManualMovementRequest, Session } from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import {
  closeSession,
  fetchSession,
  fetchSessionAttendance,
  recordManualAttendance,
  recordManualMovement,
  setSessionCheckout,
  setSessionLiveness,
} from '../api/recognitionSessionApi';

export function useSession(sessionId: string) {
  return useScopedQuery<Session>({
    queryKey: organizerKeys.session(sessionId),
    queryFn: () => fetchSession(sessionId),
  });
}

/**
 * Bang ket qua cua phien, cho MH-23.
 *
 * `staleTime: Infinity` + khong tu refetch: chi tai
 * lai o HAI thoi diem, mo man hinh va dong phien. Giua hai luc do, ban ghi moi den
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
    // B10: nguoi vua check-in thu cong co the dang cho xac minh — may chu da bo ho khoi khung, tai lai khung do.
    onSuccess: () => invalidateScoped(organizerKeys.sessionVerifications(sessionId)),
  });
}

/** Check-out / vao lai thu cong (BR-63). Noi goi tu chen ban ghi tra ve vao bang — khong refetch. */
export function useManualMovement(sessionId: string) {
  return useScopedMutation<AttendanceRecord, unknown, ManualMovementRequest>({
    mutationFn: (body) => recordManualMovement(sessionId, body),
  });
}

export function useCloseSession(sessionId: string) {
  return useScopedMutation<Session, unknown, void>({
    mutationFn: () => closeSession(sessionId),
    // Thoi diem thu hai duoc refetch: dong phien.
    onSuccess: () =>
      invalidateScoped(organizerKeys.session(sessionId), organizerKeys.sessionAttendance(sessionId)),
  });
}

/** Doi che do chong gia mao mot cua (docs/09 BR-74, BR-77). Thanh cong thi tai lai phien. */
/** Bat / tat check-out cua phien (BR-79). Doi xong tai lai phien de man check-in an / hien cua RA. */
export function useSetCheckout(sessionId: string) {
  return useScopedMutation<Session, unknown, boolean>({
    mutationFn: (enabled) => setSessionCheckout(sessionId, enabled),
    onSuccess: () => invalidateScoped(organizerKeys.session(sessionId)),
  });
}

export function useSetLiveness(sessionId: string) {
  return useScopedMutation<Session, unknown, { direction: MovementDirection; mode: LivenessMode }>({
    mutationFn: ({ direction, mode }) => setSessionLiveness(sessionId, direction, mode),
    onSuccess: () => invalidateScoped(organizerKeys.session(sessionId)),
  });
}
