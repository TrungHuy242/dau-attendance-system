import { describe, expect, it } from 'vitest';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  FACE_PROFILE_STATUS,
  MANUAL_REASON,
  SESSION_STATUS,
  type ManualReason,
} from '@/shared/constants/attendance';
import { EVENT_AUDIENCE, EVENT_STATUS, INTERNAL_EMAIL_DOMAIN } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import {
  attendanceRecordSchema,
  auditLogSchema,
  eventSchema,
  faceProfileSchema,
  sessionSchema,
  userSchema,
} from '@/shared/schemas';
import { eventStatusAt } from '@/shared/utils/events';
import { hasRole } from '@/shared/utils/roles';
import {
  ADMIN_ID,
  EVENT_DRAFT_ID,
  EVENT_FULL_ID,
  EVENT_SEEDS,
  EVENT_SOON_ID,
  GUEST_FROM,
  ORGANIZER_MAIN_ID,
  PARTICIPANT_POOL_SIZE,
  SESSION_MANUAL_HIGH_ID,
  SESSION_MANUAL_ZERO_ID,
  attendanceRecords,
  auditLogs,
  eventRecords,
  faceProfiles,
  participantSeeds,
  registrationRecords,
  sessions,
  users,
} from '../index';

const recordsOf = (sessionId: string) => attendanceRecords.filter((r) => r.sessionId === sessionId);

/** BR-21 — mau so la so cap (nguoi, su kien) CO MAT; nguoi dang ky ma khong den khong tinh. */
function manualRate(sessionId: string) {
  const participating = recordsOf(sessionId).filter((r) => r.status === ATTENDANCE_STATUS.PRESENT);
  const manual = participating.filter((r) => r.source === ATTENDANCE_SOURCE.MANUAL);
  return { manual: manual.length, total: participating.length, percent: (manual.length / participating.length) * 100 };
}

/** Su kien nhu may chu tra ve — tinh `status`, `registeredCount`, `checkinSession` tu seed. */
const suKienTuSeed = () =>
  eventRecords.map((e) => {
    const phien = sessions.find((s) => s.eventId === e.id);
    return {
      ...e,
      status: eventStatusAt(e, Date.now()),
      registeredCount: registrationRecords.filter((r) => r.eventId === e.id).length,
      checkinSession: phien ? { id: phien.id, status: phien.status } : null,
      myAccess: null,
      hasGifts: e.hasGifts ?? false,
      giftQuantity: e.giftQuantity ?? null,
    };
  });

// ---------------------------------------------------------------------------

describe('Seed khop hop dong — moi ban ghi phai parse duoc bang Zod schema', () => {
  it('users, su kien, phien deu hop le', () => {
    expect(() => users.forEach((u) => userSchema.parse(u))).not.toThrow();
    expect(() => suKienTuSeed().forEach((e) => eventSchema.parse(e))).not.toThrow();
    expect(() => sessions.forEach((s) => sessionSchema.parse(s))).not.toThrow();
  });

  it('BR-23: ho so khuon mat hop le, khong ho so nao ACTIVE ma thieu dong y', () => {
    expect(() => faceProfiles.forEach((p) => faceProfileSchema.parse(p))).not.toThrow();
  });

  it('BR-17: toan bo ket qua check-in hop le (MANUAL luon co nguyen nhan)', () => {
    expect(() => attendanceRecords.forEach((r) => attendanceRecordSchema.parse(r))).not.toThrow();
  });

  it('BR-31: 25 dong nhat ky hop le', () => {
    expect(auditLogs).toHaveLength(25);
    expect(() => auditLogs.forEach((l) => auditLogSchema.parse(l))).not.toThrow();
  });
});

