import { describe, expect, it } from 'vitest';
import {
  attendanceRecordSchema,
  eventFormSchema,
  faceProfileSchema,
  recognizeResponseSchema,
} from '@/shared/schemas';
import { MANUAL_REASON } from '@/shared/constants/attendance';
import { EVENT_CAPACITY_MAX } from '@/shared/constants/events';

/**
 * Cac quy tac nghiep vu duoc ma hoa thanh rang buoc CHAY DUOC o tang schema.
 * Moi ca test mang ma BR tuong ung (docs/04 muc 6) de doi chieu voi chuong kiem thu.
 *
 * Nguyen tac: moi quy tac kiem CA HAI chieu — ca phai chan va ca phai cho qua.
 * Mot .refine() viet nguoc dau van "pass" neu chi thu ca hop le.
 */

describe('BR-23 — chi gui khuon mat khi co dong y ro rang', () => {
  const base = {
    userId: 'u-sv-001',
    fullName: 'Nguyễn Tuấn Kiệt',
    email: 'sv.2100000001@dau.edu.vn',
    organization: 'Khoa Kiến trúc',
    version: 1,
    updatedAt: null,
  };

  it('BR-23: chan ho so ACTIVE khi hasConsent = false', () => {
    expect(() => faceProfileSchema.parse({ ...base, status: 'ACTIVE', hasConsent: false })).toThrow();
  });

  it('BR-23: cho qua NOT_ENROLLED khi hasConsent = false (rut dong y -> ve NOT_ENROLLED)', () => {
    expect(() => faceProfileSchema.parse({ ...base, status: 'NOT_ENROLLED', hasConsent: false })).not.toThrow();
  });

  it('BR-23: cho qua ACTIVE khi hasConsent = true', () => {
    expect(() => faceProfileSchema.parse({ ...base, status: 'ACTIVE', hasConsent: true })).not.toThrow();
  });
});

