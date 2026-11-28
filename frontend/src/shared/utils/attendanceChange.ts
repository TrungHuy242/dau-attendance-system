import {
  ATTENDANCE_SOURCE_LABEL,
  ATTENDANCE_STATUS_LABEL,
  MANUAL_REASON_LABEL,
  type AttendanceSource,
  type AttendanceStatus,
  type ManualReason,
} from '@/shared/constants/attendance';

/**
 * Doc mot dong lich su sua ket qua (bang attendance_changes, luu dang CHUOI enum) thanh chu nguoi doc duoc.
 * Dung chung cho MH-24 (lich su ban ghi) va MH-14 (ngan chi tiet Audit Log) — truoc 12/11/2026 ngan Audit Log
 * hien tho "status · PRESENT -> ABSENT".
 */
export const ATTENDANCE_CHANGE_FIELD_LABEL: Record<string, string> = {
  status: 'Trạng thái',
  source: 'Nguồn',
  manualReason: 'Nguyên nhân',
  /** BR-67 — them / xoa luot ra / vao sau khi phien da xac nhan; gia tri la mo ta "Ra · 14:05 28/11". */
  movement: 'Lượt ra / vào',
};
/** Gia tri rong (chua co nguon / nguyen nhan) — ban ghi chua check-in. */
export const ATTENDANCE_CHANGE_NONE = 'Chưa check-in';

const laStatus = (v: string): v is AttendanceStatus => v in ATTENDANCE_STATUS_LABEL;
const laSource = (v: string): v is AttendanceSource => v in ATTENDANCE_SOURCE_LABEL;
const laNguyenNhan = (v: string): v is ManualReason => v in MANUAL_REASON_LABEL;

export const fieldLabel = (field: string) => ATTENDANCE_CHANGE_FIELD_LABEL[field] ?? field;

export function formatChangeValue(field: string, value: string | null): string {
  if (value === null) return field === 'movement' ? 'Không có' : ATTENDANCE_CHANGE_NONE;
  if (field === 'status' && laStatus(value)) return ATTENDANCE_STATUS_LABEL[value];
  if (field === 'source' && laSource(value)) return ATTENDANCE_SOURCE_LABEL[value];
  if (field === 'manualReason' && laNguyenNhan(value)) return MANUAL_REASON_LABEL[value];
  return value;
}
