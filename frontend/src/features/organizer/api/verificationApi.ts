import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  identityVerificationSchema,
  verificationMatchResponseSchema,
  type IdentityVerification,
  type VerificationMatchResponse,
} from '@/shared/schemas';

/**
 * Xac minh giay to tai su kien (UC-25, BR-36). FE gui MA LUOT do may chu cap luc NEEDS_VERIFICATION,
 * khong bao gio gui id nguoi tham gia (CLAUDE.md muc 6).
 */

/** GET /sessions/:id/verifications — khung "Cho xac minh" cua MH-23. */
export async function fetchVerifications(sessionId: string): Promise<IdentityVerification[]> {
  const res = await axiosClient.get(`/sessions/${sessionId}/verifications`);
  return z.array(identityVerificationSchema).parse(res.data);
}

/** POST .../match — "Giay to khop": ho so ACTIVE + ban ghi FACE da xac minh. */
export async function matchVerification(sessionId: string, id: string): Promise<VerificationMatchResponse> {
  const res = await axiosClient.post(`/sessions/${sessionId}/verifications/${id}/match`, {});
  return verificationMatchResponseSchema.parse(res.data);
}

/** POST .../mismatch — "Khong khop", bat buoc ly do: KHONG ban ghi, ho so ve NOT_ENROLLED. */
export async function mismatchVerification(sessionId: string, id: string, reason: string): Promise<IdentityVerification> {
  const res = await axiosClient.post(`/sessions/${sessionId}/verifications/${id}/mismatch`, { reason });
  return z.object({ verification: identityVerificationSchema }).strict().parse(res.data).verification;
}
