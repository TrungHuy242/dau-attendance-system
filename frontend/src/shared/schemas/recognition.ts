import { z } from 'zod';
import {
  CHALLENGE_TYPE,
  OUTCOMES_WITH_PARTICIPANT,
  OUTCOMES_WITH_RECORD,
  RECOGNIZE_OUTCOME,
} from '@/shared/constants/recognition';
import { MOVEMENT_DIRECTION } from '@/shared/constants/attendance';
import { attendanceRecordSchema } from './attendance';
import { idSchema, isoDateTimeSchema } from './common';

/**
 * POST /sessions/:id/recognize
 * FE KHONG BAO GIO gui id nguoi tham gia len endpoint nay — danh tinh chi do backend
 * quyet dinh (CLAUDE.md muc 6).
 */
export const recognizeRequestSchema = z.object({
  /** JPEG base64, chat luong ~0.8, canh dai toi da 640px. CLAUDE.md muc 7. */
  imageBase64: z.string().min(1),
  /**
   * BR-13 — hai pha tren CUNG mot endpoint. Khong co: pha nhan dien. Co: khung
   * hinh nay thuoc thu thach dang dien ra. Day KHONG phai id nguoi: FE khong
   * biet ung vien la ai, chi cam ma thu thach may chu vua cap (CLAUDE.md muc 6).
   */
  challengeId: idSchema.optional(),
  /**
   * Huong cua TRAM (docs/09 muc 3). Khong gui = VAO, nhu man check-in cu. O pha 2 may chu dung
   * huong da luu trong thu thach, khong dung truong nay.
   */
  direction: z.enum(MOVEMENT_DIRECTION).optional(),
});

export type RecognizeRequest = z.infer<typeof recognizeRequestSchema>;

/**
 * BR-16 — moi luot ACCEPTED hien HO TEN + DON VI de nguoi quan ly doi chieu nguoi that.
 * Man hinh check-in quay ve phia dam dong (SEC-02): khong email, so dien thoai, MSSV.
 */
export const recognizedParticipantSchema = z.object({
  id: idSchema,
  fullName: z.string().min(1),
  organization: z.string().min(1),
});

export type RecognizedParticipant = z.infer<typeof recognizedParticipantSchema>;

/**
 * Ung vien cua thu thach. CHI ho ten va don vi (BR-16).
 *
 * `.strict()`: co them bat ky truong nao (nhat la id nguoi) la parse hong ngay.
 * De mac dinh thi Zod LANG LE BO truong la, va mot may chu lo id o day se khong bao
 * gio bi phat hien o FE.
 */
export const challengeCandidateSchema = z
  .object({
    fullName: z.string().min(1),
    organization: z.string().min(1),
  })
  .strict();

export const challengeSchema = z
  .object({
    challengeId: idSchema,
    type: z.enum(CHALLENGE_TYPE),
    expiresAt: isoDateTimeSchema,
    candidate: challengeCandidateSchema,
  })
  .strict();

export type Challenge = z.infer<typeof challengeSchema>;

export const recognizeResponseSchema = z
  .object({
    outcome: z.enum(RECOGNIZE_OUTCOME),
    participant: recognizedParticipantSchema.nullable(),
    similarityScore: z.number().min(0).max(1).nullable(),
    livenessPassed: z.boolean().nullable(),
    latencyMs: z.number().int().nonnegative(),
    /** Tieng Viet, hien thang cho nguoi quan ly doc. */
    message: z.string().min(1),
    /**
     * Ban ghi check-in sau luot nay.
     * ACCEPTED: ban ghi VUA TAO. ALREADY_RECORDED: ban ghi DA CO tu truoc.
     *
     * Co truong nay thi FE chen thang vao cache bang `setQueryData`, khong phai
     * `refetch` sau moi luot. Vong nhan dien chay toi 3 lan/giay — refetch ca bang
     * theo nhip do la tu lam nghen chinh minh.
     * Chi refetch o hai thoi diem: mo man hinh, va dong phien.
     */
    record: attendanceRecordSchema.nullable(),
    /** BR-13 — chi co khi `outcome = CHALLENGE_PENDING`. */
    challenge: challengeSchema.nullable(),
    /**
     * BR-36 — chi co khi `outcome = NEEDS_VERIFICATION`: ma luot cho xac minh do MAY CHU cap.
     * Nguoi quan ly xac minh bang ma nay, KHONG bang id nguoi tham gia (CLAUDE.md muc 6).
     */
    verificationId: idSchema.nullable(),
  })
  .refine((r) => (r.participant !== null) === OUTCOMES_WITH_PARTICIPANT.includes(r.outcome), {
    message: 'Chi cac ket qua co ban ghi (ACCEPTED, ALREADY_RECORDED, ra / vao) va NEEDS_VERIFICATION moi kem danh tinh',
    path: ['participant'],
  })
  .refine((r) => (r.record !== null) === OUTCOMES_WITH_RECORD.includes(r.outcome), {
    message: 'Chi ACCEPTED, ALREADY_RECORDED va cac ket qua ra / vao moi kem ban ghi — NEEDS_VERIFICATION CHUA co (BR-36)',
    path: ['record'],
  })
  .refine((r) => (r.verificationId !== null) === (r.outcome === RECOGNIZE_OUTCOME.NEEDS_VERIFICATION), {
    message: 'BR-36: chi NEEDS_VERIFICATION moi kem ma xac minh',
    path: ['verificationId'],
  })
  .refine((r) => r.record === null || r.participant === null || r.record.participantId === r.participant.id, {
    message: 'record.participantId phai trung voi participant.id',
    path: ['record'],
  })
  .refine((r) => (r.challenge !== null) === (r.outcome === RECOGNIZE_OUTCOME.CHALLENGE_PENDING), {
    message: 'BR-13: chi CHALLENGE_PENDING moi kem thu thach',
    path: ['challenge'],
  });

export type RecognizeResponse = z.infer<typeof recognizeResponseSchema>;

/**
 * GET /sessions/:id/verifications — khung "Cho xac minh" cua MH-23 (BR-36). Man check-in quay ve
 * dam dong (SEC-02): CHI ho ten + don vi, khong email / MSSV, khong ly do cho xac minh.
 * `.strict()` de may chu lo them truong (vd. id nguoi, anh) la hong ngay.
 */
export const IDENTITY_VERIFICATION_STATUS = ['PENDING', 'MATCHED', 'MISMATCHED'] as const;

export const identityVerificationSchema = z
  .object({
    id: idSchema,
    sessionId: idSchema,
    fullName: z.string().min(1),
    organization: z.string().min(1),
    createdAt: isoDateTimeSchema,
    status: z.enum(IDENTITY_VERIFICATION_STATUS),
  })
  .strict();

export type IdentityVerification = z.infer<typeof identityVerificationSchema>;

/** POST /sessions/:id/verifications/:vid/match — "Giay to khop": tao ban ghi FACE da xac minh. */
export const verificationMatchResponseSchema = z
  .object({ verification: identityVerificationSchema, record: attendanceRecordSchema })
  .strict();

export type VerificationMatchResponse = z.infer<typeof verificationMatchResponseSchema>;
