import { describe, expect, it } from 'vitest';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  FACE_PROFILE_STATUS,
  MANUAL_REASON,
  SESSION_STATUS,
  type ManualReason,
} from '@/shared/constants/attendance';
import { INTERVAL_CLOSED_BY, PRESENCE_EVENT_TYPE } from '@/shared/constants/presence';
import {
  attendanceRecordSchema,
  auditLogSchema,
  classSectionSchema,
  faceProfileSchema,
  presenceEventSchema,
  roomCameraConfigSchema,
  sessionPresenceResponseSchema,
  sessionSchema,
  studentSchema,
  userSchema,
} from '@/shared/schemas';
import {
  CLASS_88_ID,
  CLASS_EMPTY_ID,
  CLASS_NO_SESSION_ID,
  SESSION_MANUAL_HIGH_ID,
  SESSION_MANUAL_ZERO_ID,
  SESSION_PRESENCE_ID,
  STUDENT_POOL_SIZE,
  attendanceRecords,
  auditLogs,
  classSectionById,
  classSections,
  enrollments,
  faceProfiles,
  presenceEvents,
  presenceEventChanges,
  presenceIntervals,
  roomCameraConfigs,
  sessionPresence,
  sessions,
  students,
  users,
} from '../index';

const recordsOf = (sessionId: string) =>
  attendanceRecords.filter((r) => r.sessionId === sessionId);

/** NFR-01 — mau so la so SV THAM GIA diem danh; SV vang han khong tinh vao. */
function manualRate(sessionId: string) {
  const participating = recordsOf(sessionId).filter(
    (r) => r.status === ATTENDANCE_STATUS.PRESENT,
  );
  const manual = participating.filter((r) => r.source === ATTENDANCE_SOURCE.MANUAL);
  return { manual: manual.length, total: participating.length, percent: (manual.length / participating.length) * 100 };
}

// ---------------------------------------------------------------------------

describe('Seed khop hop dong — moi ban ghi phai parse duoc bang Zod schema', () => {
  it('students, users, classSections, sessions deu hop le', () => {
    expect(() => students.forEach((s) => studentSchema.parse(s))).not.toThrow();
    expect(() => users.forEach((u) => userSchema.parse(u))).not.toThrow();
    expect(() => classSections.forEach((c) => classSectionSchema.parse(c))).not.toThrow();
    expect(() => sessions.forEach((s) => sessionSchema.parse(s))).not.toThrow();
  });

  it('BR-11: 95 ho so khuon mat hop le, khong ho so nao ACTIVE ma thieu dong y', () => {
    expect(() => faceProfiles.forEach((p) => faceProfileSchema.parse(p))).not.toThrow();
  });

  it('BR-06: toan bo ban ghi diem danh hop le (MANUAL luon co nguyen nhan)', () => {
    expect(() => attendanceRecords.forEach((r) => attendanceRecordSchema.parse(r))).not.toThrow();
  });

  it('BR-23: toan bo su kien ra/vao hop le (track an danh khong mang dinh danh)', () => {
    expect(() => presenceEvents.forEach((e) => presenceEventSchema.parse(e))).not.toThrow();
    expect(() => sessionPresenceResponseSchema.parse(sessionPresence)).not.toThrow();
  });

  it('BR-15: 30 dong audit log hop le', () => {
    expect(auditLogs).toHaveLength(30);
    expect(() => auditLogs.forEach((l) => auditLogSchema.parse(l))).not.toThrow();
  });

  it('UC-20: cau hinh camera phong hoc hop le', () => {
    expect(() => roomCameraConfigs.forEach((c) => roomCameraConfigSchema.parse(c))).not.toThrow();
  });
});

