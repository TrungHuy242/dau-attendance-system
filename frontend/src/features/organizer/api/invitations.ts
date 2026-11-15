import { axiosClient } from '@/shared/api/axiosClient';
import {
  invitationImportResultSchema,
  invitationSchema,
  type AddInvitationInput,
  type ImportInvitationsInput,
  type Invitation,
  type InvitationImportResult,
  type UpdateInvitationInput,
} from '@/shared/schemas';
import { z } from 'zod';

/** GET /events/:id/invitations — Xem danh sách khách mời (Trưởng ban, OPERATIONS, GUESTS) */
export async function fetchInvitations(eventId: string): Promise<Invitation[]> {
  const res = await axiosClient.get(`/events/${eventId}/invitations`);
  return z.array(invitationSchema).parse(res.data);
}

/** POST /events/:id/invitations — Thêm khách mời (Trưởng ban, GUESTS) */
export async function addInvitation(eventId: string, body: AddInvitationInput): Promise<Invitation> {
  const res = await axiosClient.post(`/events/${eventId}/invitations`, body);
  return invitationSchema.parse(res.data);
}

/** POST /events/:id/invitations/import — Nhập danh sách khách mời từ CSV tối đa 200 dòng (Trưởng ban, GUESTS) */
export async function importInvitations(
  eventId: string,
  body: ImportInvitationsInput,
): Promise<InvitationImportResult> {
  const res = await axiosClient.post(`/events/${eventId}/invitations/import`, body);
  return invitationImportResultSchema.parse(res.data);
}

/** PATCH /events/:id/invitations/:invitationId — Cập nhật khách mời (Trưởng ban, GUESTS) */
export async function updateInvitation(
  eventId: string,
  invitationId: string,
  body: UpdateInvitationInput,
): Promise<Invitation> {
  const res = await axiosClient.patch(`/events/${eventId}/invitations/${invitationId}`, body);
  return invitationSchema.parse(res.data);
}

/** DELETE /events/:id/invitations/:invitationId — Xóa khách mời (Trưởng ban, GUESTS) */
export async function deleteInvitation(eventId: string, invitationId: string): Promise<void> {
  await axiosClient.delete(`/events/${eventId}/invitations/${invitationId}`);
}
