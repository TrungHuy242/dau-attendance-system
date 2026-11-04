import { describe, expect, it } from 'vitest';
import {
  PHASE,
  PAUSE_REASON,
  createInitialState,
  type MachineState,
} from '@/shared/utils/recognitionMachine';
import { bannerView } from '../bannerView';

/**
 * Tung dong cua bang trang thai banner MH-23: dung cau chu, dung tone.
 * Phu: noi dung banner. KHONG phu: cach ve (co chu, mau) — phan do xem anh chup.
 */
const coSo = (): MachineState => ({ ...createInitialState(), phase: PHASE.SCANNING, pauseReason: null });

const phanHoi = (outcome: NonNullable<MachineState['feedback']>['outcome'], them: Partial<NonNullable<MachineState['feedback']>> = {}): MachineState => ({
  ...coSo(),
  phase: PHASE.FEEDBACK,
  feedback: { outcome, until: 0, fullName: null, recordedAt: null, ...them },
});

const thuThach = (type: 'BLINK' | 'TURN_LEFT' | 'TURN_RIGHT'): MachineState => ({
  ...coSo(),
  phase: PHASE.CHALLENGE,
  challenge: { challengeId: 'ch-1', type, deadline: 0, fullName: 'Nguyễn Tuấn Kiệt', organization: 'Khoa Kiến trúc' },
});

describe('Banner MH-23 — bang trang thai', () => {
  it('SCANNING, khong co ai: trung tinh, "Moi ban tiep theo dung vao khung"', () => {
    expect(bannerView(coSo())).toMatchObject({ tone: 'neutral', text: 'Mời bạn tiếp theo đứng vào khung' });
  });

  it('NO_FACE: KHONG la banner loi — cung cau trung tinh nhu dang quet', () => {
    expect(bannerView(phanHoi('NO_FACE'))).toMatchObject({ tone: 'neutral', text: 'Mời bạn tiếp theo đứng vào khung' });
  });

  it('MULTIPLE_FACES: canh bao', () => {
    expect(bannerView(phanHoi('MULTIPLE_FACES'))).toMatchObject({ tone: 'warning', text: 'Mỗi lượt một bạn thôi nhé' });
  });

  it('LOW_CONFIDENCE: canh bao', () => {
    expect(bannerView(phanHoi('LOW_CONFIDENCE'))).toMatchObject({
      tone: 'warning',
      text: 'Chưa nhận ra — nhìn thẳng vào camera; chưa đăng ký thì mời gặp ban tổ chức',
    });
  });

  it('B4: nguoi chua dang ky nhan LOW_CONFIDENCE — canh bao, KHONG co ten ai, khong co ket qua "chua dang ky"', () => {
    const v = bannerView(phanHoi('LOW_CONFIDENCE'));
    expect(v.tone).toBe('warning');
    expect(v.name).toBeNull();
    expect(v.text).not.toMatch(/Bạn chưa đăng ký sự kiện này/);
  });

  it.each([
    ['BLINK', 'hãy chớp mắt'],
    ['TURN_LEFT', 'quay đầu sang trái'],
    ['TURN_RIGHT', 'quay đầu sang phải'],
  ] as const)('CHALLENGE_PENDING + %s: tone chinh, "Chao {ho ten} — %s"', (type, cau) => {
    expect(bannerView(thuThach(type))).toMatchObject({ tone: 'main', name: 'Nguyễn Tuấn Kiệt', text: cau });
  });

  it('LIVENESS_FAILED: canh bao', () => {
    expect(bannerView(phanHoi('LIVENESS_FAILED'))).toMatchObject({ tone: 'warning', text: 'Chưa xác minh được. Thử lại nhé' });
  });

  it('ACCEPTED: thanh cong, ho ten + MSSV DA CHE', () => {
    const s: MachineState = {
      ...coSo(),
      phase: PHASE.SUCCESS,
      success: { fullName: 'Nguyễn Tuấn Kiệt', organization: 'Khoa Kiến trúc', until: 0 },
    };
    expect(bannerView(s)).toMatchObject({
      tone: 'success',
      icon: 'success',
      name: 'Nguyễn Tuấn Kiệt',
      organization: 'Khoa Kiến trúc',
      text: 'Đã check-in',
    });
  });

  it('ALREADY_RECORDED: tone INFO (trung tinh), KHONG phai thanh cong, co gio HH:mm', () => {
    const v = bannerView(
      phanHoi('ALREADY_RECORDED', { fullName: 'Nguyễn Tuấn Kiệt', recordedAt: '2026-09-24T01:05:00+00:00' }),
    );
    expect(v.tone).toBe('info');
    expect(v.tone).not.toBe('success');
    expect(v.name).toBe('Nguyễn Tuấn Kiệt');
    expect(v.text).toMatch(/^đã check-in lúc \d{2}:\d{2}$/);
  });

  it('PAUSED: trung tinh "Dang tam dung", bat ke ly do', () => {
    for (const ly of Object.values(PAUSE_REASON)) {
      const s: MachineState = { ...createInitialState(), pauseReason: ly };
      expect(bannerView(s)).toMatchObject({ tone: 'neutral', text: 'Đang tạm dừng' });
    }
  });

  it('LOCKED: trung tinh "Phien check-in da ket thuc"', () => {
    expect(bannerView({ ...coSo(), phase: PHASE.LOCKED })).toMatchObject({
      tone: 'neutral',
      text: 'Phiên check-in đã kết thúc',
    });
  });

  it('MAT KET NOI (tu lan loi thu 3): canh bao "Mat ket noi, dang thu lai"', () => {
    const s: MachineState = { ...coSo(), consecutiveErrors: 3, retryAt: 0 };
    expect(bannerView(s)).toMatchObject({ tone: 'warning', icon: 'offline', text: 'Mất kết nối, đang thử lại' });
  });

  it('1-2 lan loi: KHONG hien banner mat ket noi', () => {
    expect(bannerView({ ...coSo(), consecutiveErrors: 2 }).text).toBe('Mời bạn tiếp theo đứng vào khung');
  });

  it('dang tam dung thi van la "Dang tam dung", du dang mat mang', () => {
    const s: MachineState = { ...createInitialState(), consecutiveErrors: 5 };
    expect(bannerView(s).text).toBe('Đang tạm dừng');
  });

  it('khong trang thai nao de lo MSSV day du ra banner', () => {
    const cac = [
      coSo(),
      phanHoi('ALREADY_RECORDED', { fullName: 'A', recordedAt: null }),
      thuThach('BLINK'),
      { ...coSo(), phase: PHASE.SUCCESS, success: { fullName: 'A', organization: 'Khoa Kiến trúc', until: 0 } } as MachineState,
    ];
    for (const s of cac) {
      expect(JSON.stringify(bannerView(s))).not.toMatch(/\d{10}/);
    }
  });
});
