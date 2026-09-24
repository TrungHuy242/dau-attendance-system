import { describe, expect, it } from 'vitest';
import { maskStudentCode } from '../studentCode';

describe('maskStudentCode — S-23 muc 2, SEC-03', () => {
  it('do dai chuan 10 ky tu: giu 4 dau + 2 cuoi', () => {
    expect(maskStudentCode('2100000081')).toBe('2100****81');
  });

  it('dung 7 ky tu: con dung MOT dau sao o giua', () => {
    expect(maskStudentCode('2100081')).toBe('2100*81');
  });

  it('ngan (3-6 ky tu): chi giu 2 ky tu cuoi', () => {
    expect(maskStudentCode('123456')).toBe('****56');
    expect(maskStudentCode('123')).toBe('*23');
  });

  it('rong: tra chuoi rong, khong nem loi', () => {
    expect(maskStudentCode('')).toBe('');
  });

  it('2 ky tu tro xuong: che TOAN BO — khong bao gio tra nguyen ma', () => {
    expect(maskStudentCode('81')).toBe('**');
    expect(maskStudentCode('8')).toBe('*');
  });

  it('khong bao gio de lo nguyen van ma, voi moi do dai 1..12', () => {
    for (let n = 1; n <= 12; n += 1) {
      const ma = '9'.repeat(n);
      expect(maskStudentCode(ma), `do dai ${n}`).not.toBe(ma);
      expect(maskStudentCode(ma)).toHaveLength(n);
    }
  });
});
