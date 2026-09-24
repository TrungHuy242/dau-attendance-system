import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_SOURCE_LABEL,
  ATTENDANCE_STATUS,
  ATTENDANCE_STATUS_LABEL,
  type AttendanceSource,
  type AttendanceStatus,
} from '@/shared/constants/attendance';
import type { AttendanceChange, AttendanceRecord, ConfirmSessionRecord } from '@/shared/schemas';
import type { AttendancePatch } from '../../api/reviewApi';
import { REVIEW_LABEL as L } from '../../constants/labels';

/**
 * Logic thuan cua S-25 — test bang Vitest. Component chi ve.
 */

/**
 * So tiet vang DIEN SAN theo trang thai: vang -> du so tiet cua buoi, co mat -> 0.
 *
 * Chi dien san tu TRANG THAI, khong bao gio tu `presenceMinutes` hay gio den:
 * BR-08 — he thong khong tu quy doi thoi luong/di tre thanh so tiet vang. SV di
 * muon, ve som thi GV tu sua con so nay.
 */
export function prefillAbsentPeriods(status: AttendanceStatus, periods: number): number {
  return status === ATTENDANCE_STATUS.ABSENT ? periods : 0;
}

/** Du lieu ban dau cua form xac nhan: MOI SV cua buoi dung mot dong (UC-11). */
export function defaultConfirmRows(records: AttendanceRecord[], periods: number): ConfirmSessionRecord[] {
  return records.map((r) => ({
    studentId: r.studentId,
    absentPeriods: prefillAbsentPeriods(r.status, periods),
    excused: false,
  }));
}

export interface ReviewSummary {
  total: number;
  present: number;
  absent: number;
  byFace: number;
  byManual: number;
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

export const totalAbsentPeriods = (rows: ConfirmSessionRecord[]) =>
  rows.reduce((tong, r) => tong + r.absentPeriods, 0);

export interface RecordDraft {
  status: AttendanceStatus;
  absentPeriods: number;
  excused: boolean;
}

/**
 * Chi gui truong THAT SU doi. Khong doi gi -> null (nut Luu bi khoa), vi may chu
 * tu choi mot lan sua rong, va mot dong lich su "3 -> 3" la nhieu.
 */
export function buildAttendancePatch(
  record: AttendanceRecord,
  draft: RecordDraft,
  reason: string,
): AttendancePatch | null {
  if (!hasDraftChanges(record, draft)) return null;
  const patch: AttendancePatch = { reason };
  if (draft.status !== record.status) patch.status = draft.status;
  if (draft.absentPeriods !== record.absentPeriods) patch.absentPeriods = draft.absentPeriods;
  if (draft.excused !== record.excused) patch.excused = draft.excused;
  return patch;
}

export const hasDraftChanges = (record: AttendanceRecord, draft: RecordDraft) =>
  draft.status !== record.status ||
  draft.absentPeriods !== record.absentPeriods ||
  draft.excused !== record.excused;

/** Vang co phep chi co nghia khi co tiet vang — 0 tiet thi bo co phep. */
export function normalizeDraft(d: RecordDraft): RecordDraft {
  return d.absentPeriods === 0 ? { ...d, excused: false } : d;
}

const laStatus = (v: string): v is AttendanceStatus => v in ATTENDANCE_STATUS_LABEL;
const laSource = (v: string): v is AttendanceSource => v in ATTENDANCE_SOURCE_LABEL;

/** Gia tri trong lich su (luu dang chuoi) -> chu nguoi doc duoc. */
export function formatChangeValue(field: string, value: string | null): string {
  if (value === null) return L.valueNone;
  if (field === 'status' && laStatus(value)) return ATTENDANCE_STATUS_LABEL[value];
  if (field === 'source' && laSource(value)) return ATTENDANCE_SOURCE_LABEL[value];
  if (field === 'excused') return value === 'true' ? L.valueYes : L.valueNo;
  return value;
}

export interface ChangeGroup {
  key: string;
  changedAt: string;
  changedByName: string;
  reason: string;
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
    } else {
      nhom.push({ key: c.id, changedAt: c.changedAt, changedByName: c.changedByName, reason: c.reason, changes: [c] });
    }
  }
  return nhom.reverse();
}

export const fieldLabel = (field: string) => L.fieldLabel[field] ?? field;