describe('Rang buoc seed 1 — BR-09 nguong vang 20% tren lop 88 sinh vien', () => {
  const cls = classSectionById.get(CLASS_88_ID)!;

  /** Chi buoi DA XAC NHAN moi co so tiet vang do GV nhap (BR-08). */
  const absentPeriodsByStudent = () => {
    const confirmedIds = new Set(
      sessions
        .filter((s) => s.classSectionId === CLASS_88_ID && s.status === SESSION_STATUS.CONFIRMED)
        .map((s) => s.id),
    );
    const totals = new Map<string, number>();
    for (const r of attendanceRecords) {
      if (!confirmedIds.has(r.sessionId)) continue;
      totals.set(r.studentId, (totals.get(r.studentId) ?? 0) + r.absentPeriods);
    }
    return totals;
  };

  const percents = () =>
    [...absentPeriodsByStudent().entries()].map(([studentId, periods]) => ({
      studentId,
      periods,
      percent: (periods / cls.totalPeriods) * 100,
    }));

  it('BR-09: nguong 20% cua 30 tiet hoc phan = 6 tiet, du cho cac ca vuot nguong', () => {
    expect(cls.totalPeriods).toBe(30);
    expect(cls.absenceThresholdPercent).toBe(20);
    expect((cls.absenceThresholdPercent / 100) * cls.totalPeriods).toBe(6);
  });

  it('BR-09: co it nhat 3 sinh vien VUOT nguong 20%', () => {
    const over = percents().filter((p) => p.percent > 20);
    expect(over.length).toBeGreaterThanOrEqual(3);
  });

  it('BR-09 [XM]: co dung 1 sinh vien o MUC 20% CHAN — ca bien de thu "tu 20%" hay "vuot 20%"', () => {
    const exact = percents().filter((p) => p.percent === 20);
    expect(exact).toHaveLength(1);
    expect(exact[0]!.periods).toBe(6);
  });

  it('BR-10: trong so tiet vang co ca tiet duoc mien (excused), de thong ke hien 2 so', () => {
    const excused = attendanceRecords.filter((r) => r.excused && r.absentPeriods > 0);
    expect(excused.length).toBeGreaterThan(0);
  });
});

describe('Rang buoc seed 2 — hai cuc cua chi so NFR-01', () => {
  it('NFR-01: buoi ses-03 co ty le thu cong 30,0%', () => {
    const rate = manualRate(SESSION_MANUAL_HIGH_ID);
    expect(rate.total).toBe(80);
    expect(rate.manual).toBe(24);
    expect(rate.percent).toBeCloseTo(30, 5);
  });

  it('BR-19: buoi ses-03 phan bo du CA 6 nguyen nhan thu cong', () => {
    const byReason = new Map<ManualReason, number>();
    for (const r of recordsOf(SESSION_MANUAL_HIGH_ID)) {
      if (r.manualReason) byReason.set(r.manualReason, (byReason.get(r.manualReason) ?? 0) + 1);
    }
    expect([...byReason.keys()].sort()).toEqual(Object.values(MANUAL_REASON).sort());
    for (const reason of Object.values(MANUAL_REASON)) {
      expect(byReason.get(reason)).toBe(4);
    }
  });

  it('NFR-01: buoi ses-02 co ty le thu cong 0% — cuc duoi', () => {
    const rate = manualRate(SESSION_MANUAL_ZERO_ID);
    expect(rate.manual).toBe(0);
    expect(rate.percent).toBe(0);
    expect(rate.total).toBeGreaterThan(0);
  });

  it('NFR-01: sinh vien vang han KHONG vao mau so', () => {
    const absent = recordsOf(SESSION_MANUAL_HIGH_ID).filter(
      (r) => r.status === ATTENDANCE_STATUS.ABSENT,
    );
    expect(absent).toHaveLength(8);
    expect(recordsOf(SESSION_MANUAL_HIGH_ID)).toHaveLength(88);
  });
});

