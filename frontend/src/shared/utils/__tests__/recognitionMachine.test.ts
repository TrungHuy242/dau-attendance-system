import { describe, expect, it } from 'vitest';
import type { RecognizeResponse } from '@/shared/schemas';
import {
  CHALLENGE_GRACE_MS,
  FEEDBACK_HOLD_MS,
  MIN_FRAME_INTERVAL_MS,
  PAUSE_REASON,
  PHASE,
  RECENT_LIMIT,
  SUCCESS_LOCK_MS,
  backoffMs,
  canSendFrame,
  isConnectionLost,
  createInitialState,
  nextRequest,
  recognitionReducer as r,
  type MachineEvent,
  type MachineState,
} from '../recognitionMachine';

// ---------- Du lieu mau ----------
const T0 = 1_000_000;
const SV = { id: 'u-sv-001', fullName: 'Nguyễn Tuấn Kiệt', organization: 'Khoa Kiến trúc' };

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

const thuThach = (id = 'ch-1', hetHanSau = 5000): RecognizeResponse =>
  phanHoi('CHALLENGE_PENDING', {
    challenge: {
      challengeId: id,
      type: 'BLINK',
      expiresAt: new Date(T0 + hetHanSau).toISOString(),
      candidate: { fullName: SV.fullName, organization: 'Khoa Kiến trúc' },
    },
  });

const daGhiNhan = (sv = SV) => phanHoi('ACCEPTED', { participant: sv, livenessPassed: true });

/** Chay mot chuoi su kien tu trang thai `s`. */
const chay = (s: MachineState, ...events: MachineEvent[]) => events.reduce(r, s);

/** Trang thai dang quet, chua gui khung nao. */
const dangQuet = () => chay(createInitialState(), { type: 'RESUME', at: T0 });

/** Gui mot khung roi nhan phan hoi. */
const guiVaNhan = (s: MachineState, res: RecognizeResponse, at: number) =>
  chay(s, { type: 'FRAME_SENT', at }, { type: 'RESPONSE', response: res, at: at + 150 });

const dangThuThach = () => guiVaNhan(dangQuet(), thuThach(), T0);

// =====================================================================

