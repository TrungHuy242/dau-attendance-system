import { z } from 'zod';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  FACE_CORRECTION_KIND,
  MANUAL_REASON,
} from '@/shared/constants/attendance';
import { idSchema, isoDateTimeSchema, reasonSchema } from './common';

export const attendanceRecordSchema = z
  .object({
    id: idSchema,
    sessionId: idSchema,
    studentId: idSchema,
    studentCode: z.string().min(1),
    fullName: z.string().min(1),
    status: z.enum(ATTENDANCE_STATUS),
    /** null khi chua diem danh. */
    source: z.enum(ATTENDANCE_SOURCE).nullable(),
    /** BR-06 — bat buoc khi source = MANUAL. */
    manualReason: z.enum(MANUAL_REASON).nullable(),
    reasonNote: z.string().nullable(),
    /** BR-08 — so nguyen, 0..session.periods. */
    absentPeriods: z.number().int().min(0),
    /** BR-10 — van tinh vao tong tiet vang va vao nguong. */
    excused: z.boolean(),
    /** null khi source = MANUAL. */
    similarityScore: z.number().min(0).max(1).nullable(),
    livenessPassed: z.boolean().nullable(),
    recordedAt: isoDateTimeSchema.nullable(),
    /** De hien icon lich su sua. BR-07. */
    hasCorrections: z.boolean(),
    /** Thoi luong co mat UOC TINH, don vi phut. BR-29. */
    presenceMinutes: z.number().int().min(0).nullable(),
  })
  .refine((r) => r.source !== ATTENDANCE_SOURCE.MANUAL || r.manualReason !== null, {
    message: 'BR-06: nguon MANUAL bat buoc co nguyen nhan',
    path: ['manualReason'],
  })
  .refine((r) => r.source !== ATTENDANCE_SOURCE.MANUAL || r.similarityScore === null, {
    message: 'Diem tuong dong phai null khi diem danh thu cong',
    path: ['similarityScore'],
  });

export type AttendanceRecord = z.infer<typeof attendanceRecordSchema>;

/** POST /sessions/:id/attendance/manual — BR-06, BR-19. */
export const manualAttendanceRequestSchema = z.object({
  studentId: idSchema,
  manualReason: z.enum(MANUAL_REASON),
  reasonNote: reasonSchema,
});

export type ManualAttendanceRequest = z.infer<typeof manualAttendanceRequestSchema>;

/**
 * PATCH /attendance/:recordId — BR-07.
 * Thieu `reason` thi backend tra 422. Phai sua it nhat mot truong.
 *
 * Hai truong di kem, Phu luc A.14 — moi truong CHI hop le trong dung mot ca, ca
 * khac gui len thi 400 (khong de FE bia so FA cho ban ghi khong phai khuon mat):
 * - `manualReason`: BAT BUOC khi Vang -> Co mat ma ban ghi chua co nguon. Ban ghi
 *   thanh Thu cong voi dung nguyen nhan GV chon — khong tu gan MANUAL_CHOICE, vi
 *   tu gan lam lech `manualByReason` cua NFR-01.
 * - `faceCorrectionKind`: BAT BUOC khi Co mat -> Vang ma nguon la FACE.
 */
export const patchAttendanceRequestSchema = z
  .object({
    status: z.enum(ATTENDANCE_STATUS).optional(),
    absentPeriods: z.number().int().min(0).optional(),
    excused: z.boolean().optional(),
    manualReason: z.enum(MANUAL_REASON).optional(),
    faceCorrectionKind: z.enum(FACE_CORRECTION_KIND).optional(),
    reason: reasonSchema,
  })
  .refine(
    (v) => v.status !== undefined || v.absentPeriods !== undefined || v.excused !== undefined,
    { message: 'Chua thay doi truong nao', path: ['status'] },
  );

export type PatchAttendanceRequest = z.infer<typeof patchAttendanceRequestSchema>;

/** Mot dong lich su sua. BR-07 — cu roi moi, ly do, nguoi, thoi gian. */
export const attendanceChangeSchema = z.object({
  id: idSchema,
  recordId: idSchema,
  field: z.string().min(1),
  oldValue: z.string().nullable(),
  newValue: z.string().nullable(),
  reason: z.string().min(1),
  /**
   * Phu luc A.14 — chi co tren dong `status` cua lan sua Co mat -> Vang voi ban ghi
   * FACE. Con lai null. La nguon dem `faceFalseAcceptCount`.
   */
  faceCorrectionKind: z.enum(FACE_CORRECTION_KIND).nullable(),
  changedByName: z.string().min(1),
  changedAt: isoDateTimeSchema,
});

export type AttendanceChange = z.infer<typeof attendanceChangeSchema>;