describe('Rang buoc seed 3 — buoi bat theo doi ra/vao', () => {
  const st1 = students[0]!.id;
  const st2 = students[1]!.id;

  it('BR-25: dung 1 buoi bat theo doi ra/vao, va buoi do co roomId', () => {
    const tracked = sessions.filter((s) => s.presenceTrackingEnabled);
    expect(tracked).toHaveLength(1);
    expect(tracked[0]!.id).toBe(SESSION_PRESENCE_ID);
    expect(tracked[0]!.roomId).not.toBeNull();
  });

  it('1 sinh vien RA ROI VAO LAI — 2 khoang, khoang cuoi dong khi dong buoi', () => {
    const events = presenceEvents.filter((e) => e.studentId === st1);
    expect(events.map((e) => e.eventType)).toEqual([
      PRESENCE_EVENT_TYPE.EXIT,
      PRESENCE_EVENT_TYPE.ENTER,
    ]);
    const intervals = presenceIntervals.filter((i) => i.studentId === st1);
    expect(intervals).toHaveLength(2);
    expect(intervals[0]!.closedBy).toBe(INTERVAL_CLOSED_BY.EVENT);
    expect(intervals[1]!.closedBy).toBe(INTERVAL_CLOSED_BY.SESSION_CLOSE);
  });

  it('1 sinh vien RA KHONG QUAY LAI — chi 1 khoang, khong co su kien ENTER sau do', () => {
    const events = presenceEvents.filter((e) => e.studentId === st2);
    expect(events).toHaveLength(1);
    expect(events[0]!.eventType).toBe(PRESENCE_EVENT_TYPE.EXIT);
    expect(presenceIntervals.filter((i) => i.studentId === st2)).toHaveLength(1);
  });

  it('co khoang keo dai toi luc dong buoi (SESSION_CLOSE) — file 02 muc 3.3', () => {
    const closedBySession = presenceIntervals.filter(
      (i) => i.closedBy === INTERVAL_CLOSED_BY.SESSION_CLOSE,
    );
    expect(closedBySession.length).toBeGreaterThanOrEqual(3);
  });

  it('BR-28: co dung 1 su kien da bi GV hieu chinh, va co dong lich su tuong ung', () => {
    const corrected = presenceEvents.filter((e) => e.corrected);
    expect(corrected).toHaveLength(1);
    expect(presenceEventChanges.some((c) => c.eventId === corrected[0]!.id)).toBe(true);
  });

  it('BR-29: summary mang so su kien da hieu chinh va luon danh dau uoc tinh', () => {
    expect(sessionPresence.summary.every((s) => s.isEstimated)).toBe(true);
    expect(sessionPresence.summary.some((s) => s.correctedEventCount > 0)).toBe(true);
  });

  it('BR-23: unidentifiedTrackCount > 0 va cac su kien an danh khong mang dinh danh', () => {
    expect(sessionPresence.unidentifiedTrackCount).toBeGreaterThan(0);
    const anon = presenceEvents.filter((e) => e.studentId === null);
    expect(anon.length).toBeGreaterThan(0);
    for (const e of anon) {
      expect(e.studentCode).toBeNull();
      expect(e.fullName).toBeNull();
    }
  });
});

describe('Rang buoc seed 4 — ten sinh vien phu dau tieng Viet kho', () => {
  const allNames = students.map((s) => s.fullName).join(' ');

  it('phu cac dau kho: ệ ộ ợ ự ỹ ẩ ẫ ắ ằ ặ ế ề ể ễ ướ ượ ỉ ĩ Đ', () => {
    const required = ['ệ', 'ộ', 'ợ', 'ự', 'ỹ', 'ẩ', 'ẫ', 'ắ', 'ằ', 'ặ', 'ế', 'ề', 'ể', 'ễ', 'ướ', 'ượ', 'ỉ', 'ĩ', 'Đ'];
    const missing = required.filter((ch) => !allNames.includes(ch));
    expect(missing).toEqual([]);
  });

  it('co cac ho ten mau STEP5 yeu cau: Nguyễn, Đặng, Quỳnh, Tuấn Kiệt, Ngọc Ánh, Hữu Phước', () => {
    for (const name of ['Nguyễn', 'Đặng', 'Quỳnh', 'Tuấn Kiệt', 'Ngọc Ánh', 'Hữu Phước']) {
      expect(allNames).toContain(name);
    }
  });
});

