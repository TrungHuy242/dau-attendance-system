import { SESSION_STATUS, type SessionStatus } from '@/shared/constants/attendance';
import { CLASS_40_ID, CLASS_88_ID } from './classSections';

export const SESSION_OPEN_ID = 'ses-01';
export const SESSION_MANUAL_ZERO_ID = 'ses-02';
export const SESSION_MANUAL_HIGH_ID = 'ses-03';
export const SESSION_NORMAL_ID = 'ses-04';
export const SESSION_CLOSED_ID = 'ses-05';
export const SESSION_SIXTH_ID = 'ses-06';

export interface SessionDef {
  id: string;
  classSectionId: string;
  status: SessionStatus;
  openedAt: string;
  closedAt: string | null;
  confirmedAt: string | null;
  note: string;
}

/**
 * 6 buoi hoc. Ca 6 deu thuoc hai lop cua giang vien dang dang nhap (cls-03, cls-05)
 * de mot vai tro demo duoc tron ven moi man hinh.
 *
 * 1 OPEN + 4 CONFIRMED + 1 CLOSED.
 */
export const SESSION_DEFS: SessionDef[] = [
  {
    id: SESSION_OPEN_ID,
    classSectionId: CLASS_40_ID,
    status: SESSION_STATUS.OPEN,
    openedAt: '2026-09-20T07:00:00+07:00',
    closedAt: null,
    confirmedAt: null,
    note: 'Buổi đang mở — còn sinh viên chưa điểm danh, để thử màn hình phiên nhận diện',
  },
  {
    id: SESSION_MANUAL_ZERO_ID,
    classSectionId: CLASS_40_ID,
    status: SESSION_STATUS.CONFIRMED,
    openedAt: '2026-09-06T07:00:00+07:00',
    closedAt: '2026-09-06T10:00:00+07:00',
    confirmedAt: '2026-09-06T10:15:00+07:00',
    note: 'Tỷ lệ thủ công 0% — cực dưới của chỉ số NFR-01',
  },
  {
    id: SESSION_MANUAL_HIGH_ID,
    classSectionId: CLASS_88_ID,
    status: SESSION_STATUS.CONFIRMED,
    openedAt: '2026-09-08T13:00:00+07:00',
    closedAt: '2026-09-08T16:45:00+07:00',
    confirmedAt: '2026-09-08T17:00:00+07:00',
    note: 'Tỷ lệ thủ công ~30%, phân bổ đủ cả 6 MANUAL_REASON — cực trên của NFR-01',
  },
  {
    id: SESSION_NORMAL_ID,
    classSectionId: CLASS_88_ID,
    status: SESSION_STATUS.CONFIRMED,
    openedAt: '2026-09-15T13:00:00+07:00',
    closedAt: '2026-09-15T16:00:00+07:00',
    confirmedAt: '2026-09-15T16:20:00+07:00',
    note: 'Buổi bình thường của cls-05',
  },
  {
    id: SESSION_CLOSED_ID,
    classSectionId: CLASS_88_ID,
    status: SESSION_STATUS.CLOSED,
    openedAt: '2026-09-18T13:00:00+07:00',
    closedAt: '2026-09-18T16:00:00+07:00',
    confirmedAt: null,
    note: 'Đã đóng nhưng CHƯA XÁC NHẬN — để thử màn hình xác nhận',
  },
  {
    id: SESSION_SIXTH_ID,
    classSectionId: CLASS_40_ID,
    status: SESSION_STATUS.CONFIRMED,
    openedAt: '2026-09-13T07:00:00+07:00',
    closedAt: '2026-09-13T10:00:00+07:00',
    confirmedAt: '2026-09-13T10:20:00+07:00',
    note: 'Buổi đã xác nhận thứ hai của cls-03',
  },
];

export const sessionDefById = new Map(SESSION_DEFS.map((s) => [s.id, s]));
