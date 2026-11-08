import { describe, expect, it } from 'vitest';
import { emailSinhVien } from '../studentCode';

// Cung bo mau voi `test_sinh_email_sinh_vien` o backend: hai ben phai ra cung mot email.
describe('emailSinhVien — BR-45', () => {
  it.each([
    ['Nguyễn Văn Hùng', '2251229905', 'hung_2251229905@dau.edu.vn'],
    ['Lê Văn Đức', '2251229901', 'duc_2251229901@dau.edu.vn'],
    ['Trần Thị Ánh', '2251229902', 'anh_2251229902@dau.edu.vn'],
    ['  Phạm   Quỳnh  ', '2251229903', 'quynh_2251229903@dau.edu.vn'],
    ['Tình nguyện viên 01', '2251229801', '01_2251229801@dau.edu.vn'],
    ['???', '2251229904', 'sv_2251229904@dau.edu.vn'],
  ])('%s', (ten, mssv, email) => {
    expect(emailSinhVien(ten, mssv)).toBe(email);
  });
});