describe('Hai cuc cua chi so ty le thu cong (NFR-01, BR-21)', () => {
  it('ses-03 co ty le thu cong 30,0%', () => {
    const rate = manualRate(SESSION_MANUAL_HIGH_ID);
    expect(rate.total).toBe(80);
    expect(rate.manual).toBe(24);
    expect(rate.percent).toBeCloseTo(30, 5);
  });

  it('ses-03 phan bo du CA 6 nguyen nhan thu cong, moi nguyen nhan 4 luot', () => {
    const byReason = new Map<ManualReason, number>();
    for (const r of recordsOf(SESSION_MANUAL_HIGH_ID)) {
      if (r.manualReason) byReason.set(r.manualReason, (byReason.get(r.manualReason) ?? 0) + 1);
    }
    expect([...byReason.keys()].sort()).toEqual(Object.values(MANUAL_REASON).sort());
    for (const reason of Object.values(MANUAL_REASON)) expect(byReason.get(reason)).toBe(4);
  });

  it('ses-02 co ty le thu cong 0% — cuc duoi', () => {
    const rate = manualRate(SESSION_MANUAL_ZERO_ID);
    expect(rate.manual).toBe(0);
    expect(rate.percent).toBe(0);
    expect(rate.total).toBeGreaterThan(0);
  });

  it('BR-21: nguoi dang ky ma khong den KHONG vao mau so', () => {
    const absent = recordsOf(SESSION_MANUAL_HIGH_ID).filter((r) => r.status === ATTENDANCE_STATUS.ABSENT);
    expect(absent).toHaveLength(8);
    expect(recordsOf(SESSION_MANUAL_HIGH_ID)).toHaveLength(88);
  });
});

describe('Ten gia phu dau tieng Viet kho', () => {
  const allNames = participantSeeds.map((s) => s.fullName).join(' ');

  it('phu cac dau kho: ệ ộ ợ ự ỹ ẩ ẫ ắ ằ ặ ế ề ể ễ ướ ượ ỉ ĩ Đ', () => {
    const required = ['ệ', 'ộ', 'ợ', 'ự', 'ỹ', 'ẩ', 'ẫ', 'ắ', 'ằ', 'ặ', 'ế', 'ề', 'ể', 'ễ', 'ướ', 'ượ', 'ỉ', 'ĩ', 'Đ'];
    expect(required.filter((ch) => !allNames.includes(ch))).toEqual([]);
  });

  it('co cac ho ten mau: Nguyễn, Đặng, Quỳnh, Tuấn Kiệt, Ngọc Ánh, Hữu Phước', () => {
    for (const name of ['Nguyễn', 'Đặng', 'Quỳnh', 'Tuấn Kiệt', 'Ngọc Ánh', 'Hữu Phước']) expect(allNames).toContain(name);
  });
});

