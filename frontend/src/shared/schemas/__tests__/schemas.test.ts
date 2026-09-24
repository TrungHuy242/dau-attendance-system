import { describe, expect, it } from 'vitest';
import {
  attendanceRecordSchema,
  duplicateWarningSchema,
  enrollmentConfirmRequestSchema,
  faceProfileSchema,
  makeConfirmSessionRequestSchema,
  presenceEventSchema,
  recognizeResponseSchema,
} from '@/shared/schemas';
import { MANUAL_REASON } from '@/shared/constants/attendance';

/**
 * Cac quy tac nghiep vu duoc ma hoa thanh rang buoc CHAY DUOC o tang schema.
 * Moi ca test mang ma BR tuong ung de doi chieu voi chuong kiem thu cua bao cao.
 *
 * Nguyen tac: moi quy tac kiem CA HAI chieu — ca phai chan va ca phai cho qua.
 * Mot .refine() viet nguoc dau van "pass" neu chi thu ca hop le.
 */

describe('BR-11 — chi dang ky khuon mat khi co ban ghi dong y', () => {
  const base = {
    studentId: 'st1',
    studentCode: '2100000001',
    fullName: 'Nguyễn Tuấn Kiệt',
    version: 1,
    updatedAt: null,
    verifiedByName: null,
  };

  it('BR-11: chan ho so ACTIVE khi hasConsent = false', () => {
    expect(() =>
      faceProfileSchema.parse({ ...base, status: 'ACTIVE', hasConsent: false }),
    ).toThrow();
  });

  it('BR-11: cho qua NOT_ENROLLED khi hasConsent = false (rut dong y -> ve NOT_ENROLLED)', () => {
    expect(() =>
      faceProfileSchema.parse({ ...base, status: 'NOT_ENROLLED', hasConsent: false }),
    ).not.toThrow();
  });

  it('BR-11: cho qua ACTIVE khi hasConsent = true', () => {
    expect(() =>
      faceProfileSchema.parse({ ...base, status: 'ACTIVE', hasConsent: true }),
    ).not.toThrow();
  });
});

describe('BR-23 — track khong dinh danh duoc thi khong luu dinh danh', () => {
  const base = {
    id: 'e1',
    sessionId: 's1',
    eventType: 'ENTER',
    occurredAt: '2026-09-19T07:05:00+07:00',
    confidence: 0.9,
    trackId: 't1',
    origin: 'AUTO',
    corrected: false,
  };

  it('BR-23: chan su kien an danh nhung van mang MSSV', () => {
    expect(() =>
      presenceEventSchema.parse({
        ...base,
        studentId: null,
        studentCode: '2100000001',
        fullName: null,
      }),
    ).toThrow();
  });

  it('BR-23: cho qua su kien an danh khi ca ba truong dinh danh deu null', () => {
    expect(() =>
      presenceEventSchema.parse({ ...base, studentId: null, studentCode: null, fullName: null }),
    ).not.toThrow();
  });

  it('BR-23: cho qua su kien co dinh danh day du', () => {
    expect(() =>
      presenceEventSchema.parse({
        ...base,
        studentId: 'st1',
        studentCode: '2100000001',
        fullName: 'Đặng Hữu Phước',
      }),
    ).not.toThrow();
  });
});

describe('BR-20 + RBAC 4.2 — canh bao trung ho so khong duoc lo danh tinh lop khac', () => {
  it('BR-20: chan khi sameClass = false ma van tra ve MSSV cua SV lop khac', () => {
    expect(() =>
      duplicateWarningSchema.parse({
        similarity: 0.95,
        sameClass: false,
        studentCode: '2100000099',
        fullName: 'Vũ Thị Ngọc Ánh',
      }),
    ).toThrow();
  });

  it('BR-20: cho qua khi sameClass = false va da an danh tinh', () => {
    expect(() =>
      duplicateWarningSchema.parse({
        similarity: 0.95,
        sameClass: false,
        studentCode: null,
        fullName: null,
      }),
    ).not.toThrow();
  });

  it('BR-20: cho qua khi sameClass = true kem danh tinh (GV von da thay DS lop minh)', () => {
    expect(() =>
      duplicateWarningSchema.parse({
        similarity: 0.95,
        sameClass: true,
        studentCode: '2100000002',
        fullName: 'Trần Thị Quỳnh Như',
      }),
    ).not.toThrow();
  });
});

