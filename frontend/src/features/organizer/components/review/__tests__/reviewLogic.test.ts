import { describe, expect, it } from 'vitest';
import type { AttendanceChange, AttendanceRecord } from '@/shared/schemas';
import {
  CORRECTION_PROMPT,
  buildAttendancePatch,
  correctionPrompt,
  formatChangeValue,
  groupChanges,
  summarize,
  locKetQua,
  REVIEW_FILTER,
} from '../reviewLogic';
import { EMPTY_PRESENCE } from '@/shared/schemas';

/**
 * Phu: tom tat, diff khi sua, doc gia tri lich su, gom lich su.
 * KHONG phu: cach ve bang / modal — phan do xem anh chup Playwright.
 */
const banGhi = (them: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  id: 'att-1',
  sessionId: 'ses-1',
  participantId: 'u-sv-001',
  studentCode: '2100000001',
  fullName: 'Nguyễn Văn A',
  organization: 'Khoa Kiến trúc',
  status: 'ABSENT',
  source: null,
  manualReason: null,
  reasonNote: null,
  similarityScore: null,
  livenessPassed: null,
  recordedAt: null,
  hasCorrections: false,
  identityVerified: false,
  ...EMPTY_PRESENCE,
  ...them,
});

describe('MH-24 — tom tat', () => {
  it('tach Khuon mat / Thu cong trong so co mat', () => {
    const s = summarize([
      banGhi({ status: 'PRESENT', source: 'FACE' }),
      banGhi({ status: 'PRESENT', source: 'MANUAL', manualReason: 'MANUAL_CHOICE' }),
      banGhi(),
    ]);
    expect(s).toEqual({ total: 3, present: 2, absent: 1, byFace: 1, byManual: 1 });
  });

  it('co mat -> vang (nguoi quan ly sua) van giu nguon nhung KHONG dem vao co mat', () => {
    expect(summarize([banGhi({ status: 'ABSENT', source: 'FACE' })]).byFace).toBe(0);
  });
});

describe('MH-24 — sua sau xac nhan (BR-19)', () => {
  const goc = banGhi();

  it('khong doi gi -> null (nut Luu khoa)', () => {
    expect(buildAttendancePatch(goc, { status: 'ABSENT' }, 'Lý do dài')).toBeNull();
  });

  it('chi gui truong da doi, kem ly do', () => {
    expect(buildAttendancePatch(goc, { status: 'PRESENT' }, 'Có mặt thật', 'CAMERA_ERROR')).toEqual({
      status: 'PRESENT',
      manualReason: 'CAMERA_ERROR',
      reason: 'Có mặt thật',
    });
  });

  it('BR-19: Vang -> Co mat, chua co nguon: THIEU nguyen nhan -> null, KHONG tu gan MANUAL_CHOICE', () => {
    const nhap = { status: 'PRESENT' } as const;
    expect(correctionPrompt(goc, nhap)).toBe(CORRECTION_PROMPT.MANUAL_REASON);
    expect(buildAttendancePatch(goc, nhap, 'Có mặt thật')).toBeNull();
    expect(buildAttendancePatch(goc, nhap, 'Có mặt thật', 'KHONG_CO')).toBeNull();
  });

  it('BR-19: Co mat (FACE) -> Vang: hoi "Vi sao sua?", gui faceCorrectionKind', () => {
    const mat = banGhi({ status: 'PRESENT', source: 'FACE', similarityScore: 0.9 });
    const nhap = { status: 'ABSENT' } as const;
    expect(correctionPrompt(mat, nhap)).toBe(CORRECTION_PROMPT.FACE_CORRECTION);
    expect(buildAttendancePatch(mat, nhap, 'Nhận nhầm người')).toBeNull();
    expect(buildAttendancePatch(mat, nhap, 'Nhận nhầm người', 'MISIDENTIFIED')).toEqual({
      status: 'ABSENT',
      faceCorrectionKind: 'MISIDENTIFIED',
      reason: 'Nhận nhầm người',
    });
  });

  it('BR-19: cac ca khac KHONG hoi gi them', () => {
    const thuCong = banGhi({ status: 'PRESENT', source: 'MANUAL', manualReason: 'CAMERA_ERROR' });
    expect(correctionPrompt(thuCong, { status: 'ABSENT' })).toBeNull();
    // Vang nhung da co nguon FACE (lan sua truoc) -> Co mat: khong hoi nguyen nhan thu cong.
    const vangCoNguon = banGhi({ status: 'ABSENT', source: 'FACE' });
    expect(correctionPrompt(vangCoNguon, { status: 'PRESENT' })).toBeNull();
    // Khong doi trang thai.
    expect(correctionPrompt(goc, { status: 'ABSENT' })).toBeNull();
  });
});