describe('BR-16 — chi ACCEPTED va ALREADY_RECORDED moi kem danh tinh, va chi ten + don vi', () => {
  const participant = { id: 'u-sv-001', fullName: 'Nguyễn Tuấn Kiệt', organization: 'Khoa Kiến trúc' };
  /** Ban ghi di kem, de FE chen thang vao cache thay vi refetch. */
  const record = {
    id: 'att-1',
    sessionId: 'ses-1',
    participantId: 'u-sv-001',
    fullName: 'Nguyễn Tuấn Kiệt',
    organization: 'Khoa Kiến trúc',
    studentCode: '2100000001',
    status: 'PRESENT',
    source: 'FACE',
    manualReason: null,
    reasonNote: null,
    similarityScore: 0.9,
    livenessPassed: true,
    recordedAt: '2026-09-23T08:00:00+00:00',
    hasCorrections: false,
    identityVerified: false,
  };
  const base = {
    similarityScore: 0.8,
    livenessPassed: true,
    latencyMs: 500,
    message: 'x',
    record: null,
    challenge: null,
    verificationId: null,
  };

  it('BR-16: chan ACCEPTED ma khong co danh tinh (nguoi quan ly khong doi chieu duoc nguoi that)', () => {
    expect(() => recognizeResponseSchema.parse({ ...base, outcome: 'ACCEPTED', participant: null, record })).toThrow();
  });

  it('BR-16: cho qua ACCEPTED kem ho ten + don vi', () => {
    expect(() => recognizeResponseSchema.parse({ ...base, outcome: 'ACCEPTED', participant, record })).not.toThrow();
  });

  it('BR-15: chan LOW_CONFIDENCE ma lai kem danh tinh (nguoi chua dang ky khong duoc lo la ai)', () => {
    expect(() => recognizeResponseSchema.parse({ ...base, outcome: 'LOW_CONFIDENCE', participant })).toThrow();
  });

  it('B4 (01/11/2026): NOT_REGISTERED khong con trong hop dong -> bi tu choi', () => {
    expect(() => recognizeResponseSchema.parse({ ...base, outcome: 'NOT_REGISTERED', participant: null })).toThrow();
  });

  /**
   * `record` la thu FE chen thang vao cache. Neu no rong hoac tro
   * nham nguoi thi danh sach tren man hinh check-in sai ma khong ai bao loi.
   */
  it('BR-36: cho qua NEEDS_VERIFICATION kem danh tinh + ma xac minh, KHONG ban ghi', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'NEEDS_VERIFICATION', participant, verificationId: 'iv-1' }),
    ).not.toThrow();
  });

  it('BR-36: chan NEEDS_VERIFICATION ma lai kem ban ghi (chua xac minh thi chua ghi nhan)', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'NEEDS_VERIFICATION', participant, record, verificationId: 'iv-1' }),
    ).toThrow();
  });

  it('BR-36: chan NEEDS_VERIFICATION thieu ma xac minh, va ma xac minh di kem outcome khac', () => {
    expect(() => recognizeResponseSchema.parse({ ...base, outcome: 'NEEDS_VERIFICATION', participant })).toThrow();
    expect(() => recognizeResponseSchema.parse({ ...base, outcome: 'ACCEPTED', participant, record, verificationId: 'iv-1' })).toThrow();
  });

  it('BR-36: dau "da xac minh giay to" chi hop le voi ban ghi nguon FACE', () => {
    expect(() => attendanceRecordSchema.parse({ ...record, identityVerified: true })).not.toThrow();
    expect(() =>
      attendanceRecordSchema.parse({ ...record, source: 'MANUAL', manualReason: 'MANUAL_CHOICE', similarityScore: null, identityVerified: true }),
    ).toThrow();
  });

  it('ban ghi di kem: chan ACCEPTED ma thieu ban ghi di kem', () => {
    expect(() => recognizeResponseSchema.parse({ ...base, outcome: 'ACCEPTED', participant, record: null })).toThrow();
  });

  it('ban ghi di kem: chan NO_FACE ma lai kem ban ghi', () => {
    expect(() => recognizeResponseSchema.parse({ ...base, outcome: 'NO_FACE', participant: null, record })).toThrow();
  });

  /** BR-13 — thu thach chi di kem CHALLENGE_PENDING, va ung vien khong duoc lo gi them. */
  const thuThach = {
    challengeId: 'ch-1',
    type: 'BLINK',
    expiresAt: '2026-09-24T08:00:05+00:00',
    candidate: { fullName: 'Nguyễn Tuấn Kiệt', organization: 'Khoa Kiến trúc' },
  };

  it('BR-13: cho qua CHALLENGE_PENDING kem thu thach, khong danh tinh, khong ban ghi', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'CHALLENGE_PENDING', participant: null, challenge: thuThach }),
    ).not.toThrow();
  });

  it('BR-13: chan CHALLENGE_PENDING ma thieu thu thach', () => {
    expect(() => recognizeResponseSchema.parse({ ...base, outcome: 'CHALLENGE_PENDING', participant: null })).toThrow();
  });

  it('BR-13: chan thu thach di kem outcome khac', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'NO_FACE', participant: null, challenge: thuThach }),
    ).toThrow();
  });

  it('BR-16: chan ung vien lo email — .strict() khong lang le bo truong la', () => {
    expect(() =>
      recognizeResponseSchema.parse({
        ...base,
        outcome: 'CHALLENGE_PENDING',
        participant: null,
        challenge: { ...thuThach, candidate: { ...thuThach.candidate, email: 'sv.2100000001@dau.edu.vn' } },
      }),
    ).toThrow();
  });

  it('BR-13: chan CHALLENGE_PENDING ma lai kem danh tinh day du', () => {
    expect(() =>
      recognizeResponseSchema.parse({ ...base, outcome: 'CHALLENGE_PENDING', participant, challenge: thuThach }),
    ).toThrow();
  });

  it('ban ghi di kem: chan ban ghi cua NGUOI KHAC voi danh tinh vua nhan', () => {
    expect(() =>
      recognizeResponseSchema.parse({
        ...base,
        outcome: 'ACCEPTED',
        participant,
        record: { ...record, participantId: 'u-sv-nguoi-khac' },
      }),
    ).toThrow();
  });
});

