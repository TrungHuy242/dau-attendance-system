import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  MANUAL_REASON,
  type ManualReason,
} from '@/shared/constants/attendance';
import type { AttendanceChange, AttendanceRecord } from '@/shared/schemas';
import { enrollments } from './classSections';
import {
  SESSION_CLOSED_ID,
  SESSION_DEFS,
  SESSION_MANUAL_HIGH_ID,
  SESSION_MANUAL_ZERO_ID,
  SESSION_NORMAL_ID,
  SESSION_OPEN_ID,
  SESSION_PRESENCE_ID,
  type SessionDef,
} from './sessionDefs';
import { students } from './students';
import { addMinutes, hashInt } from './time';
import { lecturerUsers } from './users';

/** Cau ly do mau cho tung nguyen nhan thu cong. BR-06 bat buoc co ly do. */
const REASON_NOTE: Record<ManualReason, string> = {
  RECOGNITION_FAILED: 'Thử nhận diện 3 lượt không khớp, đã đối chiếu thẻ sinh viên',
  LIVENESS_FAILED: 'Không qua kiểm tra người thật do ngược sáng, đã xác minh trực tiếp',
  CAMERA_ERROR: 'Camera mất kết nối giữa buổi, điểm danh bù bằng tay',
  NOT_ENROLLED: 'Sinh viên chưa đăng ký khuôn mặt, đã đối chiếu thẻ sinh viên',
  PROFILE_DISABLED: 'Hồ sơ khuôn mặt đang bị vô hiệu hóa, chờ đăng ký lại',
  MANUAL_CHOICE: 'Giảng viên chủ động ghi nhận do lớp đông, tiết kiệm thời gian',
};

// ---------------------------------------------------------------------------
// Rang buoc 1 — BR-09 nguong vang 20% tren lop cls-05 (totalPeriods = 30)
// 20% cua 30 tiet = 6 tiet. Hai buoi da xac nhan cua lop nay la ses-03 (5 tiet)
// va ses-04 (4 tiet), nen so tiet vang toi da cong don la 9 — vua du cho ca 4 ca.
// ses-05 dang CLOSED chua xac nhan nen absentPeriods con 0 (BR-08).
// ---------------------------------------------------------------------------

interface AbsencePlan {
  /** absentPeriods va co mat hay khong, theo tung buoi */
  [sessionId: string]: { absentPeriods: number; present: boolean; excused?: boolean };
}

/** Chi so trong pool sinh vien -> ke hoach vang. Deu nam trong cls-05 (0..87). */
const ABSENCE_PLANS: Record<number, AbsencePlan> = {
  // 5 + 1 = 6/30 = 20.0% -> DUNG NGUONG CHAN, de thu BR-09 la "tu 20%" hay "vuot 20%"
  80: {
    [SESSION_MANUAL_HIGH_ID]: { absentPeriods: 5, present: false },
    [SESSION_NORMAL_ID]: { absentPeriods: 1, present: true },
  },
  // 5 + 2 = 7/30 = 23.3% -> vuot nguong
  81: {
    [SESSION_MANUAL_HIGH_ID]: { absentPeriods: 5, present: false },
    [SESSION_NORMAL_ID]: { absentPeriods: 2, present: true },
  },
  // 4 + 4 = 8/30 = 26.7% -> vuot nguong, trong do 4 tiet co phep (BR-10)
  82: {
    [SESSION_MANUAL_HIGH_ID]: { absentPeriods: 4, present: true },
    [SESSION_NORMAL_ID]: { absentPeriods: 4, present: false, excused: true },
  },
  // 5 + 4 = 9/30 = 30.0% -> vuot nguong nhieu nhat
  83: {
    [SESSION_MANUAL_HIGH_ID]: { absentPeriods: 5, present: false },
    [SESSION_NORMAL_ID]: { absentPeriods: 4, present: false },
  },
};

// ---------------------------------------------------------------------------
// Rang buoc 2 — hai cuc cua chi so NFR-01
// ---------------------------------------------------------------------------

/** ses-03: 8 sinh vien vang han (khong vao mau so NFR-01). */
const HIGH_SESSION_ABSENT = new Set([60, 61, 62, 63, 64, 80, 81, 83]);

/**
 * ses-03: 24 sinh vien diem danh thu cong / 80 sinh vien tham gia = 30,0%.
 * Chia deu 4 nguoi cho moi nguyen nhan, va chon nguoi KHOP voi trang thai ho so:
 * PROFILE_DISABLED roi vao nhom ho so DISABLED (68..74), NOT_ENROLLED roi vao
 * nhom chua dang ky (80..94) — de du lieu khong tu mau thuan.
 */
