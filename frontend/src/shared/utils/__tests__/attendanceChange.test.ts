import { describe, expect, it } from 'vitest';
import { ATTENDANCE_CHANGE_NONE, fieldLabel, formatChangeValue } from '../attendanceChange';

describe('Doc dong lich su sua ket qua', () => {
  it('truong cu: nhan + gia tri enum doc duoc, rong = "Chua check-in"', () => {
    expect(fieldLabel('status')).toBe('Trạng thái');
    expect(formatChangeValue('status', 'ABSENT')).toBe('Vắng');
    expect(formatChangeValue('source', null)).toBe(ATTENDANCE_CHANGE_NONE);
  });

  it('BR-67: luot ra / vao — gia tri giu nguyen mo ta cua may chu, rong = "Khong co"', () => {
    expect(fieldLabel('movement')).toBe('Lượt ra / vào');
    expect(formatChangeValue('movement', 'Ra · 14:05 28/11')).toBe('Ra · 14:05 28/11');
    expect(formatChangeValue('movement', null)).toBe('Không có');
  });

  it('truong la: tra nguyen ten / gia tri', () => {
    expect(fieldLabel('khac')).toBe('khac');
    expect(formatChangeValue('khac', 'x')).toBe('x');
  });
});
