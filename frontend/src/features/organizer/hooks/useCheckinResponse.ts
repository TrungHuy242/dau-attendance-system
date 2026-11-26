import { useCallback } from 'react';
import { invalidateScoped, setScopedData } from '@/shared/api/scopedQuery';
import { RECOGNIZE_OUTCOME, type RecognizeOutcome } from '@/shared/constants/recognition';
import type { AttendanceRecord, RecognizeResponse } from '@/shared/schemas';
import { playTone } from '@/shared/utils/sound';
import { organizerKeys } from '../api/queryKeys';

/** Ket qua co ban ghi moi can chen vao bang (luot thanh cong + "da ra" de bang khop gio ra). */
const CHEN_VAO_BANG: ReadonlySet<RecognizeOutcome> = new Set([
  RECOGNIZE_OUTCOME.ACCEPTED,
  RECOGNIZE_OUTCOME.CHECKED_OUT,
  RECOGNIZE_OUTCOME.REENTERED,
  RECOGNIZE_OUTCOME.ALREADY_CHECKED_OUT,
]);
const KEU_THANH_CONG: ReadonlySet<RecognizeOutcome> = new Set([
  RECOGNIZE_OUTCOME.ACCEPTED,
  RECOGNIZE_OUTCOME.CHECKED_OUT,
  RECOGNIZE_OUTCOME.REENTERED,
]);

/**
 * Xu ly moi phan hoi cua vong nhan dien MH-23: chen ban ghi vao cache (KHONG refetch sau moi luot —
 * vong chay toi 3 lan/giay), tai lai khung "Cho xac minh" khi co nguoi moi vao hang, phat am thanh.
 */
export function useCheckinResponse(sessionId: string, amThanh: boolean) {
  /** Chen/thay mot ban ghi vao bang. */
  const chenBanGhi = useCallback(
    (rec: AttendanceRecord) =>
      setScopedData<AttendanceRecord[]>(organizerKeys.sessionAttendance(sessionId), (cu) => cu?.map((r) => (r.id === rec.id ? rec : r))),
    [sessionId],
  );

  const khiCoKetQua = useCallback(
    (r: RecognizeResponse) => {
      if (r.record && CHEN_VAO_BANG.has(r.outcome)) chenBanGhi(r.record);
      // BR-36 — mot nguoi vua vao hang cho xac minh (hiem, khong theo nhip khung): tai lai khung do.
      if (r.outcome === RECOGNIZE_OUTCOME.NEEDS_VERIFICATION) void invalidateScoped(organizerKeys.sessionVerifications(sessionId));
      if (!amThanh) return;
      if (KEU_THANH_CONG.has(r.outcome)) playTone('success');
      if (r.outcome === RECOGNIZE_OUTCOME.LIVENESS_FAILED) playTone('failure');
    },
    [amThanh, chenBanGhi, sessionId],
  );

  return { chenBanGhi, khiCoKetQua };
}