describe('BR-17 — check-in thu cong bat buoc chon nguyen nhan', () => {
  const base = {
    id: 'a1',
    sessionId: 's1',
    participantId: 'u-kh-001',
    fullName: 'Lê Văn Khách',
    organization: 'Trường Đại học Giả lập',
    // Khach ngoai truong khong co MSSV.
    studentCode: null,
    status: 'PRESENT',
    reasonNote: 'Camera hội trường bị hỏng giữa sự kiện',
    livenessPassed: null,
    recordedAt: '2026-09-19T07:05:00+07:00',
    hasCorrections: false,
    identityVerified: false,
  };

  it('BR-17: chan nguon MANUAL ma manualReason = null', () => {
    expect(() =>
      attendanceRecordSchema.parse({ ...base, source: 'MANUAL', manualReason: null, similarityScore: null }),
    ).toThrow();
  });

  it('BR-17: cho qua nguon MANUAL co manualReason (ca khi khong co MSSV)', () => {
    expect(() =>
      attendanceRecordSchema.parse({ ...base, source: 'MANUAL', manualReason: 'CAMERA_ERROR', similarityScore: null }),
    ).not.toThrow();
  });

  it('BR-20: chan nguon MANUAL ma van co similarityScore (diem tuong dong phai null)', () => {
    expect(() =>
      attendanceRecordSchema.parse({ ...base, source: 'MANUAL', manualReason: 'CAMERA_ERROR', similarityScore: 0.9 }),
    ).toThrow();
  });
});

describe('MH-21 — rang buoc thoi gian cua form su kien', () => {
  const base = {
    name: 'Hội thảo Kiến trúc xanh',
    description: '',
    startsAt: '2026-10-10T08:00:00+07:00',
    endsAt: '2026-10-10T11:00:00+07:00',
    venueName: 'Hội trường A',
    venueType: 'INDOOR',
    capacity: null,
    registrationDeadline: '2026-10-10T08:00:00+07:00',
    audience: 'PUBLIC',
    hasGifts: false,
    giftQuantity: null,
    minPresencePercent: null,
    registrationForm: null,
  };

  it('cho qua su kien hop le (so cho null = khong gioi han)', () => {
    expect(eventFormSchema.safeParse(base).success).toBe(true);
  });

  it('chan gio ket thuc khong sau gio bat dau', () => {
    const r = eventFormSchema.safeParse({ ...base, endsAt: base.startsAt });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['endsAt']);
  });

  it('chan han dang ky sau gio ket thuc', () => {
    const r = eventFormSchema.safeParse({ ...base, registrationDeadline: '2026-10-10T11:01:00+07:00' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['registrationDeadline']);
  });

  it('cho qua han dang ky dung bang gio ket thuc (bien dong)', () => {
    expect(eventFormSchema.safeParse({ ...base, registrationDeadline: base.endsAt }).success).toBe(true);
  });

  it('so nguoi: chua chon (NaN, form moi) -> loi bao chon; so hop le va tran -> qua', () => {
    const chuaChon = eventFormSchema.safeParse({ ...base, capacity: Number.NaN });
    expect(chuaChon.success).toBe(false);
    expect(chuaChon.error?.issues[0]?.path).toEqual(['capacity']);
    expect(chuaChon.error?.issues[0]?.message).toBe('Nhập số người tối đa hoặc chọn "Không giới hạn"');
    expect(eventFormSchema.safeParse({ ...base, capacity: 1 }).success).toBe(true);
    expect(eventFormSchema.safeParse({ ...base, capacity: EVENT_CAPACITY_MAX }).success).toBe(true);
  });

  it('so nguoi: 0, am, so le, qua tran -> chan (qua tran o CSDL la loi 500)', () => {
    for (const sai of [0, -5, 2.5, EVENT_CAPACITY_MAX + 1]) {
      const r = eventFormSchema.safeParse({ ...base, capacity: sai });
      expect(r.success, `capacity=${sai}`).toBe(false);
      expect(r.error?.issues[0]?.path).toEqual(['capacity']);
    }
  });
});

describe('NFR-01 — phan loai nguyen nhan check-in thu cong', () => {
  it('MANUAL_REASON co dung 6 gia tri da chot (NOT_ENROLLED -> NO_FACE_PROFILE, 01/10/2026)', () => {
    expect(Object.keys(MANUAL_REASON)).toEqual([
      'RECOGNITION_FAILED',
      'LIVENESS_FAILED',
      'CAMERA_ERROR',
      'NO_FACE_PROFILE',
      'PROFILE_DISABLED',
      'MANUAL_CHOICE',
    ]);
  });
});
