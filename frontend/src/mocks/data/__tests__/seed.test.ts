import { describe, expect, it } from 'vitest';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  FACE_PROFILE_STATUS,
  MANUAL_REASON,
  SESSION_STATUS,
  type ManualReason,
} from '@/shared/constants/attendance';
import {
  attendanceRecordSchema,
  auditLogSchema,
  classSectionSchema,
  faceProfileSchema,
  sessionSchema,
  studentSchema,
  userSchema,
} from '@/shared/schemas';
import {
  CLASS_EMPTY_ID,
  CLASS_NO_SESSION_ID,
  SESSION_MANUAL_HIGH_ID,
  SESSION_MANUAL_ZERO_ID,
  STUDENT_POOL_SIZE,
  attendanceRecords,
  auditLogs,
  classSectionById,
  classSections,
  enrollments,
  faceProfiles,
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

  it('BR-15: 25 dong audit log hop le', () => {
    expect(auditLogs).toHaveLength(25);
    expect(() => auditLogs.forEach((l) => auditLogSchema.parse(l))).not.toThrow();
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
