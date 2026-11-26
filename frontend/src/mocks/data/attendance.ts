import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  MANUAL_REASON,
  type ManualReason,
} from '@/shared/constants/attendance';
import type { AttendanceChange, AttendanceRecord } from '@/shared/schemas';
import {
  EVENT_SEEDS,
  SESSION_CLOSED_ID,
  SESSION_MANUAL_HIGH_ID,
  SESSION_MANUAL_ZERO_ID,
  SESSION_NORMAL_ID,
  SESSION_OPEN_ID,
  SESSION_OTHER_ID,
  mocCua,
  registrantIdsOf,
} from './events';
import { participantSeeds } from './participants';
import { addMinutes, hashInt } from './time';
import { ORGANIZER_MAIN_ID, organizerUsers, userById } from './users';
import { EMPTY_PRESENCE } from '@/shared/schemas';

/** Cau ly do mau cho tung nguyen nhan thu cong. BR-17 bat buoc co ly do. */
const REASON_NOTE: Record<ManualReason, string> = {
  RECOGNITION_FAILED: 'Thử nhận diện 3 lượt không khớp, đã đối chiếu giấy tờ',
  LIVENESS_FAILED: 'Không qua kiểm tra người thật do ngược sáng, đã xác minh trực tiếp',
  CAMERA_ERROR: 'Camera mất kết nối giữa chừng, check-in bù bằng tay',
  NO_FACE_PROFILE: 'Người tham gia chưa gửi khuôn mặt, đã đối chiếu giấy tờ',
  PROFILE_DISABLED: 'Hồ sơ khuôn mặt đang bị vô hiệu hóa, chờ gửi lại',
  MANUAL_CHOICE: 'Người quản lý chủ động ghi nhận do đông người, tiết kiệm thời gian',
};

const indexById = new Map(participantSeeds.map((p) => [p.id, p.index]));

/** ses-03: 8 nguoi dang ky ma khong den (khong vao mau so ty le thu cong). */
const HIGH_ABSENT = new Set([60, 61, 62, 63, 64, 80, 81, 83]);

/**
 * ses-03: 24 check-in thu cong / 80 nguoi co mat = 30,0%. Chia deu 4 nguoi moi nguyen
 * nhan, va chon nguoi KHOP voi trang thai ho so: PROFILE_DISABLED roi vao nhom ho so
 * DISABLED (68..74), NO_FACE_PROFILE roi vao nhom chua gui khuon mat (80..87).
 */
const HIGH_MANUAL: Record<number, ManualReason> = {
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
  82: MANUAL_REASON.NO_FACE_PROFILE,
  84: MANUAL_REASON.NO_FACE_PROFILE,
  85: MANUAL_REASON.NO_FACE_PROFILE,
  86: MANUAL_REASON.NO_FACE_PROFILE,
};

/** ses-02: 4 nguoi vang, 36 nguoi con lai deu bang khuon mat -> thu cong 0%. */
const ZERO_ABSENT = new Set([36, 37, 38, 39]);

/** ses-01 dang mo: nguoi chua toi luot van chua co nguon. Gom ca nguoi quan ly (di tham gia). */
const OPEN_NOT_YET = new Set([28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 91, 92]);

const NORMAL_ABSENT = new Set([20, 21, 22, 40, 41, 82, 83]);
const CLOSED_ABSENT = new Set([30, 31, 55, 56, 57]);

interface Cell {
  present: boolean;
  source: 'FACE' | 'MANUAL' | null;
  manualReason: ManualReason | null;
}

const hashUnit01 = (key: string) => hashInt(key, 0, 999) / 1000;

function planCell(sessionId: string, participantId: string): Cell {
  const idx = indexById.get(participantId);

  // Nguoi quan ly chinh di tham gia: chua co ho so khuon mat -> o ses-06 duoc nguoi
  // quan ly KHAC check-in thu cong; o ses-01 (su kien cua chinh minh) chua toi luot.
  if (participantId === ORGANIZER_MAIN_ID) {
    return sessionId === SESSION_OTHER_ID
      ? { present: true, source: ATTENDANCE_SOURCE.MANUAL, manualReason: MANUAL_REASON.NO_FACE_PROFILE }
      : { present: false, source: null, manualReason: null };
  }
  if (idx === undefined) return { present: false, source: null, manualReason: null };

  if (sessionId === SESSION_OPEN_ID && OPEN_NOT_YET.has(idx)) {
    return { present: false, source: null, manualReason: null };
  }

  const absent =
    sessionId === SESSION_MANUAL_HIGH_ID
      ? HIGH_ABSENT
      : sessionId === SESSION_MANUAL_ZERO_ID
        ? ZERO_ABSENT
        : sessionId === SESSION_NORMAL_ID
          ? NORMAL_ABSENT
          : sessionId === SESSION_CLOSED_ID
            ? CLOSED_ABSENT
            : new Set<number>();
  if (absent.has(idx)) return { present: false, source: null, manualReason: null };

  const manualReason =
    sessionId === SESSION_MANUAL_HIGH_ID
      ? (HIGH_MANUAL[idx] ?? null)
      : sessionId === SESSION_MANUAL_ZERO_ID
        ? null
        : // Cac phien con lai tron nguon tat dinh, khoang 12% thu cong.
          hashUnit01(`${sessionId}:${idx}:src`) < 0.12
          ? MANUAL_REASON.RECOGNITION_FAILED
          : null;

  return {
    present: true,
    source: manualReason ? ATTENDANCE_SOURCE.MANUAL : ATTENDANCE_SOURCE.FACE,
    manualReason,
  };
}

