import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { Event, Paginated, User } from '@/shared/schemas';
import { changeEventOrganizer, fetchAdminEvents, fetchOrganizers, type AdminEventQuery } from '../api/eventAdminApi';
import { adminKeys } from '../api/queryKeys';

/** Tat ca su kien (MH-12). */
export function useAdminEvents(q: AdminEventQuery) {
  return useScopedQuery<Paginated<Event>>({
    queryKey: adminKeys.events(q),
    queryFn: () => fetchAdminEvents(q),
    // Giu trang cu trong luc doi trang moi, tranh bang nhay ve rong roi day lai.
    placeholderData: (truoc) => truoc,
  });
}

export function useOrganizers(enabled: boolean) {
  return useScopedQuery<User[]>({ queryKey: adminKeys.organizers(), queryFn: fetchOrganizers, enabled });
}

export function useChangeOrganizer() {
  return useScopedMutation<Event, unknown, { eventId: string; organizerId: string; reason: string }>({
    mutationFn: ({ eventId, organizerId, reason }) => changeEventOrganizer(eventId, organizerId, reason),
    onSuccess: () => invalidateScoped(adminKeys.eventsAll()),
  });
}
