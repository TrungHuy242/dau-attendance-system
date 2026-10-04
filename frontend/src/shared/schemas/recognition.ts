import { z } from 'zod';
import {
  CHALLENGE_TYPE,
  OUTCOMES_WITH_PARTICIPANT,
  RECOGNIZE_OUTCOME,
} from '@/shared/constants/recognition';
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
   * A.13 — hai pha tren CUNG mot endpoint. Khong co: pha nhan dien. Co: khung
   * hinh nay thuoc thu thach dang dien ra. Day KHONG phai id nguoi: FE khong
   * biet ung vien la ai, chi cam ma thu thach may chu vua cap (CLAUDE.md muc 6).
   */
  challengeId: idSchema.optional(),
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
 * A.13 — ung vien cua thu thach. CHI ho ten va don vi (BR-16).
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
    /** Tieng Viet, hien thang cho GV doc. */
    message: z.string().min(1),
    /**
     * Phu luc A.8 — ban ghi diem danh sau luot nay.
     * ACCEPTED: ban ghi VUA TAO. ALREADY_RECORDED: ban ghi DA CO tu truoc.
     *
     * Co truong nay thi FE chen thang vao cache bang `setQueryData`, khong phai
     * `refetch` sau moi luot. Vong nhan dien chay toi 3 lan/giay — refetch ca bang
     * theo nhip do la tu lam nghen chinh minh.
     * Chi refetch o hai thoi diem: mo man hinh, va dong buoi.
     */
    record: attendanceRecordSchema.nullable(),
    /** A.13 — chi co khi `outcome = CHALLENGE_PENDING`. */
    challenge: challengeSchema.nullable(),
  })
  .refine((r) => (r.participant !== null) === OUTCOMES_WITH_PARTICIPANT.includes(r.outcome), {
    message: 'Chi ACCEPTED va ALREADY_RECORDED moi kem danh tinh nguoi tham gia',
    path: ['participant'],
  })
  .refine((r) => (r.record !== null) === OUTCOMES_WITH_PARTICIPANT.includes(r.outcome), {
    message: 'Chi ACCEPTED va ALREADY_RECORDED moi kem ban ghi diem danh',
    path: ['record'],
  })
  .refine((r) => r.record === null || r.participant === null || r.record.participantId === r.participant.id, {
    message: 'record.participantId phai trung voi participant.id',
    path: ['record'],
  })
  .refine((r) => (r.challenge !== null) === (r.outcome === RECOGNIZE_OUTCOME.CHALLENGE_PENDING), {
    message: 'A.13: chi CHALLENGE_PENDING moi kem thu thach',
    path: ['challenge'],
  });

export type RecognizeResponse = z.infer<typeof recognizeResponseSchema>;