const HIGH_SESSION_MANUAL: Record<number, ManualReason> = {
  0: MANUAL_REASON.RECOGNITION_FAILED,
  1: MANUAL_REASON.RECOGNITION_FAILED,
  2: MANUAL_REASON.RECOGNITION_FAILED,
  3: MANUAL_REASON.RECOGNITION_FAILED,
  4: MANUAL_REASON.LIVENESS_FAILED,
  5: MANUAL_REASON.LIVENESS_FAILED,
  6: MANUAL_REASON.LIVENESS_FAILED,
  7: MANUAL_REASON.LIVENESS_FAILED,
  8: MANUAL_REASON.CAMERA_ERROR,
  9: MANUAL_REASON.CAMERA_ERROR,
  10: MANUAL_REASON.CAMERA_ERROR,
  11: MANUAL_REASON.CAMERA_ERROR,
  12: MANUAL_REASON.MANUAL_CHOICE,
  13: MANUAL_REASON.MANUAL_CHOICE,
  14: MANUAL_REASON.MANUAL_CHOICE,
  15: MANUAL_REASON.MANUAL_CHOICE,
  68: MANUAL_REASON.PROFILE_DISABLED,
  69: MANUAL_REASON.PROFILE_DISABLED,
  70: MANUAL_REASON.PROFILE_DISABLED,
  71: MANUAL_REASON.PROFILE_DISABLED,
  82: MANUAL_REASON.NOT_ENROLLED,
  84: MANUAL_REASON.NOT_ENROLLED,
  85: MANUAL_REASON.NOT_ENROLLED,
  86: MANUAL_REASON.NOT_ENROLLED,
};

/** ses-02: 4 sinh vien vang, 36 nguoi con lai deu nhan dien bang khuon mat -> thu cong 0%. */
const ZERO_SESSION_ABSENT = new Set([36, 37, 38, 39]);

/** ses-01 dang mo: 12 sinh vien cuoi danh sach chua diem danh. */
const OPEN_SESSION_NOT_YET = new Set([28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39]);

/** ses-04 va ses-05: vai sinh vien vang, khong lien quan toi 4 ca cua rang buoc 1. */
const NORMAL_SESSION_ABSENT = new Set([20, 21, 22, 40, 41, 82, 83]);
const CLOSED_SESSION_ABSENT = new Set([30, 31, 55, 56, 57]);

const studentIndexById = new Map(students.map((s, i) => [s.id, i]));

interface Cell {
  present: boolean;
  source: 'FACE' | 'MANUAL' | null;
  manualReason: ManualReason | null;
  absentPeriods: number;
  excused: boolean;
}

function planCell(def: SessionDef, idx: number): Cell {
  const plan = ABSENCE_PLANS[idx]?.[def.id];

  const absentSet =
    def.id === SESSION_MANUAL_HIGH_ID
      ? HIGH_SESSION_ABSENT
      : def.id === SESSION_MANUAL_ZERO_ID
        ? ZERO_SESSION_ABSENT
        : def.id === SESSION_NORMAL_ID
          ? NORMAL_SESSION_ABSENT
          : def.id === SESSION_CLOSED_ID
            ? CLOSED_SESSION_ABSENT
            : new Set<number>();

  // Buoi dang mo: nguoi chua toi luot van chua co bang ghi nguon nao.
  if (def.id === SESSION_OPEN_ID && OPEN_SESSION_NOT_YET.has(idx)) {
    return { present: false, source: null, manualReason: null, absentPeriods: 0, excused: false };
  }

  const present = plan ? plan.present : !absentSet.has(idx);

  if (!present) {
    // BR-08: buoi CLOSED chua xac nhan thi GV chua nhap so tiet vang -> giu 0.
    const absentPeriods =
      plan?.absentPeriods ?? (def.id === SESSION_CLOSED_ID ? 0 : def.periods);
    return {
      present: false,
      source: null,
      manualReason: null,
      absentPeriods,
      excused: plan?.excused ?? false,
    };
  }

  const manualReason =
    def.id === SESSION_MANUAL_HIGH_ID
      ? (HIGH_SESSION_MANUAL[idx] ?? null)
      : def.id === SESSION_MANUAL_ZERO_ID
        ? null
        : // Cac buoi con lai tron nguon mot cach tat dinh, khoang 12% thu cong.
          hashUnit01(`${def.id}:${idx}:src`) < 0.12
          ? MANUAL_REASON.RECOGNITION_FAILED
          : null;

  return {
    present: true,
    source: manualReason ? ATTENDANCE_SOURCE.MANUAL : ATTENDANCE_SOURCE.FACE,
    manualReason,
    absentPeriods: plan?.absentPeriods ?? 0,
    excused: plan?.excused ?? false,
  };
}

