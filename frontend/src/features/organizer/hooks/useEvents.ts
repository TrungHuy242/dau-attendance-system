import { invalidateScoped, invalidateScopedExact, setScopedData, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { Event, EventForm, RegistrationRow, Session } from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import {
  createEvent,
  deleteEvent,
  fetchEvent,
  fetchMyEvents,
  fetchRegistrations,
  openCheckinSession,
  publishEvent,
  updateEvent,
  withdrawContactConsent,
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

/** Xoa ban nhap xong thi lam moi danh sach su kien cua toi (MH-20). */
export function useDeleteEvent(eventId: string) {
  return useScopedMutation<void, unknown, void>({
    mutationFn: () => deleteEvent(eventId),
    // Exact: khong refetch chi tiet cua chinh su kien vua xoa (404 se go trang truoc khi dieu huong).
    onSuccess: () => invalidateScopedExact(organizerKeys.myEvents()),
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

export function useWithdrawContactConsent(eventId: string) {
  return useScopedMutation<void, unknown, { registrationId: string; reason: string }>({
    mutationFn: ({ registrationId, reason }) => withdrawContactConsent(eventId, registrationId, reason),
    onSuccess: () => invalidateScoped(organizerKeys.registrations(eventId)),
  });
}
