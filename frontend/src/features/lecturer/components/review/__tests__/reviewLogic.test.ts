import { describe, expect, it } from 'vitest';
import type { AttendanceChange, AttendanceRecord } from '@/shared/schemas';
import {
  CORRECTION_PROMPT,
  buildAttendancePatch,
  correctionPrompt,
  defaultConfirmRows,
  formatChangeValue,
  groupChanges,
  normalizeDraft,
  prefillAbsentPeriods,
  summarize,
  totalAbsentPeriods,
} from '../reviewLogic';

/**
 * Phu: dien san so tiet vang, tom tat, diff khi sua, doc gia tri lich su.
 * KHONG phu: cach ve bang / modal — phan do xem anh chup Playwright.
 */
const banGhi = (them: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  id: 'att-1',
  sessionId: 'ses-1',
  studentId: 'st-1',
  studentCode: '2100000001',
  fullName: 'Nguyễn Văn A',
  status: 'ABSENT',
  source: null,
  manualReason: null,
  reasonNote: null,
  absentPeriods: 0,
  excused: false,
  similarityScore: null,
  livenessPassed: null,
  recordedAt: null,
  hasCorrections: false,
  presenceMinutes: null,
  ...them,
});

describe('S-25 — dien san so tiet vang (BR-08)', () => {
  it('vang -> du so tiet, co mat -> 0', () => {
    expect(prefillAbsentPeriods('ABSENT', 4)).toBe(4);
    expect(prefillAbsentPeriods('PRESENT', 4)).toBe(0);
  });

  it('KHONG quy doi tu thoi luong co mat: co mat 10 phut van dien 0', () => {
    const rows = defaultConfirmRows([banGhi({ status: 'PRESENT', source: 'FACE', presenceMinutes: 10 })], 3);
    expect(rows[0]!.absentPeriods).toBe(0);
  });

  it('moi SV mot dong, dung thu tu, co phep mac dinh false', () => {
    const rows = defaultConfirmRows(
      [banGhi({ studentId: 'a' }), banGhi({ studentId: 'b', status: 'PRESENT', source: 'FACE' })],
      3,
    );
    expect(rows).toEqual([
      { studentId: 'a', absentPeriods: 3, excused: false },
      { studentId: 'b', absentPeriods: 0, excused: false },
    ]);
    expect(totalAbsentPeriods(rows)).toBe(3);
  });
});

describe('S-25 — tom tat', () => {
  it('tach Khuon mat / Thu cong trong so co mat', () => {
    const s = summarize([
      banGhi({ status: 'PRESENT', source: 'FACE' }),
      banGhi({ status: 'PRESENT', source: 'MANUAL', manualReason: 'MANUAL_CHOICE' }),
      banGhi(),
    ]);
    expect(s).toEqual({ total: 3, present: 2, absent: 1, byFace: 1, byManual: 1 });
  });

  it('co mat -> vang (GV sua) van giu nguon nhung KHONG dem vao co mat', () => {
    expect(summarize([banGhi({ status: 'ABSENT', source: 'FACE' })]).byFace).toBe(0);
  });
});

