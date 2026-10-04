import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import { ROLE } from '@/shared/constants/roles';
import type { Event, MyRegistration, PublicEventQuery } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { hasRole } from '@/shared/utils/roles';
import { publicKeys } from '../api/queryKeys';
import { cancelRegistration, fetchMyRegistrations, fetchPublicEvent, fetchPublicEvents, registerEvent } from '../api/publicApi';

export const usePublicEvents = (q: PublicEventQuery) =>
  useScopedQuery<Event[]>({ queryKey: publicKeys.events(q), queryFn: () => fetchPublicEvents(q), placeholderData: (truoc) => truoc });

export const usePublicEvent = (eventId: string) =>
  useScopedQuery<Event>({ queryKey: publicKeys.event(eventId), queryFn: () => fetchPublicEvent(eventId) });

/** Chi goi khi dang nhap bang tai khoan co vai tro Nguoi tham gia. */
export function useMyRegistrations() {
  const user = useAuthStore((s) => s.user);
  return useScopedQuery<MyRegistration[]>({
    queryKey: publicKeys.myRegistrations(),
    queryFn: fetchMyRegistrations,
    enabled: hasRole(user, ROLE.PARTICIPANT),
  });
}

/** Dang ky / huy xong thi lam moi su kien (so cho) va danh sach dang ky cua minh. */
const lamMoi = (eventId: string) => invalidateScoped(publicKeys.event(eventId), publicKeys.myRegistrations(), publicKeys.eventsAll());

export const useRegisterEvent = (eventId: string) =>
  useScopedMutation({ mutationFn: () => registerEvent(eventId), onSuccess: () => lamMoi(eventId) });

export const useCancelRegistration = (eventId: string) =>
  useScopedMutation({ mutationFn: () => cancelRegistration(eventId), onSuccess: () => lamMoi(eventId) });
