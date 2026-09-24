import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LINE,
  LINE_ERROR,
  enterDirection,
  insideRegion,
  moveByKey,
  sideOf,
  toNormalized,
  validateLine,
  type Line,
} from '../virtualLine';

/**
 * Phu: vach hop le / qua ngan / qua doc, phia cua mot diem, vung trong phong, mui ten
 * vao phong, doi toa do con tro, di chuyen bang phim.
 * KHONG phu: ve SVG va keo chuot tren trinh duyet — xem anh chup Playwright S-30.
 */
const ngang: Line = [
  { x: 0.1, y: 0.5 },
  { x: 0.9, y: 0.5 },
];

describe('validateLine', () => {
  it('vach mac dinh hop le', () => {
    expect(validateLine(DEFAULT_LINE)).toBeNull();
  });

  it('qua ngan (duoi 15% khung) -> TOO_SHORT; hai diem trung nhau cung vay', () => {
    expect(validateLine([{ x: 0.5, y: 0.5 }, { x: 0.6, y: 0.5 }])).toBe(LINE_ERROR.TOO_SHORT);
    expect(validateLine([{ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }])).toBe(LINE_ERROR.TOO_SHORT);
  });

  it('doc hon 45 do -> TOO_STEEP (ABOVE/BELOW mat nghia)', () => {
    expect(validateLine([{ x: 0.5, y: 0.1 }, { x: 0.55, y: 0.9 }])).toBe(LINE_ERROR.TOO_STEEP);
  });

  it('dung 45 do van hop le', () => {
    expect(validateLine([{ x: 0.2, y: 0.2 }, { x: 0.6, y: 0.6 }])).toBeNull();
  });
});

describe('sideOf — y huong xuong, ABOVE la phia tren khi nhin anh', () => {
  it('diem co y nho hon la ABOVE', () => {
    expect(sideOf(ngang, { x: 0.5, y: 0.2 })).toBe('ABOVE');
    expect(sideOf(ngang, { x: 0.5, y: 0.8 })).toBe('BELOW');
  });

  it('khong phu thuoc thu tu hai dau mut', () => {
    const nguoc: Line = [ngang[1], ngang[0]];
    expect(sideOf(nguoc, { x: 0.5, y: 0.2 })).toBe('ABOVE');
  });
});

describe('insideRegion', () => {
  it('vach ngang giua: BELOW la nua duoi, dung dien tich 0.5', () => {
    const vung = insideRegion(ngang, 'BELOW');
    expect(vung.every((p) => p.y >= 0.5 - 1e-9)).toBe(true);
    // Cong thuc day giay (shoelace).
    const s = vung.reduce((t, p, i) => {
      const q = vung[(i + 1) % vung.length]!;
      return t + p.x * q.y - q.x * p.y;
    }, 0);
    expect(Math.abs(s / 2)).toBeCloseTo(0.5, 6);
  });

  it('ABOVE va BELOW phu kin khung, khong chong nhau', () => {
    const cheo: Line = [{ x: 0, y: 0.3 }, { x: 1, y: 0.6 }];
    const dt = (v: { x: number; y: number }[]) =>
      Math.abs(
        v.reduce((t, p, i) => {
          const q = v[(i + 1) % v.length]!;
          return t + p.x * q.y - q.x * p.y;
        }, 0) / 2,
      );
    expect(dt(insideRegion(cheo, 'ABOVE')) + dt(insideRegion(cheo, 'BELOW'))).toBeCloseTo(1, 6);
  });
});

describe('enterDirection', () => {
  it('mui ten chi VAO phia trong', () => {
    expect(enterDirection(ngang, 'BELOW').dir.y).toBeGreaterThan(0);
    expect(enterDirection(ngang, 'ABOVE').dir.y).toBeLessThan(0);
  });

  it('goc o trung diem vach', () => {
    expect(enterDirection(ngang, 'BELOW').origin).toEqual({ x: 0.5, y: 0.5 });
  });
});

describe('toNormalized va moveByKey', () => {
  it('con tro ra ngoai khung thi kep ve 0..1', () => {
    const rect = { left: 100, top: 50, width: 400, height: 200 };
    expect(toNormalized(300, 150, rect)).toEqual({ x: 0.5, y: 0.5 });
    expect(toNormalized(0, 999, rect)).toEqual({ x: 0, y: 1 });
  });

  it('phim mui ten di 0.01, Shift 0.05, kep bien; phim khac -> null', () => {
    expect(moveByKey({ x: 0.5, y: 0.5 }, 'ArrowRight')).toEqual({ x: 0.51, y: 0.5 });
    expect(moveByKey({ x: 0.5, y: 0.5 }, 'ArrowUp', true)).toEqual({ x: 0.5, y: 0.45 });
    expect(moveByKey({ x: 0.995, y: 0 }, 'ArrowRight')).toEqual({ x: 1, y: 0 });
    expect(moveByKey({ x: 0.5, y: 0.5 }, 'Enter')).toBeNull();
  });
});
