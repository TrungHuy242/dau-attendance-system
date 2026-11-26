import { describe, expect, it } from 'vitest';
import { dinhDangThoiLuong } from '../thoiLuong';

/** Phu: cac moc lam tron phut / gio. Khong phu: noi hien (xem anh chup MH-25). */
describe('dinhDangThoiLuong', () => {
  it.each([
    [0, '0 phút'],
    [-5, '0 phút'],
    [20, '< 1 phút'],
    [30, '1 phút'],
    [45 * 60, '45 phút'],
    [60 * 60, '1 giờ'],
    [85 * 60, '1 giờ 25 phút'],
    [2 * 3600 + 29, '2 giờ'],
  ])('%i giay -> %s', (giay, chu) => {
    expect(dinhDangThoiLuong(giay)).toBe(chu);
  });
});