/** Ban ghi da bi sua sau xac nhan — de man hinh hien lich su thay doi (BR-19). */
const CORRECTED = new Set([`${SESSION_MANUAL_HIGH_ID}:5`, `${SESSION_MANUAL_HIGH_ID}:82`]);

export const recordIdOf = (sessionId: string, n: number) => `att-${sessionId.slice(4)}-${String(n).padStart(3, '0')}`;

function buildRecords(): AttendanceRecord[] {
  const out: AttendanceRecord[] = [];
  for (const e of EVENT_SEEDS) {
    if (!e.session) continue;
    const sessionId = e.session.id;
    const moMoc = mocCua(e).startsAt;
    registrantIdsOf(e).forEach((pid, i) => {
      const u = userById.get(pid)!;
      const cell = planCell(sessionId, pid);
      const idx = indexById.get(pid);
      out.push({
        id: recordIdOf(sessionId, i + 1),
        sessionId,
        participantId: pid,
        fullName: u.fullName,
        organization: u.organization,
        studentCode: u.studentCode,
        status: cell.present ? ATTENDANCE_STATUS.PRESENT : ATTENDANCE_STATUS.ABSENT,
        source: cell.source,
        manualReason: cell.manualReason,
        reasonNote: cell.manualReason ? REASON_NOTE[cell.manualReason] : null,
        // BR-17: diem tuong dong phai null khi check-in thu cong.
        similarityScore:
          cell.source === ATTENDANCE_SOURCE.FACE ? hashInt(`${sessionId}:${pid}:sim`, 720, 985) / 1000 : null,
        livenessPassed: cell.source === ATTENDANCE_SOURCE.FACE ? true : null,
        recordedAt: cell.source ? addMinutes(moMoc, hashInt(`${sessionId}:${pid}:t`, -10, 25)) : null,
        hasCorrections: idx !== undefined && CORRECTED.has(`${sessionId}:${idx}`),
        identityVerified: false,
        ...EMPTY_PRESENCE,
        // Seed chua co luot ra nao: ai da check-in (Co mat) thi dang o trong hoi truong.
        inside: cell.present && cell.source !== null,
      });
    });
  }
  return out;
}

export const attendanceRecords: AttendanceRecord[] = buildRecords();

const banGhi = (sessionId: string, idx: number) =>
  attendanceRecords.find((r) => r.sessionId === sessionId && indexById.get(r.participantId) === idx)!;

/** BR-19 — moi lan sua luu cu roi moi, ly do, nguoi, thoi gian. */
export const attendanceChanges: AttendanceChange[] = [
  {
    id: 'chg-001',
    recordId: banGhi(SESSION_MANUAL_HIGH_ID, 5).id,
    field: 'status',
    oldValue: 'ABSENT',
    newValue: 'PRESENT',
    reason: 'Người tham gia có mặt nhưng camera không nhận diện được, đã đối chiếu giấy tờ',
    faceCorrectionKind: null,
    changedByName: organizerUsers[0]!.fullName,
    changedAt: addMinutes(mocCua(EVENT_SEEDS[2]!).endsAt, 20),
  },
  {
    id: 'chg-002',
    recordId: banGhi(SESSION_MANUAL_HIGH_ID, 82).id,
    field: 'status',
    oldValue: 'ABSENT',
    newValue: 'PRESENT',
    reason: 'Người tham gia chưa gửi khuôn mặt, đối chiếu giấy tờ rồi ghi nhận có mặt',
    faceCorrectionKind: null,
    changedByName: organizerUsers[0]!.fullName,
    changedAt: addMinutes(mocCua(EVENT_SEEDS[2]!).endsAt, 27),
  },
];