describe('Cau truc lop, sinh vien, buoi hoc theo STEP5 muc 7 + Phu luc A', () => {
  it('pool sinh vien >= si so lop lon nhat (dieu kien bat buoc)', () => {
    const maxClassSize = Math.max(...classSections.map((c) => c.studentCount));
    expect(students).toHaveLength(STUDENT_POOL_SIZE);
    expect(STUDENT_POOL_SIZE).toBeGreaterThanOrEqual(maxClassSize);
  });

  it('5 lop voi si so 0, 12, 40, 63, 88', () => {
    expect(classSections.map((c) => c.studentCount)).toEqual([0, 12, 40, 63, 88]);
  });

  it('moi lop khong co sinh vien trung lap', () => {
    for (const [classId, ids] of enrollments) {
      expect(new Set(ids).size, `lop ${classId} co sinh vien trung`).toBe(ids.length);
    }
  });

  it('1 lop RONG va 1 lop CHUA CO BUOI NAO — de thu trang thai rong', () => {
    expect(classSectionById.get(CLASS_EMPTY_ID)!.studentCount).toBe(0);
    expect(sessions.filter((s) => s.classSectionId === CLASS_NO_SESSION_ID)).toHaveLength(0);
    expect(classSectionById.get(CLASS_NO_SESSION_ID)!.studentCount).toBe(12);
  });

  it('6 buoi: 1 OPEN, 1 CLOSED chua xac nhan, con lai CONFIRMED', () => {
    expect(sessions).toHaveLength(6);
    expect(sessions.filter((s) => s.status === SESSION_STATUS.OPEN)).toHaveLength(1);
    expect(sessions.filter((s) => s.status === SESSION_STATUS.CLOSED)).toHaveLength(1);
    expect(sessions.filter((s) => s.status === SESSION_STATUS.CONFIRMED)).toHaveLength(4);
  });

  it('BR-02: moi lop toi da 1 buoi OPEN', () => {
    const openPerClass = new Map<string, number>();
    for (const s of sessions.filter((x) => x.status === SESSION_STATUS.OPEN)) {
      openPerClass.set(s.classSectionId, (openPerClass.get(s.classSectionId) ?? 0) + 1);
    }
    for (const count of openPerClass.values()) expect(count).toBeLessThanOrEqual(1);
  });

  it('BR-08: buoi CLOSED chua xac nhan thi absentPeriods con 0 (GV chua nhap)', () => {
    const closed = sessions.find((s) => s.status === SESSION_STATUS.CLOSED)!;
    for (const r of recordsOf(closed.id)) expect(r.absentPeriods).toBe(0);
  });

  it('ho so khuon mat tron du ca 5 trang thai, va co SV chua dong y', () => {
    const byStatus = new Set(faceProfiles.map((p) => p.status));
    expect([...byStatus].sort()).toEqual(Object.values(FACE_PROFILE_STATUS).sort());
    expect(faceProfiles.filter((p) => !p.hasConsent).length).toBeGreaterThan(0);
    for (const p of faceProfiles.filter((x) => !x.hasConsent)) {
      expect(p.status).toBe(FACE_PROFILE_STATUS.NOT_ENROLLED);
    }
  });

  it('BR-07: co it nhat 2 ban ghi da bi sua, de hien lich su thay doi', () => {
    expect(attendanceRecords.filter((r) => r.hasCorrections).length).toBeGreaterThanOrEqual(2);
  });

  it('stats cua moi buoi khop voi bang ghi diem danh', () => {
    for (const s of sessions) {
      const rows = recordsOf(s.id);
      expect(s.stats.total).toBe(rows.length);
      expect(s.stats.present + s.stats.absent).toBe(rows.length);
      expect(s.stats.byFace + s.stats.byManual).toBe(
        rows.filter((r) => r.source !== null).length,
      );
    }
  });
});
