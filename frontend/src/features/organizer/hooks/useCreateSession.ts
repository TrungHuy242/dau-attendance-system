import { invalidateScoped, useScopedMutation } from '@/shared/api/scopedQuery';
import type { CreateSessionRequest, Session } from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import { createSession } from '../api/sessionApi';

/**
 * S-22 — mo buoi diem danh.
 *
 * Sau khi mo thanh cong phai lam moi CA HAI: danh sach lop (si so, trang thai)
 * va lich su buoi cua chinh lop do — neu khong, quay lai S-21 se khong thay buoi
 * vua mo, va nut "Mo buoi" van con do trong khi may chu da co buoi OPEN.
 */
export function useCreateSession() {
  return useScopedMutation<Session, unknown, CreateSessionRequest>({
    mutationFn: createSession,
    onSuccess: (session) => {
      void invalidateScoped(
        organizerKeys.classSections(),
        organizerKeys.classSessions(session.classSectionId),
      );
    },
  });
}