const hashUnit01 = (key: string) => hashInt(key, 0, 999) / 1000;

/** Bang ghi da bi GV sua — de man hinh hien icon lich su thay doi (BR-07). */
const CORRECTED = new Set([
  `${SESSION_MANUAL_HIGH_ID}:5`,
  `${SESSION_MANUAL_HIGH_ID}:82`,
  `${SESSION_NORMAL_ID}:20`,
]);

function buildRecords(): AttendanceRecord[] {
  const out: AttendanceRecord[] = [];

  for (const def of SESSION_DEFS) {
    const roster = enrollments.get(def.classSectionId) ?? [];

    roster.forEach((sid) => {
      const idx = studentIndexById.get(sid)!;
      const s = students[idx]!;
      const cell = planCell(def, idx);
      const recorded = cell.source !== null;

      out.push({
        id: `att-${def.id.slice(4)}-${String(idx + 1).padStart(3, '0')}`,
        sessionId: def.id,
        studentId: s.id,
        studentCode: s.studentCode,
        fullName: s.fullName,
        status: cell.present ? ATTENDANCE_STATUS.PRESENT : ATTENDANCE_STATUS.ABSENT,
        source: cell.source,
        manualReason: cell.manualReason,
        reasonNote: cell.manualReason ? REASON_NOTE[cell.manualReason] : null,
        absentPeriods: cell.absentPeriods,
        excused: cell.excused,
        // BR-06: diem tuong dong phai null khi diem danh thu cong.
        similarityScore:
          cell.source === ATTENDANCE_SOURCE.FACE
            ? hashInt(`${def.id}:${idx}:sim`, 720, 985) / 1000
            : null,
        livenessPassed: cell.source === ATTENDANCE_SOURCE.FACE ? true : null,
        recordedAt: recorded ? addMinutes(def.openedAt, hashInt(`${def.id}:${idx}:t`, 1, 25)) : null,
        hasCorrections: CORRECTED.has(`${def.id}:${idx}`),
        /** Chi buoi bat theo doi ra/vao moi co thoi luong co mat uoc tinh (BR-29). */
        presenceMinutes:
          def.id === SESSION_PRESENCE_ID && cell.present
            ? hashInt(`${def.id}:${idx}:pm`, 120, 180)
            : null,
      });
    });
  }

  return out;
}

export const attendanceRecords: AttendanceRecord[] = buildRecords();

export const attendanceRecordsOfSession = (sessionId: string) =>
  attendanceRecords.filter((r) => r.sessionId === sessionId);

export const attendanceRecordById = new Map(attendanceRecords.map((r) => [r.id, r]));

/** BR-07 — moi lan sua luu cu roi moi, ly do, nguoi, thoi gian. */
export const attendanceChanges: AttendanceChange[] = [
  {
    id: 'chg-001',
    recordId: `att-03-006`,
    field: 'status',
    oldValue: 'ABSENT',
    newValue: 'PRESENT',
    reason: 'Sinh viên có mặt nhưng camera không nhận diện được, đã đối chiếu thẻ sinh viên',
    faceCorrectionKind: null,
    changedByName: lecturerUsers[0]!.fullName,
    changedAt: '2026-09-08T17:05:00+07:00',
  },
  {
    id: 'chg-002',
    recordId: `att-03-083`,
    field: 'absentPeriods',
    oldValue: '5',
    newValue: '4',
    reason: 'Sinh viên vào lớp từ tiết 2, ghi nhận lại số tiết vắng thực tế',
    faceCorrectionKind: null,
    changedByName: lecturerUsers[0]!.fullName,
    changedAt: '2026-09-08T17:12:00+07:00',
  },
  {
    id: 'chg-003',
    recordId: `att-04-021`,
    field: 'excused',
    oldValue: 'false',
    newValue: 'true',
    reason: 'Sinh viên nộp đơn xin phép nghỉ có xác nhận của khoa',
    faceCorrectionKind: null,
    changedByName: lecturerUsers[0]!.fullName,
    changedAt: '2026-09-15T16:30:00+07:00',
  },
];

export const attendanceChangesOfRecord = (recordId: string) =>
  attendanceChanges.filter((c) => c.recordId === recordId);
