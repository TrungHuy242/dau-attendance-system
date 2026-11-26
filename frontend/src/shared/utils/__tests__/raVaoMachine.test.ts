import { describe, expect, it } from 'vitest';
import { EMPTY_PRESENCE, type AttendanceRecord, type RecognizeResponse } from '@/shared/schemas';
import {
  FEEDBACK_HOLD_MS,
  PHASE,
  SUCCESS_KIND,
  SUCCESS_LOCK_MS,
  canSendFrame,
  createInitialState,
  nextRequest,
  recognitionReducer as r,
  type MachineEvent,
  type MachineState,
} from '../recognitionMachine';

/**
 * Ra / vao (docs/09) tren may trang thai MH-23.
 * Phu: huong tram + gui `direction`, doi huong giua chung, ba luot thanh cong (vao / ra / vao lai),
 * hai phan hoi trung tinh cua tram RA, phan hoi ve muon khi dang tam dung.
 * KHONG phu: vong gui khung that (recognitionClient) va may chu — xem e2e + pytest test_ra_vao.
 */
const T0 = 2_000_000;
const SV = { id: 'u-sv-002', fullName: 'Trần Thị Mai', organization: 'Khoa Xây dựng' };

const banGhi = (them: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  id: 'att-1',
  sessionId: 'ses-1',
  participantId: SV.id,
  fullName: SV.fullName,
  organization: SV.organization,
  studentCode: null,
  status: 'PRESENT',
  source: 'FACE',
  manualReason: null,
  reasonNote: null,
  similarityScore: 0.9,
  livenessPassed: true,
  recordedAt: '2026-12-07T01:00:00+00:00',
  hasCorrections: false,
  identityVerified: false,
  ...EMPTY_PRESENCE,
  ...them,
});

function phanHoi(outcome: RecognizeResponse['outcome'], them: Partial<RecognizeResponse> = {}): RecognizeResponse {
  return {
    outcome,
    participant: null,
    similarityScore: null,
    livenessPassed: null,
    latencyMs: 10,
    message: 'x',
    record: null,
    challenge: null,
    verificationId: null,
    ...them,
  };
}

const chay = (s: MachineState, ...events: MachineEvent[]) => events.reduce(r, s);
const dangQuet = (s = createInitialState()) => chay(s, { type: 'RESUME', at: T0 });
const guiVaNhan = (s: MachineState, res: RecognizeResponse, at = T0) =>
  chay(s, { type: 'FRAME_SENT', at }, { type: 'RESPONSE', response: res, at: at + 150 });
const doiHuong = (s: MachineState, direction: 'IN' | 'OUT', at = T0) => r(s, { type: 'SET_DIRECTION', direction, at });

const thuThach = phanHoi('CHALLENGE_PENDING', {
  challenge: {
    challengeId: 'ch-ra',
    type: 'BLINK',
    expiresAt: new Date(T0 + 5000).toISOString(),
    candidate: { fullName: SV.fullName, organization: SV.organization },
  },
});

describe('Huong tram va than request', () => {
  it('mac dinh la VAO va KHONG gui direction — than request cua man cu / MH-31 giu nguyen', () => {
    const s = dangQuet();
    expect(s.direction).toBe('IN');
    expect(nextRequest(s)).toEqual({});
  });

  it('tram RA gui direction=OUT ca o pha 1 lan pha 2', () => {
    const s = dangQuet(createInitialState('OUT'));
    expect(nextRequest(s)).toEqual({ direction: 'OUT' });
    const trong = guiVaNhan(s, thuThach);
    expect(trong.phase).toBe(PHASE.CHALLENGE);
    expect(nextRequest(trong)).toEqual({ challengeId: 'ch-ra', direction: 'OUT' });
  });

  it('doi huong giua thu thach: bo thu thach, quet lai voi huong moi', () => {
    const trong = guiVaNhan(dangQuet(), thuThach);
    const sau = doiHuong(trong, 'OUT');
    expect(sau.phase).toBe(PHASE.SCANNING);
    expect(sau.challenge).toBeNull();
    expect(sau.direction).toBe('OUT');
  });

  it('doi huong khi dang tam dung: van tam dung', () => {
    const s = doiHuong(createInitialState(), 'OUT');
    expect(s.phase).toBe(PHASE.PAUSED);
    expect(s.direction).toBe('OUT');
  });

  it('doi huong trong luc khoa 3 giay: bo khoa, duoc gui khung ngay', () => {
    const thanhCong = guiVaNhan(dangQuet(), phanHoi('ACCEPTED', { participant: SV, record: banGhi({ inside: true }) }));
    expect(thanhCong.phase).toBe(PHASE.SUCCESS);
    const sau = doiHuong(thanhCong, 'OUT', T0 + 1000);
    expect(sau.phase).toBe(PHASE.SCANNING);
    expect(canSendFrame(sau, T0 + 1000)).toBe(true);
  });

  it('chon lai dung huong dang co: khong doi gi', () => {
    const s = dangQuet();
    expect(doiHuong(s, 'IN')).toBe(s);
  });

  it('phien da khoa: khong doi huong duoc nua', () => {
    const khoa = r(dangQuet(), { type: 'SESSION_CLOSED', at: T0 });
    expect(doiHuong(khoa, 'OUT').direction).toBe('IN');
  });
});

