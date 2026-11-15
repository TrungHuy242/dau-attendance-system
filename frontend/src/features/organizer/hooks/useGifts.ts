import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { GiftList } from '@/shared/schemas';
import { fetchGifts, giveGift, revokeGift } from '../api/gifts';
import { organizerKeys } from '../api/queryKeys';

export function useGifts(eventId: string, enabled = true) {
  return useScopedQuery<GiftList>({
    queryKey: organizerKeys.gifts(eventId),
    queryFn: () => fetchGifts(eventId),
    enabled: enabled && eventId !== '',
  });
}

export function useGiveGift(eventId: string) {
  return useScopedMutation<void, unknown, string>({
    mutationFn: (participantId) => giveGift(eventId, participantId),
    onSuccess: async () => {
      await invalidateScoped(
        organizerKeys.gifts(eventId),
        organizerKeys.invitations(eventId),
      );
    },
  });
}

export function useRevokeGift(eventId: string) {
  return useScopedMutation<void, unknown, { participantId: string; reason: string }>({
    mutationFn: ({ participantId, reason }) => revokeGift(eventId, participantId, reason),
    onSuccess: async () => {
      await invalidateScoped(
        organizerKeys.gifts(eventId),
        organizerKeys.invitations(eventId),
      );
    },
  });
}