describe('May trang thai MH-23 — cac canh chuyen', () => {
  it('khoi dau o PAUSED (INITIAL); mo man hinh / Tiep tuc -> SCANNING', () => {
    const s = createInitialState();
    expect(s.phase).toBe(PHASE.PAUSED);
    expect(s.pauseReason).toBe(PAUSE_REASON.INITIAL);
    expect(r(s, { type: 'RESUME', at: T0 }).phase).toBe(PHASE.SCANNING);
  });

  it('SCANNING --frame gui di--> SCANNING (dang cho, inFlight)', () => {
    const s = r(dangQuet(), { type: 'FRAME_SENT', at: T0 });
    expect(s.phase).toBe(PHASE.SCANNING);
    expect(s.inFlight).toBe(true);
  });

  it('SCANNING --CHALLENGE_PENDING--> CHALLENGE, mang du challengeId, loai, han, ten ung vien', () => {
    const s = dangThuThach();
    expect(s.phase).toBe(PHASE.CHALLENGE);
    expect(s.challenge).toMatchObject({
      challengeId: 'ch-1',
      type: 'BLINK',
      deadline: T0 + 5000,
      fullName: SV.fullName,
      organization: 'Khoa Kiến trúc',
    });
  });

  it('CHALLENGE: khung ke tiep GUI KEM challengeId; SCANNING thi khong', () => {
    expect(nextRequest(dangThuThach())).toEqual({ challengeId: 'ch-1' });
    expect(nextRequest(dangQuet())).toEqual({});
  });

  it('CHALLENGE --CHALLENGE_PENDING cung ma (chua chop mat)--> van CHALLENGE', () => {
    const s = guiVaNhan(dangThuThach(), thuThach('ch-1'), T0 + 500);
    expect(s.phase).toBe(PHASE.CHALLENGE);
    expect(s.challenge?.challengeId).toBe('ch-1');
  });

  it('CHALLENGE --ACCEPTED--> SUCCESS, ten + don vi (khong MSSV — BR-16)', () => {
    const s = guiVaNhan(dangThuThach(), daGhiNhan(), T0 + 500);
    expect(s.phase).toBe(PHASE.SUCCESS);
    expect(s.success).toMatchObject({ fullName: SV.fullName, organization: 'Khoa Kiến trúc' });
    expect(s.challenge).toBeNull();
  });

  it('CHALLENGE --LIVENESS_FAILED--> FEEDBACK, bo thu thach', () => {
    const s = guiVaNhan(dangThuThach(), phanHoi('LIVENESS_FAILED'), T0 + 500);
    expect(s.phase).toBe(PHASE.FEEDBACK);
    expect(s.feedback?.outcome).toBe('LIVENESS_FAILED');
    expect(s.challenge).toBeNull();
  });

  /**
   * Ca DOI NGUOI giua thu thach: may chu tra LIVENESS_FAILED (BR-13).
   * Client phai bo thu thach cu — gui tiep ma cu la gui thay cho mot nguoi khong
   * con dung do.
   */
  it('DOI NGUOI giua thu thach -> FEEDBACK, khung sau KHONG con mang challengeId cu', () => {
    const s = guiVaNhan(dangThuThach(), phanHoi('LIVENESS_FAILED', { livenessPassed: false }), T0 + 500);
    expect(s.phase).toBe(PHASE.FEEDBACK);
    expect(nextRequest(s)).toEqual({});
  });

  it('CHALLENGE --het gio (client, qua han + do lech)--> FEEDBACK LIVENESS_FAILED', () => {
    const s = dangThuThach();
    expect(r(s, { type: 'TICK', at: T0 + 5000 + CHALLENGE_GRACE_MS - 1 }).phase).toBe(PHASE.CHALLENGE);
    const het = r(s, { type: 'TICK', at: T0 + 5000 + CHALLENGE_GRACE_MS });
    expect(het.phase).toBe(PHASE.FEEDBACK);
    expect(het.feedback?.outcome).toBe('LIVENESS_FAILED');
  });

  it.each(['NO_FACE', 'MULTIPLE_FACES', 'LOW_CONFIDENCE', 'ALREADY_RECORDED'] as const)(
    'SCANNING --%s--> FEEDBACK',
    (outcome) => {
      const res =
        outcome === 'ALREADY_RECORDED'
          ? phanHoi(outcome, { participant: SV, record: null })
          : phanHoi(outcome);
      const s = guiVaNhan(dangQuet(), res, T0);
      expect(s.phase).toBe(PHASE.FEEDBACK);
      expect(s.feedback?.outcome).toBe(outcome);
    },
  );

  it('FEEDBACK --het thoi gian giu--> SCANNING', () => {
    const s = guiVaNhan(dangQuet(), phanHoi('LOW_CONFIDENCE'), T0);
    const giu = FEEDBACK_HOLD_MS.LOW_CONFIDENCE;
    expect(r(s, { type: 'TICK', at: T0 + 150 + giu - 1 }).phase).toBe(PHASE.FEEDBACK);
    expect(r(s, { type: 'TICK', at: T0 + 150 + giu }).phase).toBe(PHASE.SCANNING);
  });

  it('NO_FACE khong giu banner (giu 0ms) — khong ai dung truoc may la binh thuong', () => {
    expect(FEEDBACK_HOLD_MS.NO_FACE).toBe(0);
    const s = guiVaNhan(dangQuet(), phanHoi('NO_FACE'), T0);
    expect(r(s, { type: 'TICK', at: T0 + 150 }).phase).toBe(PHASE.SCANNING);
  });

  it('NO_FACE ngay sau LOW_CONFIDENCE KHONG xoa cau "chua dang ky thi gap ban to chuc" can doc', () => {
    let s = guiVaNhan(dangQuet(), phanHoi('LOW_CONFIDENCE'), T0);
    s = guiVaNhan(s, phanHoi('NO_FACE'), T0 + 500);
    expect(s.feedback?.outcome).toBe('LOW_CONFIDENCE');
  });

  it('SUCCESS --sau dung 3 giay--> SCANNING', () => {
    const s = guiVaNhan(dangThuThach(), daGhiNhan(), T0 + 500);
    const moc = T0 + 650;
    expect(r(s, { type: 'TICK', at: moc + SUCCESS_LOCK_MS - 1 }).phase).toBe(PHASE.SUCCESS);
    expect(r(s, { type: 'TICK', at: moc + SUCCESS_LOCK_MS }).phase).toBe(PHASE.SCANNING);
  });

  it.each([PHASE.SCANNING, PHASE.CHALLENGE, PHASE.FEEDBACK, PHASE.SUCCESS] as const)(
    'bat ky (%s) --nguoi quan ly tam dung / tab an / loi camera--> PAUSED',
    (pha) => {
      const theoPha: Record<string, () => MachineState> = {
        SCANNING: dangQuet,
        CHALLENGE: dangThuThach,
        FEEDBACK: () => guiVaNhan(dangQuet(), phanHoi('LOW_CONFIDENCE'), T0),
        SUCCESS: () => guiVaNhan(dangThuThach(), daGhiNhan(), T0 + 500),
      };
      for (const ly of [PAUSE_REASON.USER, PAUSE_REASON.HIDDEN, PAUSE_REASON.CAMERA]) {
        const s = r(theoPha[pha]!(), { type: 'PAUSE', reason: ly, at: T0 + 9000 });
        expect(s.phase).toBe(PHASE.PAUSED);
        expect(s.pauseReason).toBe(ly);
      }
    },
  );

  it('tab an roi hien lai: KHONG tu chay lai — chi RESUME cua nguoi quan ly moi chay', () => {
    let s = r(dangQuet(), { type: 'PAUSE', reason: PAUSE_REASON.HIDDEN, at: T0 });
    for (let t = 1; t <= 20; t += 1) s = r(s, { type: 'TICK', at: T0 + t * 1000 });
    expect(s.phase).toBe(PHASE.PAUSED);
    expect(r(s, { type: 'RESUME', at: T0 + 30_000 }).phase).toBe(PHASE.SCANNING);
  });

  it.each([PHASE.PAUSED, PHASE.SCANNING, PHASE.CHALLENGE, PHASE.SUCCESS] as const)(
    'bat ky (%s) --buoi khong con OPEN--> LOCKED, va LOCKED la diem cuoi',
    (pha) => {
      const theoPha: Record<string, () => MachineState> = {
        PAUSED: createInitialState,
        SCANNING: dangQuet,
        CHALLENGE: dangThuThach,
        SUCCESS: () => guiVaNhan(dangThuThach(), daGhiNhan(), T0 + 500),
      };
      const s = r(theoPha[pha]!(), { type: 'SESSION_CLOSED', at: T0 + 9000 });
      expect(s.phase).toBe(PHASE.LOCKED);
      expect(chay(s, { type: 'RESUME', at: T0 + 10_000 }, { type: 'TICK', at: T0 + 20_000 }).phase).toBe(PHASE.LOCKED);
      expect(canSendFrame(s, T0 + 20_000)).toBe(false);
    },
  );
});

