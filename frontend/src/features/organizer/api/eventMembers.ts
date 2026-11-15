import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  eventMemberCandidateSchema,
  eventMemberSchema,
  type AddEventMemberInput,
  type EventMember,
  type EventMemberCandidate,
  type UpdateEventMemberInput,
} from '@/shared/schemas';

/** GET /events/:id/members — Lấy danh sách thành viên ban tổ chức */
export async function fetchEventMembers(eventId: string): Promise<EventMember[]> {
  const res = await axiosClient.get(`/events/${eventId}/members`);
  return z.array(eventMemberSchema).parse(res.data);
}

/** GET /events/:id/member-candidates?search= — Lấy danh sách ứng viên (BR-51) */
export async function fetchMemberCandidates(
  eventId: string,
  search?: string,
): Promise<EventMemberCandidate[]> {
  const params = search ? { search } : {};
  const res = await axiosClient.get(`/events/${eventId}/member-candidates`, { params });
  return z.array(eventMemberCandidateSchema).parse(res.data);
}

/** POST /events/:id/members — Thêm thành viên vào ban tổ chức */
export async function addEventMember(
  eventId: string,
  body: AddEventMemberInput,
): Promise<EventMember> {
  const res = await axiosClient.post(`/events/${eventId}/members`, body);
  return eventMemberSchema.parse(res.data);
}

/** PATCH /events/:id/members/:memberId — Đổi nhóm thành viên */
export async function updateEventMember(
  eventId: string,
  memberId: string,
  body: UpdateEventMemberInput,
): Promise<EventMember> {
  const res = await axiosClient.patch(`/events/${eventId}/members/${memberId}`, body);
  return eventMemberSchema.parse(res.data);
}

/** DELETE /events/:id/members/:memberId — Xóa thành viên khỏi ban tổ chức */
export async function removeEventMember(eventId: string, memberId: string): Promise<void> {
  await axiosClient.delete(`/events/${eventId}/members/${memberId}`);
}