describe('S-25 — sua sau xac nhan (BR-07)', () => {
  const goc = banGhi({ absentPeriods: 3 });

  it('khong doi gi -> null (nut Luu khoa)', () => {
    expect(buildAttendancePatch(goc, { status: 'ABSENT', absentPeriods: 3, excused: false }, 'Lý do dài')).toBeNull();
  });

  it('chi gui truong da doi, kem ly do', () => {
    expect(buildAttendancePatch(goc, { status: 'ABSENT', absentPeriods: 3, excused: true }, 'Có giấy phép')).toEqual({
      excused: true,
      reason: 'Có giấy phép',
    });
    expect(
      buildAttendancePatch(goc, { status: 'PRESENT', absentPeriods: 0, excused: false }, 'Có mặt thật', 'CAMERA_ERROR'),
    ).toEqual({
      status: 'PRESENT',
      absentPeriods: 0,
      manualReason: 'CAMERA_ERROR',
      reason: 'Có mặt thật',
    });
  });

  it('A.14: Vang -> Co mat, chua co nguon: THIEU nguyen nhan -> null, KHONG tu gan MANUAL_CHOICE', () => {
    const nhap = { status: 'PRESENT', absentPeriods: 0, excused: false } as const;
    expect(correctionPrompt(goc, nhap)).toBe(CORRECTION_PROMPT.MANUAL_REASON);
    expect(buildAttendancePatch(goc, nhap, 'Có mặt thật')).toBeNull();
    expect(buildAttendancePatch(goc, nhap, 'Có mặt thật', 'KHONG_CO')).toBeNull();
  });

  it('A.14: Co mat (FACE) -> Vang: hoi "Vi sao sua?", gui faceCorrectionKind', () => {
    const mat = banGhi({ status: 'PRESENT', source: 'FACE', similarityScore: 0.9 });
    const nhap = { status: 'ABSENT', absentPeriods: 4, excused: false } as const;
    expect(correctionPrompt(mat, nhap)).toBe(CORRECTION_PROMPT.FACE_CORRECTION);
    expect(buildAttendancePatch(mat, nhap, 'Nhận nhầm người')).toBeNull();
    expect(buildAttendancePatch(mat, nhap, 'Nhận nhầm người', 'MISIDENTIFIED')).toEqual({
      status: 'ABSENT',
      absentPeriods: 4,
      faceCorrectionKind: 'MISIDENTIFIED',
      reason: 'Nhận nhầm người',
    });
  });

  it('A.14: cac ca khac KHONG hoi gi them', () => {
    const thuCong = banGhi({ status: 'PRESENT', source: 'MANUAL', manualReason: 'CAMERA_ERROR' });
    expect(correctionPrompt(thuCong, { status: 'ABSENT', absentPeriods: 4, excused: false })).toBeNull();
    // Vang nhung da co nguon FACE (lan sua truoc) -> Co mat: khong hoi nguyen nhan thu cong.
    const vangCoNguon = banGhi({ status: 'ABSENT', source: 'FACE' });
    expect(correctionPrompt(vangCoNguon, { status: 'PRESENT', absentPeriods: 0, excused: false })).toBeNull();
    // Chi doi so tiet.
    expect(correctionPrompt(goc, { status: 'ABSENT', absentPeriods: 2, excused: false })).toBeNull();
  });

  it('0 tiet vang thi bo co phep', () => {
    expect(normalizeDraft({ status: 'PRESENT', absentPeriods: 0, excused: true }).excused).toBe(false);
    expect(normalizeDraft({ status: 'ABSENT', absentPeriods: 2, excused: true }).excused).toBe(true);
  });
});

describe('S-25 — doc gia tri lich su', () => {
  it.each([
    ['status', 'ABSENT', 'Vắng'],
    ['status', 'PRESENT', 'Có mặt'],
    ['source', 'MANUAL', 'Thủ công'],
    ['source', 'FACE', 'Khuôn mặt'],
    ['source', null, 'Chưa điểm danh'],
    ['excused', 'true', 'Có'],
    ['excused', 'false', 'Không'],
    ['absentPeriods', '3', '3'],
    ['manualReason', 'CAMERA_ERROR', 'Lỗi camera'],
  ] as const)('%s = %s -> %s', (field, value, chu) => {
    expect(formatChangeValue(field, value)).toBe(chu);
  });
});

describe('S-25 — gom lich su theo lan sua', () => {
  const dong = (id: string, field: string, changedAt: string, reason: string): AttendanceChange => ({
    id,
    recordId: 'att-1',
    field,
    oldValue: null,
    newValue: 'x',
    reason,
    faceCorrectionKind: null,
    changedByName: 'GV A',
    changedAt,
  });

  it('cung luc + cung ly do = mot lan sua; moi nhat len dau', () => {
    const g = groupChanges([
      dong('c1', 'status', '2026-09-24T01:00:00+00:00', 'Lần một'),
      dong('c2', 'source', '2026-09-24T01:00:00+00:00', 'Lần một'),
      dong('c3', 'excused', '2026-09-24T02:00:00+00:00', 'Lần hai'),
    ]);
    expect(g.map((x) => x.changes.map((c) => c.id))).toEqual([['c3'], ['c1', 'c2']]);
  });

  it('loai sua khuon mat noi len muc cua ca lan sua', () => {
    const g = groupChanges([
      { ...dong('c1', 'status', '2026-09-24T01:00:00+00:00', 'A'), faceCorrectionKind: 'MISIDENTIFIED' },
      dong('c2', 'absentPeriods', '2026-09-24T01:00:00+00:00', 'A'),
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
