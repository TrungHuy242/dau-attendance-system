import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type {
  AddEventMemberInput,
  EventMember,
  EventMemberCandidate,
  UpdateEventMemberInput,
} from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import {
  addEventMember,
  fetchEventMembers,
  fetchMemberCandidates,
  removeEventMember,
  updateEventMember,
} from '../api/eventMembers';

export function useEventMembers(eventId: string) {
  return useScopedQuery<EventMember[]>({
    queryKey: organizerKeys.eventMembers(eventId),
    queryFn: () => fetchEventMembers(eventId),
    enabled: eventId !== '',
  });
}

export function useMemberCandidates(eventId: string, search: string, enabled = true) {
  return useScopedQuery<EventMemberCandidate[]>({
    queryKey: organizerKeys.memberCandidates(eventId, search),
    queryFn: () => fetchMemberCandidates(eventId, search),
    enabled: enabled && eventId !== '',
  });
}

export function useAddEventMember(eventId: string) {
  return useScopedMutation<EventMember, unknown, AddEventMemberInput>({
    mutationFn: (body) => addEventMember(eventId, body),
    onSuccess: async () => {
      await invalidateScoped(
        organizerKeys.eventMembers(eventId),
        organizerKeys.memberCandidatesAll(eventId),
      );
    },
  });
}

export function useUpdateEventMember(eventId: string) {
  return useScopedMutation<EventMember, unknown, { memberId: string; body: UpdateEventMemberInput }>({
    mutationFn: ({ memberId, body }) => updateEventMember(eventId, memberId, body),
    onSuccess: async () => {
      await invalidateScoped(organizerKeys.eventMembers(eventId));
    },
  });
}

export function useRemoveEventMember(eventId: string) {
  return useScopedMutation<void, unknown, string>({
    mutationFn: (memberId) => removeEventMember(eventId, memberId),
    onSuccess: async () => {
      await invalidateScoped(
        organizerKeys.eventMembers(eventId),
        organizerKeys.memberCandidatesAll(eventId),
      );
    },
  });
}

