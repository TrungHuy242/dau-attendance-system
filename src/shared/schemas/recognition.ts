import { z } from 'zod';
import { OUTCOMES_WITH_STUDENT, RECOGNIZE_OUTCOME } from '@/shared/constants/recognition';
import { idSchema } from './common';

/**
 * POST /sessions/:id/recognize
 * FE KHONG BAO GIO gui studentId len endpoint nay — danh tinh chi do backend quyet dinh.
 * CLAUDE.md muc 6; file 01 ACT-03.
 */
export const recognizeRequestSchema = z.object({
  /** JPEG base64, chat luong ~0.8, canh dai toi da 640px. CLAUDE.md muc 7. */
  imageBase64: z.string().min(1),
});

export type RecognizeRequest = z.infer<typeof recognizeRequestSchema>;

/** BR-21 — moi luot ACCEPTED phai hien ho ten + MSSV vai giay de GV doi chieu nguoi that. */
export const recognizedStudentSchema = z.object({
  id: idSchema,
  studentCode: z.string().min(1),
  fullName: z.string().min(1),
});

export type RecognizedStudent = z.infer<typeof recognizedStudentSchema>;

export const recognizeResponseSchema = z
  .object({
    outcome: z.enum(RECOGNIZE_OUTCOME),
    student: recognizedStudentSchema.nullable(),
    similarityScore: z.number().min(0).max(1).nullable(),
    livenessPassed: z.boolean().nullable(),
    latencyMs: z.number().int().nonnegative(),
    /** Tieng Viet, hien thang cho GV doc. */
    message: z.string().min(1),
  })
  .refine((r) => (r.student !== null) === OUTCOMES_WITH_STUDENT.includes(r.outcome), {
    message: 'Chi ACCEPTED va ALREADY_RECORDED moi kem danh tinh sinh vien',
    path: ['student'],
  });

export type RecognizeResponse = z.infer<typeof recognizeResponseSchema>;
