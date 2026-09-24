import { z } from 'zod';
import {
  CHALLENGE_TYPE,
  OUTCOMES_WITH_STUDENT,
  RECOGNIZE_OUTCOME,
} from '@/shared/constants/recognition';
import { attendanceRecordSchema } from './attendance';
import { idSchema, isoDateTimeSchema } from './common';

/**
 * POST /sessions/:id/recognize
 * FE KHONG BAO GIO gui studentId len endpoint nay — danh tinh chi do backend quyet dinh.
 * CLAUDE.md muc 6; file 01 ACT-03.
 */
export const recognizeRequestSchema = z.object({
  /** JPEG base64, chat luong ~0.8, canh dai toi da 640px. CLAUDE.md muc 7. */
  imageBase64: z.string().min(1),
  /**
   * A.13 — hai pha tren CUNG mot endpoint. Khong co: pha nhan dien. Co: khung
   * hinh nay thuoc thu thach dang dien ra. Day KHONG phai studentId: FE khong
   * biet ung vien la ai, chi cam ma thu thach may chu vua cap (CLAUDE.md muc 6).
   */
  challengeId: idSchema.optional(),
});

export type RecognizeRequest = z.infer<typeof recognizeRequestSchema>;

/**
 * BR-21 — moi luot ACCEPTED phai hien ho ten + MSSV DA CHE tren S-23 de GV doi chieu
 * nguoi that; MSSV day du chi o S-21, S-25 (SEC-03). May chu van tra MSSV day du — FE
 * la noi che, vi GV dang nhap duoc xem, con man hinh cong khai thi khong.
 */
export const recognizedStudentSchema = z.object({
  id: idSchema,
  studentCode: z.string().min(1),
  fullName: z.string().min(1),
});

export type RecognizedStudent = z.infer<typeof recognizedStudentSchema>;

/**
 * A.13 — ung vien cua thu thach. CHI ho ten va MSSV DA CHE.
 *
 * `.strict()`: co them bat ky truong nao (nhat la `studentId`) la parse hong ngay.
 * De mac dinh thi Zod LANG LE BO truong la, va mot may chu lo `studentId` o day
 * se khong bao gio bi phat hien o FE.
 */
export const challengeCandidateSchema = z
  .object({
    fullName: z.string().min(1),
    maskedCode: z.string().min(1),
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
    student: recognizedStudentSchema.nullable(),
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
  .refine((r) => (r.student !== null) === OUTCOMES_WITH_STUDENT.includes(r.outcome), {
    message: 'Chi ACCEPTED va ALREADY_RECORDED moi kem danh tinh sinh vien',
    path: ['student'],
  })
  .refine((r) => (r.record !== null) === OUTCOMES_WITH_STUDENT.includes(r.outcome), {
    message: 'Chi ACCEPTED va ALREADY_RECORDED moi kem ban ghi diem danh',
    path: ['record'],
  })
  .refine((r) => r.record === null || r.student === null || r.record.studentId === r.student.id, {
    message: 'record.studentId phai trung voi student.id',
    path: ['record'],
  })
  .refine((r) => (r.challenge !== null) === (r.outcome === RECOGNIZE_OUTCOME.CHALLENGE_PENDING), {
    message: 'A.13: chi CHALLENGE_PENDING moi kem thu thach',
    path: ['challenge'],
  });

export type RecognizeResponse = z.infer<typeof recognizeResponseSchema>;