describe('Vong gui khung — CLAUDE.md muc 7', () => {
  it('MOT request tai mot thoi diem: dang bay thi khong gui them', () => {
    const s = r(dangQuet(), { type: 'FRAME_SENT', at: T0 });
    expect(canSendFrame(s, T0 + 5000)).toBe(false);
  });

  it('khung den luc ban thi BO: FRAME_SENT khi dang bay khong doi trang thai', () => {
    const s = r(dangQuet(), { type: 'FRAME_SENT', at: T0 });
    expect(r(s, { type: 'FRAME_SENT', at: T0 + 400 })).toBe(s);
  });

  it('tran 3 lan/giay: phan hoi ve nhanh van phai cho du khoang cach toi thieu', () => {
    const s = chay(dangQuet(), { type: 'FRAME_SENT', at: T0 }, { type: 'RESPONSE', response: phanHoi('NO_FACE'), at: T0 + 50 }, { type: 'TICK', at: T0 + 50 });
    expect(canSendFrame(s, T0 + MIN_FRAME_INTERVAL_MS - 1)).toBe(false);
    expect(canSendFrame(s, T0 + MIN_FRAME_INTERVAL_MS)).toBe(true);
    expect(MIN_FRAME_INTERVAL_MS).toBeGreaterThanOrEqual(1000 / 3);
  });

  it('request loi cung giai phong vong lap — khong ket vinh vien o inFlight', () => {
    const s = chay(dangQuet(), { type: 'FRAME_SENT', at: T0 }, { type: 'REQUEST_FAILED', at: T0 + 100, reason: 'NETWORK' });
    expect(s.inFlight).toBe(false);
    expect(canSendFrame(s, T0 + 1000)).toBe(true);
  });

  it('tam dung roi tiep tuc NGAY khi request cu con bay: van KHONG gui request thu hai', () => {
    let s = r(dangQuet(), { type: 'FRAME_SENT', at: T0 });
    s = r(s, { type: 'PAUSE', reason: PAUSE_REASON.USER, at: T0 + 50 });
    s = r(s, { type: 'RESUME', at: T0 + 100 });
    expect(s.phase).toBe(PHASE.SCANNING);
    expect(canSendFrame(s, T0 + 5000)).toBe(false);
    // Phan hoi cu ve thi moi duoc gui tiep.
    s = r(s, { type: 'RESPONSE', response: phanHoi('NO_FACE'), at: T0 + 400 });
    expect(canSendFrame(s, T0 + 5000)).toBe(true);
  });

  it('PAUSED khong gui khung nao', () => {
    const s = r(dangQuet(), { type: 'PAUSE', reason: PAUSE_REASON.USER, at: T0 });
    expect(canSendFrame(s, T0 + 60_000)).toBe(false);
  });
});

