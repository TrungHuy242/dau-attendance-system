import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { FaceVerification } from '@/shared/schemas';
import { disableFaceProfile } from '../api/faceProfileApi';
import { fetchFaceVerifications } from '../api/faceVerificationApi';
import { adminKeys } from '../api/queryKeys';

export const useFaceVerifications = () =>
  useScopedQuery<FaceVerification[]>({ queryKey: adminKeys.faceVerifications(), queryFn: fetchFaceVerifications });

/** Vo hieu hoa tu danh sach cho xac minh — bat buoc ly do (BR-27). Lam moi ca bang ho so va tong quan. */
export const useDisablePending = () =>
  useScopedMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) => disableFaceProfile(userId, reason),
    onSuccess: () => invalidateScoped(adminKeys.faceVerifications(), adminKeys.faceProfilesAll(), adminKeys.overview()),
  });
