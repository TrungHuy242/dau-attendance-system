import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { PatchPresenceEventRequest, PresenceEvent, PresenceEventChange } from '@/shared/schemas';
import { lecturerKeys } from '../api/queryKeys';
import { fetchPresenceEventChanges, patchPresenceEvent } from '../api/presenceApi';

/** Sua xong lam moi CA timeline (khoang + tong ket tinh lai o may chu) va lich su su kien. */
export function usePatchPresenceEvent(sessionId: string) {
  return useScopedMutation<PresenceEvent, unknown, { eventId: string; body: PatchPresenceEventRequest }>({
    mutationFn: ({ eventId, body }) => patchPresenceEvent(eventId, body),
    onSuccess: (ev) =>
      invalidateScoped(lecturerKeys.sessionPresence(sessionId), lecturerKeys.presenceEventChanges(ev.id)),
  });
}

export function usePresenceEventChanges(eventId: string | null) {
  return useScopedQuery<PresenceEventChange[]>({
    queryKey: lecturerKeys.presenceEventChanges(eventId ?? ''),
    queryFn: () => fetchPresenceEventChanges(eventId!),
    enabled: eventId !== null,
  });
}
