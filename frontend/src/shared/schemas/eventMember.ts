import { z } from 'zod';
import { EVENT_TEAM } from '@/shared/constants/events';
import { idSchema, isoDateTimeSchema } from './common';

/**
 * Thành viên ban tổ chức của sự kiện — docs/08 mục 7.
 * GET /events/:id/members trả về danh sách này.
 */
export const eventMemberSchema = z.object({
  id: idSchema,
  userId: idSchema,
  fullName: z.string().min(1),
  organization: z.string(),
  team: z.enum(EVENT_TEAM),
  addedAt: isoDateTimeSchema,
});

export type EventMember = z.infer<typeof eventMemberSchema>;

/**
 * Ứng viên để thêm vào ban tổ chức (BR-51) — tài khoản ORGANIZER hợp lệ.
 * GET /events/:id/member-candidates trả về tối đa 20 dòng.
 */
export const eventMemberCandidateSchema = z.object({
  id: idSchema,
  fullName: z.string().min(1),
  email: z.email(),
  organization: z.string(),
  studentCode: z.string().nullable(),
});

export type EventMemberCandidate = z.infer<typeof eventMemberCandidateSchema>;

/**
 * Body khi thêm thành viên ban tổ chức (BR-50, BR-51).
 * POST /events/:id/members.
 */
export const addEventMemberSchema = z.object({
  userId: idSchema,
  team: z.enum(EVENT_TEAM),
});

export type AddEventMemberBody = z.infer<typeof addEventMemberSchema>;
export type AddEventMemberInput = AddEventMemberBody;

/**
 * Body khi đổi nhóm của thành viên ban tổ chức.
 * PATCH /events/:id/members/:memberId.
 */
export const updateEventMemberSchema = z.object({
  team: z.enum(EVENT_TEAM),
});

export type UpdateEventMemberBody = z.infer<typeof updateEventMemberSchema>;
export type UpdateEventMemberInput = UpdateEventMemberBody;