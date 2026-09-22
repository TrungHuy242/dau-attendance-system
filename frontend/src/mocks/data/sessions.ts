import { ATTENDANCE_SOURCE, ATTENDANCE_STATUS } from '@/shared/constants/attendance';
import type { Session } from '@/shared/schemas';
import { attendanceRecords } from './attendance';
import { classSectionById } from './classSections';
import { SESSION_DEFS } from './sessionDefs';

/**
 * Session duoc dung tu SESSION_DEFS, con `stats` thi TINH RA tu bang ghi diem danh
 * chu khong go tay — go tay la cach chac chan nhat de so lieu tren man hinh
 * lech voi so lieu trong bang.
 */
export const sessions: Session[] = SESSION_DEFS.map((def) => {
  const rows = attendanceRecords.filter((r) => r.sessionId === def.id);
  const cls = classSectionById.get(def.classSectionId)!;

  return {
    id: def.id,
    classSectionId: def.classSectionId,
    classSectionCode: cls.code,
    classSectionName: cls.name,
    // Chup lai luc mo buoi. Doi phan cong ve sau khong duoc sua nguoc con so nay.
    lecturerId: cls.lecturerId,
    lecturerName: cls.lecturerName,
    periods: def.periods,
    status: def.status,
    presenceTrackingEnabled: def.presenceTrackingEnabled,
    roomId: def.roomId,
    openedAt: def.openedAt,
    closedAt: def.closedAt,
    confirmedAt: def.confirmedAt,
    stats: {
      total: rows.length,
      present: rows.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length,
      absent: rows.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length,
      byFace: rows.filter((r) => r.source === ATTENDANCE_SOURCE.FACE).length,
      byManual: rows.filter((r) => r.source === ATTENDANCE_SOURCE.MANUAL).length,
    },
  };
});

export const sessionById = new Map(sessions.map((s) => [s.id, s]));

export const sessionsOfClassSection = (classSectionId: string) =>
  sessions.filter((s) => s.classSectionId === classSectionId);