describe('Khoa 3 giay sau moi lan thanh cong — muc 5 luat 3', () => {
  it('trong SUCCESS KHONG gui khung nao, o bat ky thoi diem nao cua 3 giay', () => {
    const s = guiVaNhan(dangThuThach(), daGhiNhan(), T0 + 500);
    const moc = T0 + 650;
    for (let t = 0; t < SUCCESS_LOCK_MS; t += 100) {
      expect(canSendFrame(r(s, { type: 'TICK', at: moc + t }), moc + t), `t = ${t}ms`).toBe(false);
    }
    expect(r(s, { type: 'FRAME_SENT', at: moc + 1000 }).inFlight).toBe(false);
  });

  it('het 3 giay thi gui lai duoc', () => {
    const s = guiVaNhan(dangThuThach(), daGhiNhan(), T0 + 500);
    const sau = r(s, { type: 'TICK', at: T0 + 650 + SUCCESS_LOCK_MS });
    expect(canSendFrame(sau, T0 + 650 + SUCCESS_LOCK_MS)).toBe(true);
  });

  it('SUCCESS_LOCK_MS dung 3000', () => {
    expect(SUCCESS_LOCK_MS).toBe(3000);
  });
});

describe('5 luot gan nhat — CLAUDE.md muc 8', () => {
  it('giu toi da 5, moi nhat dau tien, ten + don vi', () => {
    let s = dangQuet();
    for (let i = 1; i <= 7; i += 1) {
      const sv = { id: `u-sv-00${i}`, fullName: `SV ${i}`, organization: `Khoa ${i}` };
      s = guiVaNhan(s, thuThach(`ch-${i}`, 60_000), T0 + i * 10_000);
      s = guiVaNhan(s, daGhiNhan(sv), T0 + i * 10_000 + 400);
      s = r(s, { type: 'TICK', at: T0 + i * 10_000 + 5000 });
    }
    expect(s.recent).toHaveLength(RECENT_LIMIT);
    expect(s.recent[0]).toMatchObject({ fullName: 'SV 7', organization: 'Khoa 7' });
    expect(s.recent.map((x) => x.fullName)).toEqual(['SV 7', 'SV 6', 'SV 5', 'SV 4', 'SV 3']);
  });

  it('khong tu mat theo thoi gian', () => {
    let s = guiVaNhan(dangThuThach(), daGhiNhan(), T0 + 500);
    s = r(s, { type: 'TICK', at: T0 + 3_600_000 });
    expect(s.recent).toHaveLength(1);
  });

  it('ACCEPTED ve MUON sau khi da tam dung: van vao danh sach, nhung khong doi pha', () => {
    let s = r(dangThuThach(), { type: 'FRAME_SENT', at: T0 + 400 });
    s = r(s, { type: 'PAUSE', reason: PAUSE_REASON.MANUAL, at: T0 + 450 });
    s = r(s, { type: 'RESPONSE', response: daGhiNhan(), at: T0 + 600 });
    expect(s.phase).toBe(PHASE.PAUSED);
    expect(s.recent[0]?.fullName).toBe(SV.fullName);
  });
});

