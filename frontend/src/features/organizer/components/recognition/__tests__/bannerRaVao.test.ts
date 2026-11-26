import { describe, expect, it } from 'vitest';
import { PHASE, createInitialState, type MachineState } from '@/shared/utils/recognitionMachine';
import { bannerView } from '../bannerView';

/**
 * Banner MH-23 cho ra / vao (docs/09).
 * Phu: cau chu + tone + bieu tuong cua 4 ket qua moi va cau cho cua tram RA.
 * KHONG phu: cach ve (co chu, mau) — xem anh chup Playwright.
 */
const coSo = (direction: 'IN' | 'OUT' = 'IN'): MachineState => ({
  ...createInitialState(direction),
  phase: PHASE.SCANNING,
  pauseReason: null,
});

const thanhCong = (kind: 'IN' | 'OUT' | 'REENTER'): MachineState => ({
  ...coSo(),
  phase: PHASE.SUCCESS,
  success: { fullName: 'Trần Thị Mai', organization: 'Khoa Xây dựng', until: 0, kind },
});

describe('Banner MH-23 — ra / vao', () => {
  it('tram VAO dang cho: cau cu', () => {
    expect(bannerView(coSo('IN')).text).toBe('Mời bạn tiếp theo đứng vào khung');
  });

  it('tram RA dang cho: moi nguoi ra ve check-out', () => {
    expect(bannerView(coSo('OUT'))).toMatchObject({ tone: 'neutral', icon: 'idle', text: 'Ra về? Mời bạn đứng vào khung để check-out' });
  });

  it('ba luot thanh cong: cung tone xanh, KHAC bieu tuong va chu (doc duoc khi in den trang)', () => {
    const vao = bannerView(thanhCong('IN'));
    const ra = bannerView(thanhCong('OUT'));
    const vaoLai = bannerView(thanhCong('REENTER'));
    expect([vao.tone, ra.tone, vaoLai.tone]).toEqual(['success', 'success', 'success']);
    expect(new Set([vao.icon, ra.icon, vaoLai.icon]).size).toBe(3);
    expect(new Set([vao.text, ra.text, vaoLai.text]).size).toBe(3);
    expect(ra).toMatchObject({ icon: 'checkedOut', name: 'Trần Thị Mai', organization: 'Khoa Xây dựng', text: 'Đã check-out — tạm biệt' });
    expect(vaoLai).toMatchObject({ icon: 'reentered', text: 'Đã vào lại — chào mừng quay lại' });
  });

  it('ALREADY_CHECKED_OUT: tone INFO trung tinh, co ten + gio HH:mm, KHONG xanh', () => {
    const v = bannerView({
      ...coSo('OUT'),
      phase: PHASE.FEEDBACK,
      feedback: { outcome: 'ALREADY_CHECKED_OUT', until: 0, fullName: 'Trần Thị Mai', recordedAt: '2026-12-07T02:30:00+00:00' },
    });
    expect(v.tone).toBe('info');
    expect(v.icon).toBe('alreadyOut');
    expect(v.name).toBe('Trần Thị Mai');
    expect(v.text).toMatch(/^đã check-out lúc \d{2}:\d{2}$/);
  });

  it('NOT_CHECKED_IN: tone INFO, KHONG co ten (man hinh quay ve dam dong)', () => {
    const v = bannerView({
      ...coSo('OUT'),
      phase: PHASE.FEEDBACK,
      feedback: { outcome: 'NOT_CHECKED_IN', until: 0, fullName: null, recordedAt: null },
    });
    expect(v).toMatchObject({ tone: 'info', icon: 'notCheckedIn', name: null, text: 'Chưa check-in — mời gặp ban tổ chức' });
  });

  it('NO_FACE o tram RA: van la cau cho cua tram RA, khong phai loi', () => {
    const v = bannerView({ ...coSo('OUT'), phase: PHASE.FEEDBACK, feedback: { outcome: 'NO_FACE', until: 0, fullName: null, recordedAt: null } });
    expect(v).toMatchObject({ tone: 'neutral', text: 'Ra về? Mời bạn đứng vào khung để check-out' });
  });
});
