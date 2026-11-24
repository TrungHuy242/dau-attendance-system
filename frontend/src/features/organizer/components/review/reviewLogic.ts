import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  FACE_CORRECTION_KIND_LABEL,
  MANUAL_REASON_LABEL,
  type AttendanceStatus,
  type FaceCorrectionKind,
  type ManualReason,
} from '@/shared/constants/attendance';
import type { AttendanceChange, AttendanceRecord, PatchAttendanceRequest } from '@/shared/schemas';

/**
 * Logic thuan cua MH-24 — test bang Vitest. Component chi ve.
 */

export interface ReviewSummary {
  total: number;
  present: number;
  absent: number;
  byFace: number;
  byManual: number;
}

/** Nut loc nhanh tren bang ket qua (ra soat 24/11/2026). */
export const REVIEW_FILTER = { ALL: 'ALL', PRESENT: 'PRESENT', ABSENT: 'ABSENT', MANUAL: 'MANUAL' } as const;
export type ReviewFilter = (typeof REVIEW_FILTER)[keyof typeof REVIEW_FILTER];

/** Bo dau tieng Viet + chu thuong de go "nguyen" van tim ra "Nguyễn". */
const chuanHoa = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Loc bang ket qua theo nut loc nhanh + o tim (ho ten hoac MSSV). Khong doi thu tu. */
export function locKetQua(records: readonly AttendanceRecord[], loc: ReviewFilter, tim: string): AttendanceRecord[] {
  const q = chuanHoa(tim.trim());
  return records.filter((r) => {
    if (loc === REVIEW_FILTER.PRESENT && r.status !== ATTENDANCE_STATUS.PRESENT) return false;
    if (loc === REVIEW_FILTER.ABSENT && r.status !== ATTENDANCE_STATUS.ABSENT) return false;
    if (loc === REVIEW_FILTER.MANUAL && r.source !== ATTENDANCE_SOURCE.MANUAL) return false;
    if (!q) return true;
    return chuanHoa(r.fullName).includes(q) || (r.studentCode ?? '').includes(q);
  });
}

export function summarize(records: AttendanceRecord[]): ReviewSummary {
  const present = records.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT);
  return {
    total: records.length,
    present: present.length,
    absent: records.length - present.length,
    byFace: present.filter((r) => r.source === ATTENDANCE_SOURCE.FACE).length,
    byManual: present.filter((r) => r.source === ATTENDANCE_SOURCE.MANUAL).length,
  };
}

export interface RecordDraft {
  status: AttendanceStatus;
}

/**
 * Chi gui truong THAT SU doi. Khong doi gi -> null (nut Luu bi khoa), vi may chu
 * tu choi mot lan sua rong, va mot dong lich su "Vang -> Vang" la nhieu.
 */
export function buildAttendancePatch(
  record: AttendanceRecord,
  draft: RecordDraft,
  reason: string,
  /** Lua chon co cau truc cua `correctionPrompt` — nguyen nhan thu cong hoac vi sao sua. */
  category?: string,
): PatchAttendanceRequest | null {
  if (!hasDraftChanges(record, draft)) return null;
  const patch: PatchAttendanceRequest = { reason };
  if (draft.status !== record.status) patch.status = draft.status;

  const hoi = correctionPrompt(record, draft);
  if (hoi === CORRECTION_PROMPT.MANUAL_REASON) {
    if (!laNguyenNhan(category)) return null;
    patch.manualReason = category;
  }
  if (hoi === CORRECTION_PROMPT.FACE_CORRECTION) {
    if (!laLoaiSuaMat(category)) return null;
    patch.faceCorrectionKind = category;
  }
  return patch;
}

/**
 * Hai ca lan sua can them MOT lua chon co cau truc, ngoai chu ly do (BR-19).
 * Chi de phan biet trong FE — khong phai chuoi cua may chu.
 */
export const CORRECTION_PROMPT = {
  /** Vang -> Co mat, ban ghi chua co nguon: chon 1 trong 6 MANUAL_REASON. */
  MANUAL_REASON: 'MANUAL_REASON',
  /** Co mat -> Vang, nguon FACE: "Vi sao sua?" — 3 lua chon. */
  FACE_CORRECTION: 'FACE_CORRECTION',
} as const;

export type CorrectionPrompt = (typeof CORRECTION_PROMPT)[keyof typeof CORRECTION_PROMPT];

export function correctionPrompt(record: AttendanceRecord, draft: RecordDraft): CorrectionPrompt | null {
  if (draft.status === record.status) return null;
  if (draft.status === ATTENDANCE_STATUS.PRESENT && record.source === null) return CORRECTION_PROMPT.MANUAL_REASON;
  if (draft.status === ATTENDANCE_STATUS.ABSENT && record.source === ATTENDANCE_SOURCE.FACE) {
    return CORRECTION_PROMPT.FACE_CORRECTION;
  }
  return null;
}

const laNguyenNhan = (v: string | undefined): v is ManualReason => v !== undefined && v in MANUAL_REASON_LABEL;
const laLoaiSuaMat = (v: string | undefined): v is FaceCorrectionKind =>
  v !== undefined && v in FACE_CORRECTION_KIND_LABEL;

export const hasDraftChanges = (record: AttendanceRecord, draft: RecordDraft) =>
  draft.status !== record.status;

/** Doc gia tri lich su: dung chung voi ngan chi tiet Audit Log (MH-14) — xem shared/utils/attendanceChange. */
export { fieldLabel, formatChangeValue } from '@/shared/utils/attendanceChange';

export interface ChangeGroup {
  key: string;
  changedAt: string;
  changedByName: string;
  reason: string;
  /** Vi sao sua ban ghi khuon mat, neu lan sua nay co. */
  faceCorrectionKind: FaceCorrectionKind | null;
  changes: AttendanceChange[];
}

/**
 * Mot lan sua sinh NHIEU dong (moi truong mot dong) cung ly do, cung nguoi, cung
 * luc. Gom lai thanh mot muc — khong thi mot lan sua "vang -> co mat" hien thanh
 * ba muc lap lai cung mot ly do. Moi nhat len dau.
 */
export function groupChanges(changes: AttendanceChange[]): ChangeGroup[] {
  const nhom: ChangeGroup[] = [];
  for (const c of changes) {
    const cuoi = nhom[nhom.length - 1];
    if (cuoi && cuoi.changedAt === c.changedAt && cuoi.changedByName === c.changedByName && cuoi.reason === c.reason) {
      cuoi.changes.push(c);
      cuoi.faceCorrectionKind ??= c.faceCorrectionKind;
    } else {
      nhom.push({
        key: c.id,
        changedAt: c.changedAt,
        changedByName: c.changedByName,
        reason: c.reason,
        faceCorrectionKind: c.faceCorrectionKind,
        changes: [c],
      });
    }
  }
  return nhom.reverse();
}