describe('Mat mang — gian nhip va phuc hoi', () => {
  const loiMang = (s: MachineState, at: number) =>
    chay(s, { type: 'FRAME_SENT', at }, { type: 'REQUEST_FAILED', at: at + 50, reason: 'NETWORK' });

  it('bang gian nhip: duoi 3 lan = 0; roi 1s -> 2s -> 4s -> 8s, tran 8s', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 20].map(backoffMs)).toEqual([0, 0, 1000, 2000, 4000, 8000, 8000, 8000]);
  });

  it('1-2 lan loi: IM LANG — khong bao mat ket noi, van nhip thuong', () => {
    let s = loiMang(dangQuet(), T0);
    s = loiMang(s, T0 + 1000);
    expect(isConnectionLost(s)).toBe(false);
    expect(s.retryAt).toBeNull();
    expect(canSendFrame(s, T0 + 1050 + MIN_FRAME_INTERVAL_MS)).toBe(true);
  });

  it('lan loi thu 3: bao mat ket noi, cho 1 giay moi gui lai', () => {
    let s = dangQuet();
    for (const t of [0, 1000, 2000]) s = loiMang(s, T0 + t);
    const moc = T0 + 2050;
    expect(isConnectionLost(s)).toBe(true);
    expect(canSendFrame(s, moc + 999)).toBe(false);
    expect(canSendFrame(s, moc + 1000)).toBe(true);
  });

  it('cac lan tiep theo gian dan 2s, 4s, 8s va dung o 8s', () => {
    let s = dangQuet();
    let t = T0;
    const cho: number[] = [];
    for (let i = 1; i <= 7; i += 1) {
      s = loiMang(s, t);
      cho.push(s.retryAt === null ? 0 : s.retryAt - (t + 50));
      t = (s.retryAt ?? t + 50) + MIN_FRAME_INTERVAL_MS;
    }
    expect(cho).toEqual([0, 0, 1000, 2000, 4000, 8000, 8000]);
  });

  it('PHUC HOI: mot phan hoi hop le la ve nhip thuong NGAY va tat bao', () => {
    let s = dangQuet();
    for (const t of [0, 1000, 2000, 4000]) s = loiMang(s, T0 + t);
    expect(isConnectionLost(s)).toBe(true);
    s = chay(s, { type: 'FRAME_SENT', at: T0 + 9000 }, { type: 'RESPONSE', response: phanHoi('NO_FACE'), at: T0 + 9100 });
    expect(isConnectionLost(s)).toBe(false);
    expect(s.consecutiveErrors).toBe(0);
    expect(s.retryAt).toBeNull();
    expect(canSendFrame(s, T0 + 9000 + MIN_FRAME_INTERVAL_MS)).toBe(true);
  });

  it('BI TU CHOI (4xx) KHONG phai mat mang: khong dem, khong gian nhip', () => {
    let s = dangQuet();
    for (const t of [0, 1000, 2000, 3000]) {
      s = chay(s, { type: 'FRAME_SENT', at: T0 + t }, { type: 'REQUEST_FAILED', at: T0 + t + 50, reason: 'REJECTED' });
    }
    expect(s.consecutiveErrors).toBe(0);
    expect(isConnectionLost(s)).toBe(false);
  });

  it('bi tu choi giua thu thach: BO thu thach — gui lai dung ma do se bi tu choi mai', () => {
    let s = r(dangThuThach(), { type: 'FRAME_SENT', at: T0 + 500 });
    s = r(s, { type: 'REQUEST_FAILED', at: T0 + 550, reason: 'REJECTED' });
    expect(s.phase).toBe(PHASE.SCANNING);
    expect(nextRequest(s)).toEqual({});
  });

  it('mat mang giua thu thach: GIU thu thach (mang ve kip thi van lam tiep duoc)', () => {
    let s = r(dangThuThach(), { type: 'FRAME_SENT', at: T0 + 500 });
    s = r(s, { type: 'REQUEST_FAILED', at: T0 + 550, reason: 'NETWORK' });
    expect(s.phase).toBe(PHASE.CHALLENGE);
  });
});
