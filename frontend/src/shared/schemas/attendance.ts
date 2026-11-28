import { z } from 'zod';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  FACE_CORRECTION_KIND,
  MANUAL_REASON,
  MOVEMENT_DIRECTION,
  MOVEMENT_MANUAL_REASON,
} from '@/shared/constants/attendance';
import { idSchema, isoDateTimeSchema, optionalReasonSchema, reasonSchema } from './common';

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
    /*
     * Ra / vao (docs/09 muc 2) — may chu TINH tu recordedAt + cac luot sau. Co gia tri mac dinh:
     * ban ghi den tu duong khong biet ra / vao (mock cu, may chu cu) van doc duoc.
     */
    /** Luot cuoi la VAO (dang o trong hoi truong). */
    inside: z.boolean().default(false),
    /** Gio RA cuoi; null neu dang o trong hoac chua ra lan nao. */
    lastOutAt: isoDateTimeSchema.nullable().default(null),
    /** So luot SAU luot vao dau (RA, VAO LAI...). */
    movementCount: z.number().int().nonnegative().default(0),
    /** Thoi gian co mat (giay), chi tinh phan nam trong gio su kien. */
    presenceSeconds: z.number().int().nonnegative().default(0),
    /** BR-65: con o trong khi phien da dong -> tinh toi gio ket thuc, la so UOC TINH. */
    presenceEstimated: z.boolean().default(false),
    /** BR-64: RA cuoi som hon gio ket thuc qua EARLY_LEAVE_MINUTES. */
    earlyLeave: z.boolean().default(false),
    /** BR-65: phien da dong ma luot cuoi van la VAO. */
    noCheckout: z.boolean().default(false),
    /** BR-66: null khi su kien khong dat nguong hoac phien con mo. */
    enoughPresence: z.boolean().nullable().default(null),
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

/** Gia tri "chua co ra / vao" — dung khi dung ban ghi trong mock va test. */
export const EMPTY_PRESENCE = {
  inside: false,
  lastOutAt: null,
  movementCount: 0,
  presenceSeconds: 0,
  presenceEstimated: false,
  earlyLeave: false,
  noCheckout: false,
  enoughPresence: null,
} as const satisfies Partial<AttendanceRecord>;

/**
 * POST /sessions/:id/attendance/manual-movement — BR-63: check-out (OUT) hoac vao lai (IN) thu
 * cong, bat buoc nguyen nhan; ly do chu tuy chon (N12). Cung nhu check-in thu cong, nguoi quan ly chon nguoi bang
 * tay nen FE gui `participantId`; duong nhan dien tu dong thi KHONG BAO GIO gui (CLAUDE.md muc 6).
 */
export const manualMovementRequestSchema = z.object({
  participantId: idSchema,
  direction: z.enum(MOVEMENT_DIRECTION),
  manualReason: z.enum(MOVEMENT_MANUAL_REASON),
  reasonNote: optionalReasonSchema,
});

export type ManualMovementRequest = z.infer<typeof manualMovementRequestSchema>;

/**
 * GET /attendance/:recordId/movements — dong thoi gian cua mot nguoi. Phan tu dau la luot VAO
 * dau tien (`isFirst`, `id` = id ban ghi).
 */
export const attendanceMovementSchema = z.object({
  id: idSchema,
  direction: z.enum(MOVEMENT_DIRECTION),
  at: isoDateTimeSchema,
  source: z.enum(ATTENDANCE_SOURCE),
  manualReason: z.enum(MOVEMENT_MANUAL_REASON).nullable(),
  reasonNote: z.string().nullable(),
  actorName: z.string().nullable(),
  isFirst: z.boolean(),
});

export type AttendanceMovement = z.infer<typeof attendanceMovementSchema>;

/** POST /sessions/:id/attendance/manual — BR-17 (nguyen nhan bat buoc, ly do chu tuy chon tu N12), BR-21. */
export const manualAttendanceRequestSchema = z.object({
  participantId: idSchema,
  manualReason: z.enum(MANUAL_REASON),
  reasonNote: optionalReasonSchema,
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