describe('Nguoi tham gia, vai tro, khach ngoai truong', () => {
  it('95 nguoi: 80 sinh vien DAU co MSSV, 15 khach khong MSSV va email ten mien khong co that', () => {
    expect(participantSeeds).toHaveLength(PARTICIPANT_POOL_SIZE);
    const sv = participantSeeds.filter((p) => p.index < GUEST_FROM);
    const khach = participantSeeds.filter((p) => p.index >= GUEST_FROM);
    expect(sv).toHaveLength(80);
    expect(sv.every((p) => p.studentCode !== null && p.email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`))).toBe(true);
    expect(khach.every((p) => p.studentCode === null && p.email.endsWith('.test'))).toBe(true);
  });

  it('BR-01, BR-02: moi tai khoan mang tap vai tro hop le; Admin khong kiem vai tro khac', () => {
    for (const u of users) expect(userSchema.safeParse(u).success, u.id).toBe(true);
    expect(users.find((u) => u.id === ADMIN_ID)!.roles).toEqual([ROLE.ADMIN]);
    expect(users.filter((u) => hasRole(u, ROLE.ORGANIZER)).every((u) => hasRole(u, ROLE.PARTICIPANT))).toBe(true);
  });

  it('BR-02: Admin khong co ho so khuon mat', () => {
    expect(faceProfiles.some((p) => p.userId === ADMIN_ID)).toBe(false);
  });

  it('ho so khuon mat tron du ca 5 trang thai; ai chua dong y deu NOT_ENROLLED', () => {
    expect([...new Set(faceProfiles.map((p) => p.status))].sort()).toEqual(Object.values(FACE_PROFILE_STATUS).sort());
    const chuaDongY = faceProfiles.filter((x) => !x.hasConsent);
    expect(chuaDongY.length).toBeGreaterThan(0);
    for (const p of chuaDongY) expect(p.status).toBe(FACE_PROFILE_STATUS.NOT_ENROLLED);
  });
});

describe('Su kien, dang ky, phien — du cac trang thai de demo', () => {
  const ra = suKienTuSeed();
  const theoId = new Map(ra.map((e) => [e.id, e]));

  it('11 su kien tron du 4 trang thai su kien, co ca noi bo lan cong khai', () => {
    expect(ra).toHaveLength(EVENT_SEEDS.length);
    expect([...new Set(ra.map((e) => e.status))].sort()).toEqual(Object.values(EVENT_STATUS).sort());
    expect(new Set(ra.map((e) => e.audience))).toEqual(new Set(Object.values(EVENT_AUDIENCE)));
  });

  it('ban nhap khong co ai dang ky va khong co phien', () => {
    expect(theoId.get(EVENT_DRAFT_ID)!.registeredCount).toBe(0);
    expect(theoId.get(EVENT_DRAFT_ID)!.checkinSession).toBeNull();
  });

  it('su kien da day cho dung bang so cho (de thu BR-07 va BR-34)', () => {
    const e = theoId.get(EVENT_FULL_ID)!;
    expect(e.capacity).not.toBeNull();
    expect(e.registeredCount).toBe(e.capacity);
  });

  it('BR-11: su kien sap bat dau nam TRONG khung mo phien nhung chua co phien', () => {
    const e = theoId.get(EVENT_SOON_ID)!;
    expect(e.status).toBe(EVENT_STATUS.PUBLISHED);
    expect(e.checkinSession).toBeNull();
  });

  it('BR-07: moi nguoi dang ky toi da mot lan moi su kien', () => {
    const khoa = registrationRecords.map((r) => `${r.eventId}|${r.participantId}`);
    expect(new Set(khoa).size).toBe(khoa.length);
  });

  it('BR-10: moi su kien toi da mot phien; 6 phien: 1 OPEN, 1 CLOSED, 4 CONFIRMED', () => {
    const theoSuKien = sessions.map((s) => s.eventId);
    expect(new Set(theoSuKien).size).toBe(theoSuKien.length);
    expect(sessions).toHaveLength(6);
    expect(sessions.filter((s) => s.status === SESSION_STATUS.OPEN)).toHaveLength(1);
    expect(sessions.filter((s) => s.status === SESSION_STATUS.CLOSED)).toHaveLength(1);
    expect(sessions.filter((s) => s.status === SESSION_STATUS.CONFIRMED)).toHaveLength(4);
  });

  it('ket qua check-in chi co cho nguoi DA DANG KY dung su kien (BR-12)', () => {
    for (const s of sessions) {
      const daDangKy = new Set(registrationRecords.filter((r) => r.eventId === s.eventId).map((r) => r.participantId));
      for (const r of recordsOf(s.id)) expect(daDangKy.has(r.participantId), `${s.id} ${r.participantId}`).toBe(true);
    }
  });

  it('BR-18: nguoi quan ly chinh co dang ky su kien cua chinh minh (de thu chan tu check-in)', () => {
    const cuaMinh = eventRecords.filter((e) => e.organizerId === ORGANIZER_MAIN_ID).map((e) => e.id);
    expect(registrationRecords.some((r) => r.participantId === ORGANIZER_MAIN_ID && cuaMinh.includes(r.eventId))).toBe(true);
  });

  it('BR-19: co it nhat 2 ket qua da bi sua, de hien lich su thay doi', () => {
    expect(attendanceRecords.filter((r) => r.hasCorrections).length).toBeGreaterThanOrEqual(2);
  });

  it('stats cua moi phien khop voi bang ket qua', () => {
    for (const s of sessions) {
      const rows = recordsOf(s.id);
      expect(s.stats.total).toBe(rows.length);
      expect(s.stats.present + s.stats.absent).toBe(rows.length);
      expect(s.stats.byFace + s.stats.byManual).toBe(rows.filter((r) => r.source !== null).length);
    }
  });
});
