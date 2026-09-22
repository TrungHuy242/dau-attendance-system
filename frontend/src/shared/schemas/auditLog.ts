import { z } from 'zod';
import { ROLE } from '@/shared/constants/roles';
import { idSchema, isoDateTimeSchema } from './common';

/**
 * Nhat ky thao tac. BR-15 — ghi nguoi, doi tuong, hanh dong, thoi gian, ly do.
 * KHONG chua anh hay embedding. Append-only o tang CSDL (file 01 muc 5).
 * Chi ADMIN xem, va chi doc (file 01 muc 4.4).
 */
export const auditLogSchema = z.object({
  id: idSchema,
  actorName: z.string().min(1),
  actorRole: z.enum(ROLE),
  action: z.string().min(1),
  targetType: z.string().min(1),
  targetId: z.string().min(1),
  /** Nhan de doc cua doi tuong, vi du MSSV. Snapshot toi thieu, file 01 muc 5.3. */
  targetLabel: z.string().min(1),
  reason: z.string().nullable(),
  createdAt: isoDateTimeSchema,
});

export type AuditLog = z.infer<typeof auditLogSchema>;

export const auditLogQuerySchema = z.object({
  actorRole: z.enum(ROLE).optional(),
  action: z.string().optional(),
  /** Loai doi tuong bi tac dong: User, ClassSection, FaceProfile, Session... */
  targetType: z.string().optional(),
  from: isoDateTimeSchema.optional(),
  to: isoDateTimeSchema.optional(),
});

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