describe('Ba luot thanh cong — khoa 3 giay + 5 luot gan nhat', () => {
  it.each([
    ['ACCEPTED', SUCCESS_KIND.IN],
    ['CHECKED_OUT', SUCCESS_KIND.OUT],
    ['REENTERED', SUCCESS_KIND.REENTER],
  ] as const)('%s -> SUCCESS kind=%s, vao dau danh sach gan nhat', (outcome, kind) => {
    const s = guiVaNhan(dangQuet(), phanHoi(outcome, { participant: SV, record: banGhi() }));
    expect(s.phase).toBe(PHASE.SUCCESS);
    expect(s.success).toMatchObject({ fullName: SV.fullName, organization: SV.organization, kind });
    expect(s.success?.until).toBe(T0 + 150 + SUCCESS_LOCK_MS);
    expect(s.recent[0]).toMatchObject({ fullName: SV.fullName, kind });
    expect(canSendFrame(s, T0 + 1000)).toBe(false);
  });

  it('phan hoi CHECKED_OUT ve muon khi dang tam dung: vao danh sach, khong doi pha', () => {
    const dung = chay(dangQuet(), { type: 'FRAME_SENT', at: T0 }, { type: 'PAUSE', reason: 'USER', at: T0 + 50 });
    const s = r(dung, { type: 'RESPONSE', response: phanHoi('CHECKED_OUT', { participant: SV, record: banGhi() }), at: T0 + 200 });
    expect(s.phase).toBe(PHASE.PAUSED);
    expect(s.recent[0]).toMatchObject({ kind: SUCCESS_KIND.OUT });
    expect(s.inFlight).toBe(false);
  });
});

describe('Hai phan hoi trung tinh cua tram RA', () => {
  it('ALREADY_CHECKED_OUT: giu 2,5 giay, kem ho ten + gio ra cuoi, KHONG vao danh sach gan nhat', () => {
    const s = guiVaNhan(
      dangQuet(createInitialState('OUT')),
      phanHoi('ALREADY_CHECKED_OUT', { participant: SV, record: banGhi({ inside: false, lastOutAt: '2026-12-07T02:30:00+00:00' }) }),
    );
    expect(s.phase).toBe(PHASE.FEEDBACK);
    expect(s.feedback).toMatchObject({
      outcome: 'ALREADY_CHECKED_OUT',
      fullName: SV.fullName,
      recordedAt: '2026-12-07T02:30:00+00:00',
      until: T0 + 150 + FEEDBACK_HOLD_MS.ALREADY_CHECKED_OUT,
    });
    expect(s.recent).toEqual([]);
  });

  it('NOT_CHECKED_IN: khong kem danh tinh, van gui khung tiep (khong khoa)', () => {
    const s = guiVaNhan(dangQuet(createInitialState('OUT')), phanHoi('NOT_CHECKED_IN'));
    expect(s.feedback).toMatchObject({ outcome: 'NOT_CHECKED_IN', fullName: null, recordedAt: null });
    expect(canSendFrame(s, T0 + 600)).toBe(true);
    expect(s.recent).toEqual([]);
  });
});
