import { z } from 'zod';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { ENROLL_LIVENESS_OUTCOME } from '@/shared/constants/face';
import { idSchema, isoDateTimeSchema, reasonSchema } from './common';
import { challengeSchema } from './recognition';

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

/**
 * POST /me/face-profile/liveness — thu thach chong gia mao LUC GUI khuon mat (BR-25), hai pha
 * nhu nhan dien: khong co challengeId -> mo thu thach; co -> kiem thu thach. Qua thi tra ve
 * `livenessToken` (dung mot lan, het han sau vai phut) de gui anh.
 */
export const enrollLivenessResponseSchema = z
  .object({
    outcome: z.enum(ENROLL_LIVENESS_OUTCOME),
    challenge: challengeSchema.nullable(),
    livenessToken: z.string().min(1).nullable(),
    latencyMs: z.number().int().nonnegative(),
    message: z.string().min(1),
  })
  .refine((r) => (r.challenge !== null) === (r.outcome === ENROLL_LIVENESS_OUTCOME.CHALLENGE_PENDING), {
    message: 'Chi CHALLENGE_PENDING moi kem thu thach',
    path: ['challenge'],
  })
  .refine((r) => (r.livenessToken !== null) === (r.outcome === ENROLL_LIVENESS_OUTCOME.PASSED), {
    message: 'Chi PASSED moi kem ve',
    path: ['livenessToken'],
  });

export type EnrollLivenessResponse = z.infer<typeof enrollLivenessResponseSchema>;

/**
 * POST /me/face-profile — gui khuon mat (UC-06, UC-07). Danh tinh tu token. BR-23: dong y
 * phai la `true` tuong minh, kem phien ban noi dung da doc. BR-24: chi nhan khung chup truc
 * tiep qua thu thach (co ve) — khong co duong nao nhan tep tai len.
 */
export const submitFaceRequestSchema = z.object({
  imageBase64: z.string().min(1),
  livenessToken: z.string().min(1),
  consentAccepted: z.literal(true),
  consentVersion: z.string().min(1),
});

export type SubmitFaceRequest = z.infer<typeof submitFaceRequestSchema>;

/** Mot tai khoan trong ban duyet trung — CHI thong tin de lien he doi chieu giay to. */
export const faceReviewAccountSchema = z
  .object({
    userId: idSchema,
    fullName: z.string().min(1),
    email: z.email(),
    organization: z.string().min(1),
    studentCode: z.string().min(1).nullable(),
    phone: z.string().min(1).nullable(),
    faceStatus: z.enum(FACE_PROFILE_STATUS),
  })
  .strict();

export const FACE_REVIEW_STATUS = ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'] as const;

/**
 * GET /admin/face-reviews — hang cho duyet trung (MH-13, UC-22, BR-26). KHONG co anh, KHONG co
 * dac trung (BR-27): Admin doi chieu bang giay to qua lien he, khong doi chieu bang mat tren man
 * hinh. `.strict()`: may chu lo tay tra them truong anh thi parse hong ngay, man hinh khong hien.
 */
export const faceReviewSchema = z
  .object({
    id: idSchema,
    similarity: z.number().min(0).max(1),
    submittedAt: isoDateTimeSchema,
    status: z.enum(FACE_REVIEW_STATUS),
    submitter: faceReviewAccountSchema,
    matched: faceReviewAccountSchema,
    decidedAt: isoDateTimeSchema.nullable(),
    decidedByName: z.string().nullable(),
    reason: z.string().nullable(),
  })
  .strict();

export type FaceReview = z.infer<typeof faceReviewSchema>;
