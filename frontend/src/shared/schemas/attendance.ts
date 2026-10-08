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
    /** Nguoi tham gia = tai khoan (userId). Khong phai MSSV: khach ngoai truong khong co MSSV. */
    participantId: idSchema,
    fullName: z.string().min(1),
    organization: z.string().min(1),
    studentCode: z.string().min(1).nullable(),
    status: z.enum(ATTENDANCE_STATUS),
    /** null khi chua diem danh. */
    source: z.enum(ATTENDANCE_SOURCE).nullable(),
    /** BR-17 — bat buoc khi source = MANUAL. */
    manualReason: z.enum(MANUAL_REASON).nullable(),
    reasonNote: z.string().nullable(),
    /** null khi source = MANUAL. */
    similarityScore: z.number().min(0).max(1).nullable(),
    livenessPassed: z.boolean().nullable(),
    recordedAt: isoDateTimeSchema.nullable(),
    /** De hien icon lich su sua. BR-19. */
    hasCorrections: z.boolean(),
    /** BR-36 — ban ghi tao sau khi nguoi quan ly doi chieu giay to tai su kien ("Giay to khop"). */
    identityVerified: z.boolean(),
  })
  .refine((r) => r.source !== ATTENDANCE_SOURCE.MANUAL || r.manualReason !== null, {
    message: 'BR-17: nguon MANUAL bat buoc co nguyen nhan',
    path: ['manualReason'],
  })
  .refine((r) => r.source !== ATTENDANCE_SOURCE.MANUAL || r.similarityScore === null, {
    message: 'Diem tuong dong phai null khi diem danh thu cong',
    path: ['similarityScore'],
  })
  .refine((r) => !r.identityVerified || r.source === ATTENDANCE_SOURCE.FACE, {
    message: 'BR-36: chi ban ghi nguon FACE moi mang dau da xac minh giay to',
    path: ['identityVerified'],
  });

export type AttendanceRecord = z.infer<typeof attendanceRecordSchema>;

/** POST /sessions/:id/attendance/manual — BR-17 (nguyen nhan + ly do), BR-21. */
export const manualAttendanceRequestSchema = z.object({
  participantId: idSchema,
  manualReason: z.enum(MANUAL_REASON),
  reasonNote: reasonSchema,
});

export type ManualAttendanceRequest = z.infer<typeof manualAttendanceRequestSchema>;

/**
 * PATCH /attendance/:recordId — BR-19.
 * Thieu `reason` thi backend tra 422. Phai sua it nhat mot truong.
 *
 * Hai truong di kem (BR-19) — moi truong CHI hop le trong dung mot ca, ca
 * khac gui len thi 400 (khong de FE bia so FA cho ban ghi khong phai khuon mat):
 * - `manualReason`: BAT BUOC khi Vang -> Co mat ma ban ghi chua co nguon. Ban ghi
 *   thanh Thu cong voi dung nguyen nhan nguoi quan ly chon — khong tu gan MANUAL_CHOICE, vi
 *   tu gan lam lech `manualByReason` cua NFR-01.
 * - `faceCorrectionKind`: BAT BUOC khi Co mat -> Vang ma nguon la FACE.
 */
export const patchAttendanceRequestSchema = z
  .object({
    status: z.enum(ATTENDANCE_STATUS).optional(),
    manualReason: z.enum(MANUAL_REASON).optional(),
    faceCorrectionKind: z.enum(FACE_CORRECTION_KIND).optional(),
    reason: reasonSchema,
  })
  .refine((v) => v.status !== undefined, { message: 'Chua thay doi truong nao', path: ['status'] });

export type PatchAttendanceRequest = z.infer<typeof patchAttendanceRequestSchema>;

/** Mot dong lich su sua. BR-19 — cu roi moi, ly do, nguoi, thoi gian. */
export const attendanceChangeSchema = z.object({
  id: idSchema,
  recordId: idSchema,
  field: z.string().min(1),
  oldValue: z.string().nullable(),
  newValue: z.string().nullable(),
  reason: z.string().min(1),
  /**
   * BR-19 — chi co tren dong `status` cua lan sua Co mat -> Vang voi ban ghi
   * FACE. Con lai null. La nguon dem `faceFalseAcceptCount`.
   */
  faceCorrectionKind: z.enum(FACE_CORRECTION_KIND).nullable(),
  changedByName: z.string().min(1),
  changedAt: isoDateTimeSchema,
});

export type AttendanceChange = z.infer<typeof attendanceChangeSchema>;
