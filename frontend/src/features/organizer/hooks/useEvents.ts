import { invalidateScoped, setScopedData, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { Event, EventForm, RegistrationRow, Session } from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import {
  createEvent,
  fetchEvent,
  fetchMyEvents,
  fetchRegistrations,
  openCheckinSession,
  publishEvent,
  updateEvent,
} from '../api/eventApi';

export function useMyEvents() {
  return useScopedQuery<Event[]>({ queryKey: organizerKeys.myEvents(), queryFn: fetchMyEvents });
}

export function useEvent(eventId: string) {
  return useScopedQuery<Event>({
    queryKey: organizerKeys.event(eventId),
    queryFn: () => fetchEvent(eventId),
    enabled: eventId !== '',
  });
}

export function useRegistrations(eventId: string) {
  return useScopedQuery<RegistrationRow[]>({
    queryKey: organizerKeys.registrations(eventId),
    queryFn: () => fetchRegistrations(eventId),
  });
}

/** Tao hoac sua — xong thi chen ban moi vao cache cua chinh su kien va lam moi danh sach. */
export function useSaveEvent(eventId: string | null) {
  return useScopedMutation<Event, unknown, { values: EventForm; reason?: string }>({
    mutationFn: ({ values, reason }) => (eventId ? updateEvent(eventId, values, reason) : createEvent(values)),
    onSuccess: async (e) => {
      setScopedData<Event>(organizerKeys.event(e.id), () => e);
      await invalidateScoped(organizerKeys.myEvents());
    },
  });
}

export function usePublishEvent(eventId: string) {
  return useScopedMutation<Event, unknown, void>({
    mutationFn: () => publishEvent(eventId),
    onSuccess: async (e) => {
      setScopedData<Event>(organizerKeys.event(e.id), () => e);
      await invalidateScoped(organizerKeys.myEvents());
    },
  });
}

export function useOpenCheckin(eventId: string) {
  return useScopedMutation<Session, unknown, void>({
    mutationFn: () => openCheckinSession(eventId),
    onSuccess: () => invalidateScoped(organizerKeys.event(eventId), organizerKeys.myEvents()),
  });
}
