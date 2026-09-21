import { z } from 'zod';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { idSchema, isoDateTimeSchema, reasonSchema } from './common';

/**
 * Ho so khuon mat — KHONG co anh, KHONG co embedding.
 * File 01 muc 4.2: response schema cua API trang thai ho so khong chua truong anh hay vector.
 * BR-13, BR-16, TC-10.
 */
export const faceProfileSchema = z
  .object({
    studentId: idSchema,
    studentCode: z.string().min(1),
    fullName: z.string().min(1),
    status: z.enum(FACE_PROFILE_STATUS),
    version: z.number().int().nonnegative(),
    updatedAt: isoDateTimeSchema.nullable(),
    /** BR-14 — ho so chi ACTIVE sau khi GV xac nhan. */
    verifiedByName: z.string().nullable(),
    /** BR-11 — phai co ban ghi dong y moi duoc dang ky. */
    hasConsent: z.boolean(),
  })
  .refine((p) => p.hasConsent || p.status !== FACE_PROFILE_STATUS.ACTIVE, {
    message: 'BR-11: chua dong y thi khong duoc ACTIVE',
    path: ['status'],
  });

export type FaceProfile = z.infer<typeof faceProfileSchema>;

/** Bo loc cho GET /face-profiles */
export const faceProfileQuerySchema = z.object({
  classSectionId: idSchema.optional(),
  status: z.enum(FACE_PROFILE_STATUS).optional(),
});

export type FaceProfileQuery = z.infer<typeof faceProfileQuerySchema>;

/** POST /face-profiles/:studentId/disable — chi ADMIN, RBAC danh 📝. */
export const disableFaceProfileRequestSchema = z.object({ reason: reasonSchema });

export type DisableFaceProfileRequest = z.infer<typeof disableFaceProfileRequestSchema>;

/** DELETE /face-profiles/:studentId — chi ADMIN, RBAC danh 📝. Xoa that embedding. */
export const deleteFaceProfileRequestSchema = z.object({ reason: reasonSchema });

export type DeleteFaceProfileRequest = z.infer<typeof deleteFaceProfileRequestSchema>;

// --- Dang ky khuon mat (UC-14, UC-18) ---

/**
 * POST /enrollment/capture
 * BR-18 — SV khong duoc tai anh len. Anh chi den tu webcam, chup truc tiep.
 */
export const enrollmentCaptureRequestSchema = z.object({
  studentId: idSchema,
  imageBase64: z.string().min(1),
});

export type EnrollmentCaptureRequest = z.infer<typeof enrollmentCaptureRequestSchema>;

/**
 * BR-20 (Should) — canh bao embedding moi qua giong ho so ACTIVE cua SV khac.
 * STEP5 Phu luc A.6.1.
 *
 * QUYEN RIENG TU: GV khong co quyen xem SV lop khac (file 01 muc 4.2).
 * Trung voi SV NGOAI lop phu trach thi studentCode va fullName PHAI null —
 * rang buoc nay duoc kiem bang .refine(), khong phai chi ghi comment.
 */
export const duplicateWarningSchema = z
  .object({
    similarity: z.number().min(0).max(1),
    sameClass: z.boolean(),
    studentCode: z.string().nullable(),
    fullName: z.string().nullable(),
  })
  .refine((d) => d.sameClass || (d.studentCode === null && d.fullName === null), {
    message: 'RBAC 4.2: khong duoc lo danh tinh sinh vien lop khac',
    path: ['studentCode'],
  });

export type DuplicateWarning = z.infer<typeof duplicateWarningSchema>;

export const enrollmentCaptureResponseSchema = z.object({
  /** Diem chat luong anh, 0..1. */
  quality: z.number().min(0).max(1),
  message: z.string().min(1),
  /** null khi khong phat hien trung. Co canh bao hay khong, GV van phai bam xac nhan. */
  duplicateWarning: duplicateWarningSchema.nullable(),
});

export type EnrollmentCaptureResponse = z.infer<typeof enrollmentCaptureResponseSchema>;

/**
 * POST /enrollment/confirm — GV xac nhan kich hoat ho so.
 * BR-11: hasConsent = false thi tra 422 BUSINESS_RULE_VIOLATION.
 */
export const enrollmentConfirmRequestSchema = z
  .object({
    studentId: idSchema,
    /**
     * BR-14 — GV khang dinh da doi chieu the sinh vien.
     * KHONG bat buoc `reason`: mot lop 40 SV la 40 lan xac nhan, bat go ly do moi lan
     * thi GV se go bua va log mat gia tri. Audit Log van ghi day du.
     * Xem STEP5 Phu luc A.6.2 va ghi chu duoi bang 4.2 file 01.
     */
    identityVerified: z.boolean(),
  })
  .refine((v) => v.identityVerified, {
    message: 'Phải xác nhận đã đối chiếu thẻ sinh viên',
    path: ['identityVerified'],
  });

export type EnrollmentConfirmRequest = z.infer<typeof enrollmentConfirmRequestSchema>;
