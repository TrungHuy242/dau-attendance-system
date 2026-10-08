import { invalidateScoped, setScopedData, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { AttendanceRecord, IdentityVerification } from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import { fetchVerifications, matchVerification, mismatchVerification } from '../api/verificationApi';

/** Khung "Cho xac minh" (BR-36). Lam moi khi co NEEDS_VERIFICATION moi — hiem, khong theo nhip khung hinh. */
export function useVerifications(sessionId: string) {
  return useScopedQuery<IdentityVerification[]>({
    queryKey: organizerKeys.sessionVerifications(sessionId),
    queryFn: () => fetchVerifications(sessionId),
  });
}

const boKhoiHang = (sessionId: string, id: string) =>
  setScopedData<IdentityVerification[]>(organizerKeys.sessionVerifications(sessionId), (cu) => cu?.filter((v) => v.id !== id));

/** "Giay to khop": bo khoi hang cho, chen ban ghi moi vao bang cua phien (khong refetch ca bang). */
export function useMatchVerification(sessionId: string) {
  return useScopedMutation({
    mutationFn: (id: string) => matchVerification(sessionId, id),
    onSuccess: ({ verification, record }) => {
      boKhoiHang(sessionId, verification.id);
      setScopedData<AttendanceRecord[]>(organizerKeys.sessionAttendance(sessionId), (cu) =>
        cu?.map((r) => (r.id === record.id ? record : r)),
      );
    },
    onError: () => invalidateScoped(organizerKeys.sessionVerifications(sessionId)),
  });
}

/** "Khong khop" — bat buoc ly do. Khong co ban ghi nao de chen. */
export function useMismatchVerification(sessionId: string) {
  return useScopedMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => mismatchVerification(sessionId, id, reason),
    onSuccess: (v) => boKhoiHang(sessionId, v.id),
  });
}
