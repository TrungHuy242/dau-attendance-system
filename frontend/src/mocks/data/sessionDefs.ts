import { SESSION_STATUS, type SessionStatus } from '@/shared/constants/attendance';
import { CLASS_40_ID, CLASS_88_ID } from './classSections';

export const SESSION_OPEN_ID = 'ses-01';
export const SESSION_MANUAL_ZERO_ID = 'ses-02';
export const SESSION_MANUAL_HIGH_ID = 'ses-03';
export const SESSION_NORMAL_ID = 'ses-04';
export const SESSION_CLOSED_ID = 'ses-05';
export const SESSION_PRESENCE_ID = 'ses-06';

export const ROOM_PRESENCE_ID = 'room-A305';

/**
 * Danh sach phong — `GET /rooms` (Phu luc A.15). Chi A305 co san cau hinh vach ao;
 * ba phong con lai de demo "phong chua cau hinh" o S-22 va S-30.
 */
export const ROOMS: ReadonlyArray<{ roomId: string; name: string }> = [
  { roomId: ROOM_PRESENCE_ID, name: 'A305' },
  { roomId: 'room-B101', name: 'B101' },
  { roomId: 'room-B102', name: 'B102' },
  { roomId: 'room-C201', name: 'C201' },
];

export interface SessionDef {
  id: string;
  classSectionId: string;
  periods: number;
  status: SessionStatus;
  presenceTrackingEnabled: boolean;
  roomId: string | null;
  openedAt: string;
  closedAt: string | null;
  confirmedAt: string | null;
  note: string;
}

/**
 * 6 buoi hoc. Ca 6 deu thuoc hai lop cua giang vien dang dang nhap (cls-03, cls-05)
 * de mot vai tro demo duoc tron ven moi man hinh.
 *
 * LECH SO VOI STEP5 MUC 7: muc do liet ke "1 OPEN, 3 CONFIRMED, 1 CLOSED, 1 buoi bat
 * theo doi ra/vao" — cong lai la 6 muc, nhung buoi theo doi ra/vao van phai mang mot
 * trang thai. Chon CONFIRMED cho no (de moi khoang co mat deu duoc dong boi SESSION_CLOSE),
 * nen thuc te la 1 OPEN + 4 CONFIRMED + 1 CLOSED.
 */
export const SESSION_DEFS: SessionDef[] = [
  {
    id: SESSION_OPEN_ID,
    classSectionId: CLASS_40_ID,
    periods: 4,
    status: SESSION_STATUS.OPEN,
    presenceTrackingEnabled: false,
    roomId: null,
    openedAt: '2026-09-20T07:00:00+07:00',
    closedAt: null,
    confirmedAt: null,
    note: 'Buổi đang mở — còn sinh viên chưa điểm danh, để thử màn hình phiên nhận diện',
  },
  {
    id: SESSION_MANUAL_ZERO_ID,
    classSectionId: CLASS_40_ID,
    periods: 4,
    status: SESSION_STATUS.CONFIRMED,
    presenceTrackingEnabled: false,
    roomId: null,
    openedAt: '2026-09-06T07:00:00+07:00',
    closedAt: '2026-09-06T10:00:00+07:00',
    confirmedAt: '2026-09-06T10:15:00+07:00',
    note: 'Tỷ lệ thủ công 0% — cực dưới của chỉ số NFR-01',
  },
  {
    id: SESSION_MANUAL_HIGH_ID,
    classSectionId: CLASS_88_ID,
    periods: 5,
    status: SESSION_STATUS.CONFIRMED,
    presenceTrackingEnabled: false,
    roomId: null,
    openedAt: '2026-09-08T13:00:00+07:00',
    closedAt: '2026-09-08T16:45:00+07:00',
    confirmedAt: '2026-09-08T17:00:00+07:00',
    note: 'Tỷ lệ thủ công ~30%, phân bổ đủ cả 6 MANUAL_REASON — cực trên của NFR-01',
  },
  {
    id: SESSION_NORMAL_ID,
    classSectionId: CLASS_88_ID,
    periods: 4,
    status: SESSION_STATUS.CONFIRMED,
    presenceTrackingEnabled: false,
    roomId: null,
    openedAt: '2026-09-15T13:00:00+07:00',
    closedAt: '2026-09-15T16:00:00+07:00',
    confirmedAt: '2026-09-15T16:20:00+07:00',
    note: 'Buổi bình thường — cùng cls-05 để cộng dồn số tiết vắng cho BR-09',
  },
  {
    id: SESSION_CLOSED_ID,
    classSectionId: CLASS_88_ID,
    periods: 4,
    status: SESSION_STATUS.CLOSED,
    presenceTrackingEnabled: false,
    roomId: null,
    openedAt: '2026-09-18T13:00:00+07:00',
    closedAt: '2026-09-18T16:00:00+07:00',
    confirmedAt: null,
    note: 'Đã đóng nhưng CHƯA XÁC NHẬN — absentPeriods còn 0 vì GV chưa nhập (BR-08)',
  },
  {
    id: SESSION_PRESENCE_ID,
    classSectionId: CLASS_40_ID,
    periods: 4,
    status: SESSION_STATUS.CONFIRMED,
    presenceTrackingEnabled: true,
    roomId: ROOM_PRESENCE_ID,
    openedAt: '2026-09-13T07:00:00+07:00',
    closedAt: '2026-09-13T10:00:00+07:00',
    confirmedAt: '2026-09-13T10:20:00+07:00',
    note: 'Bật theo dõi ra/vào (BR-25) — có sự kiện, khoảng có mặt, và bộ đếm ẩn danh',
  },
];

export const sessionDefById = new Map(SESSION_DEFS.map((s) => [s.id, s]));