describe('BR-21 — chi ACCEPTED va ALREADY_RECORDED moi kem danh tinh sinh vien', () => {
  const student = { id: 'st1', studentCode: '2100000001', fullName: 'Nguyễn Tuấn Kiệt' };
  /** Phu luc A.8 — ban ghi di kem, de FE chen thang vao cache thay vi refetch. */
  const record = {
    id: 'att-1',
    sessionId: 'ses-1',
    studentId: 'st1',
    studentCode: '2100000001',
    fullName: 'Nguyễn Tuấn Kiệt',
    status: 'PRESENT',
    source: 'FACE',
    manualReason: null,
    reasonNote: null,
    absentPeriods: 0,
    excused: false,
    similarityScore: 0.9,
    livenessPassed: true,
    recordedAt: '2026-09-23T08:00:00+00:00',
    hasCorrections: false,
    presenceMinutes: null,
  };
  const base = {
    similarityScore: 0.8,
    livenessPassed: true,
    latencyMs: 500,
    message: 'x',
    record: null,
    challenge: null,
  };

  it('BR-21: chan ACCEPTED ma khong co danh tinh (GV khong doi chieu duoc nguoi that)', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'ACCEPTED', student: null, record }),
    ).toThrow();
  });

  it('BR-21: cho qua ACCEPTED kem ho ten + MSSV', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'ACCEPTED', student, record }),
    ).not.toThrow();
  });

  it('BR-21: chan NO_FACE ma lai kem danh tinh', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'NO_FACE', student }),
    ).toThrow();
  });

  it('BR-21: cho qua NO_FACE khong kem danh tinh', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'NO_FACE', student: null }),
    ).not.toThrow();
  });

  /**
   * Phu luc A.8 — `record` la thu FE chen thang vao cache. Neu no rong hoac tro
   * nham nguoi thi bang diem danh tren man hinh S-23 sai ma khong ai bao loi:
   * khong co request nao that bai ca.
   */
  it('A.8: chan ACCEPTED ma thieu ban ghi di kem', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'ACCEPTED', student, record: null }),
    ).toThrow();
  });

  it('A.8: chan NO_FACE ma lai kem ban ghi', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'NO_FACE', student: null, record }),
    ).toThrow();
  });

  /** A.13 — thu thach chi di kem CHALLENGE_PENDING, va ung vien khong duoc lo gi them. */
  const thuThach = {
    challengeId: 'ch-1',
    type: 'BLINK',
    expiresAt: '2026-09-24T08:00:05+00:00',
    candidate: { fullName: 'Nguyễn Tuấn Kiệt', maskedCode: '2100****01' },
  };

  it('A.13: cho qua CHALLENGE_PENDING kem thu thach, khong danh tinh, khong ban ghi', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'CHALLENGE_PENDING', student: null, challenge: thuThach }),
    ).not.toThrow();
  });

  it('A.13: chan CHALLENGE_PENDING ma thieu thu thach', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'CHALLENGE_PENDING', student: null }),
    ).toThrow();
  });

  it('A.13: chan thu thach di kem outcome khac', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'NO_FACE', student: null, challenge: thuThach }),
    ).toThrow();
  });

  it('A.13: chan ung vien lo studentId — .strict() khong lang le bo truong la', () => {
    expect(() =>
      recognizeResponseSchema.parse({
        ...base,
        outcome: 'CHALLENGE_PENDING',
        student: null,
        challenge: { ...thuThach, candidate: { ...thuThach.candidate, studentId: 'st-001' } },
      }),
    ).toThrow();
  });

  it('A.13: chan CHALLENGE_PENDING ma lai kem danh tinh day du', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'CHALLENGE_PENDING', student, challenge: thuThach }),
    ).toThrow();
  });

  it('A.8: chan ban ghi cua NGUOI KHAC voi danh tinh vua nhan', () => {
    expect(() =>
      recognizeResponseSchema.parse({
        ...base,
        outcome: 'ACCEPTED',
        student,
        record: { ...record, studentId: 'st-nguoi-khac' },
      }),
    ).toThrow();
  });
});

