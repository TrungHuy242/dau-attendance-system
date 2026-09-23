import { z } from 'zod';
import { OUTCOMES_WITH_STUDENT, RECOGNIZE_OUTCOME } from '@/shared/constants/recognition';
import { attendanceRecordSchema } from './attendance';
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
  });

export type RecognizeResponse = z.infer<typeof recognizeResponseSchema>;
