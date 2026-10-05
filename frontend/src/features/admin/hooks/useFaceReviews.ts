import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { FaceReview } from '@/shared/schemas';
import { decideFaceReview, fetchFaceReviews } from '../api/faceReviewApi';
import { adminKeys } from '../api/queryKeys';

export const useFaceReviews = () => useScopedQuery<FaceReview[]>({ queryKey: adminKeys.faceReviews(), queryFn: fetchFaceReviews });

/** Quyet dinh xong: lam moi hang cho, bang ho so va so lieu tong quan. */
export const useDecideFaceReview = () =>
  useScopedMutation({
    mutationFn: ({ id, approve, reason }: { id: string; approve: boolean; reason: string }) => decideFaceReview(id, approve, reason),
    onSuccess: () => invalidateScoped(adminKeys.faceReviews(), adminKeys.faceProfilesAll(), adminKeys.overview()),
  });