describe('BR-06 — diem danh thu cong bat buoc chon nguyen nhan', () => {
  const base = {
    id: 'a1',
    sessionId: 's1',
    studentId: 'st1',
    studentCode: '2100000001',
    fullName: 'Nguyễn Tuấn Kiệt',
    status: 'PRESENT',
    reasonNote: 'Camera phòng bị hỏng giữa buổi',
    absentPeriods: 0,
    excused: false,
    livenessPassed: null,
    recordedAt: '2026-09-19T07:05:00+07:00',
    hasCorrections: false,
    presenceMinutes: null,
  };

  it('BR-06: chan nguon MANUAL ma manualReason = null', () => {
    expect(() =>
      attendanceRecordSchema.parse({
        ...base,
        source: 'MANUAL',
        manualReason: null,
        similarityScore: null,
      }),
    ).toThrow();
  });

  it('BR-06: cho qua nguon MANUAL co manualReason', () => {
    expect(() =>
      attendanceRecordSchema.parse({
        ...base,
        source: 'MANUAL',
        manualReason: 'CAMERA_ERROR',
        similarityScore: null,
      }),
    ).not.toThrow();
  });

  it('BR-06: chan nguon MANUAL ma van co similarityScore (diem tuong dong phai null)', () => {
    expect(() =>
      attendanceRecordSchema.parse({
        ...base,
        source: 'MANUAL',
        manualReason: 'CAMERA_ERROR',
        similarityScore: 0.9,
      }),
    ).toThrow();
  });
});

describe('BR-08 — 0 <= absentPeriods <= session.periods, so nguyen', () => {
  const confirmFourPeriods = makeConfirmSessionRequestSchema(4);
  const row = (absentPeriods: number) => ({
    records: [{ studentId: 'st1', absentPeriods, excused: false }],
  });

  it('BR-08: chan absentPeriods 5 khi buoi chi co 4 tiet', () => {
    expect(() => confirmFourPeriods.parse(row(5))).toThrow();
  });

  it('BR-08: cho qua absentPeriods 4 khi buoi co 4 tiet (vang tron buoi)', () => {
    expect(() => confirmFourPeriods.parse(row(4))).not.toThrow();
  });

  it('BR-08: chan absentPeriods am', () => {
    expect(() => confirmFourPeriods.parse(row(-1))).toThrow();
  });

  it('BR-08: chan absentPeriods 2.5 vi khong phai so nguyen', () => {
    expect(() => confirmFourPeriods.parse(row(2.5))).toThrow();
  });
});

describe('BR-14 — moi lan kich hoat ho so phai co GV doi chieu the sinh vien', () => {
  it('BR-14: chan xac nhan khi identityVerified = false', () => {
    expect(() =>
      enrollmentConfirmRequestSchema.parse({ studentId: 'st1', identityVerified: false }),
    ).toThrow();
  });

  it('BR-14: cho qua khi identityVerified = true', () => {
    expect(() =>
      enrollmentConfirmRequestSchema.parse({ studentId: 'st1', identityVerified: true }),
    ).not.toThrow();
  });
});

describe('NFR-01 — phan loai nguyen nhan diem danh thu cong', () => {
  it('BR-19: MANUAL_REASON co dung 6 gia tri da chot', () => {
    expect(Object.keys(MANUAL_REASON)).toEqual([
      'RECOGNITION_FAILED',
      'LIVENESS_FAILED',
      'CAMERA_ERROR',
      'NOT_ENROLLED',
      'PROFILE_DISABLED',
      'MANUAL_CHOICE',
    ]);
  });
});
