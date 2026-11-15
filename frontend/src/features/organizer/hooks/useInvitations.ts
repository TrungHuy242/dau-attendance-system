import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type {
  AddInvitationInput,
  ImportInvitationsInput,
  Invitation,
  InvitationImportResult,
  UpdateInvitationInput,
} from '@/shared/schemas';
import {
  addInvitation,
  deleteInvitation,
  fetchInvitations,
  importInvitations,
  updateInvitation,
} from '../api/invitations';
import { organizerKeys } from '../api/queryKeys';

export function useInvitations(eventId: string, enabled = true) {
  return useScopedQuery<Invitation[]>({
    queryKey: organizerKeys.invitations(eventId),
    queryFn: () => fetchInvitations(eventId),
    enabled: enabled && eventId !== '',
  });
}

export function useAddInvitation(eventId: string) {
  return useScopedMutation<Invitation, unknown, AddInvitationInput>({
    mutationFn: (body) => addInvitation(eventId, body),
    onSuccess: async () => {
      await invalidateScoped(organizerKeys.invitations(eventId));
    },
  });
}

export function useImportInvitations(eventId: string) {
  return useScopedMutation<InvitationImportResult, unknown, ImportInvitationsInput>({
    mutationFn: (body) => importInvitations(eventId, body),
    onSuccess: async () => {
      await invalidateScoped(organizerKeys.invitations(eventId));
    },
  });
}

export function useUpdateInvitation(eventId: string) {
  return useScopedMutation<Invitation, unknown, { invitationId: string; body: UpdateInvitationInput }>({
    mutationFn: ({ invitationId, body }) => updateInvitation(eventId, invitationId, body),
    onSuccess: async () => {
      await invalidateScoped(organizerKeys.invitations(eventId));
    },
  });
}

export function useDeleteInvitation(eventId: string) {
  return useScopedMutation<void, unknown, string>({
    mutationFn: (invitationId) => deleteInvitation(eventId, invitationId),
    onSuccess: async () => {
      await invalidateScoped(organizerKeys.invitations(eventId));
    },
  });
}
