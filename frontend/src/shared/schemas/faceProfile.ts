import { z } from 'zod';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { idSchema, isoDateTimeSchema, reasonSchema } from './common';

/**
 * Ho so khuon mat — KHONG co anh, KHONG co dac trung (BR-27). Moi tai khoan nguoi
 * tham gia mot ho so, dung cho moi su kien (BR-22). Admin khong co ho so (BR-02).
 */
export const faceProfileSchema = z
  .object({
    userId: idSchema,
    fullName: z.string().min(1),
    email: z.email(),
    organization: z.string().min(1),
    status: z.enum(FACE_PROFILE_STATUS),
    version: z.number().int().nonnegative(),
    updatedAt: isoDateTimeSchema.nullable(),
    /** BR-23 — phai co dong y ro rang moi duoc gui khuon mat. */
    hasConsent: z.boolean(),
  })
  .refine((p) => p.hasConsent || p.status !== FACE_PROFILE_STATUS.ACTIVE, {
    message: 'BR-23: chua dong y thi khong duoc ACTIVE',
    path: ['status'],
  });

export type FaceProfile = z.infer<typeof faceProfileSchema>;

/** Bo loc cho GET /face-profiles */
export const faceProfileQuerySchema = z.object({
  status: z.enum(FACE_PROFILE_STATUS).optional(),
});

export type FaceProfileQuery = z.infer<typeof faceProfileQuerySchema>;

/** POST /face-profiles/:userId/disable — chi ADMIN, bat buoc ly do (BR-27). */
export const disableFaceProfileRequestSchema = z.object({ reason: reasonSchema });

export type DisableFaceProfileRequest = z.infer<typeof disableFaceProfileRequestSchema>;

/** DELETE /face-profiles/:userId — chi ADMIN, bat buoc ly do. Xoa that dac trung. */
export const deleteFaceProfileRequestSchema = z.object({ reason: reasonSchema });

export type DeleteFaceProfileRequest = z.infer<typeof deleteFaceProfileRequestSchema>;