describe('MH-24 — doc gia tri lich su', () => {
  it.each([
    ['status', 'ABSENT', 'Vắng'],
    ['status', 'PRESENT', 'Có mặt'],
    ['source', 'MANUAL', 'Thủ công'],
    ['source', 'FACE', 'Khuôn mặt'],
    ['source', null, 'Chưa check-in'],
    ['truongLa', '3', '3'],
    ['manualReason', 'CAMERA_ERROR', 'Lỗi camera'],
  ] as const)('%s = %s -> %s', (field, value, chu) => {
    expect(formatChangeValue(field, value)).toBe(chu);
  });
});

describe('MH-24 — gom lich su theo lan sua', () => {
  const dong = (id: string, field: string, changedAt: string, reason: string): AttendanceChange => ({
    id,
    recordId: 'att-1',
    field,
    oldValue: null,
    newValue: 'x',
    reason,
    faceCorrectionKind: null,
    changedByName: 'Người quản lý A',
    changedAt,
  });

  it('cung luc + cung ly do = mot lan sua; moi nhat len dau', () => {
    const g = groupChanges([
      dong('c1', 'status', '2026-09-24T01:00:00+00:00', 'Lần một'),
      dong('c2', 'source', '2026-09-24T01:00:00+00:00', 'Lần một'),
      dong('c3', 'status', '2026-09-24T02:00:00+00:00', 'Lần hai'),
    ]);
    expect(g.map((x) => x.changes.map((c) => c.id))).toEqual([['c3'], ['c1', 'c2']]);
  });

  it('loai sua khuon mat noi len muc cua ca lan sua', () => {
    const g = groupChanges([
      { ...dong('c1', 'status', '2026-09-24T01:00:00+00:00', 'A'), faceCorrectionKind: 'MISIDENTIFIED' },
      dong('c2', 'source', '2026-09-24T01:00:00+00:00', 'A'),
    ]);
    expect(g[0]!.faceCorrectionKind).toBe('MISIDENTIFIED');
  });

  it('cung luc nhung KHAC ly do thi tach', () => {
    const g = groupChanges([
      dong('c1', 'status', '2026-09-24T01:00:00+00:00', 'A'),
      dong('c2', 'status', '2026-09-24T01:00:00+00:00', 'B'),
    ]);
    expect(g).toHaveLength(2);
  });
});

describe('MH-24 — loc bang ket qua (ra soat 24/11/2026)', () => {
  const ds = [
    banGhi({ id: 'a', fullName: 'Nguyễn Văn An', studentCode: '2100000001', status: 'PRESENT', source: 'FACE' }),
    banGhi({ id: 'b', fullName: 'Trần Thị Bình', studentCode: '2100000002', status: 'PRESENT', source: 'MANUAL', manualReason: 'MANUAL_CHOICE' }),
    banGhi({ id: 'c', fullName: 'Đỗ Cường', studentCode: null, status: 'ABSENT', source: null }),
  ];
  const ids = (r: AttendanceRecord[]) => r.map((x) => x.id);

  it('nut loc nhanh: tat ca / co mat / vang / thu cong', () => {
    expect(ids(locKetQua(ds, REVIEW_FILTER.ALL, ''))).toEqual(['a', 'b', 'c']);
    expect(ids(locKetQua(ds, REVIEW_FILTER.PRESENT, ''))).toEqual(['a', 'b']);
    expect(ids(locKetQua(ds, REVIEW_FILTER.ABSENT, ''))).toEqual(['c']);
    expect(ids(locKetQua(ds, REVIEW_FILTER.MANUAL, ''))).toEqual(['b']);
  });

  it('tim khong dau van ra ten co dau, ke ca chu "đ"', () => {
    expect(ids(locKetQua(ds, REVIEW_FILTER.ALL, 'nguyen'))).toEqual(['a']);
    expect(ids(locKetQua(ds, REVIEW_FILTER.ALL, 'do cuong'))).toEqual(['c']);
    expect(ids(locKetQua(ds, REVIEW_FILTER.ALL, '  BÌNH '))).toEqual(['b']);
  });

  it('tim theo MSSV; khach khong co MSSV khong lam hong', () => {
    expect(ids(locKetQua(ds, REVIEW_FILTER.ALL, '0002'))).toEqual(['b']);
    expect(ids(locKetQua(ds, REVIEW_FILTER.ABSENT, '2100'))).toEqual([]);
  });
});
