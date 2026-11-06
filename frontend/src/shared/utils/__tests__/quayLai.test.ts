import { describe, expect, it } from 'vitest';
import { ROLE } from '@/shared/constants/roles';
import { dichSauDangNhap } from '../quayLai';

const ADMIN = { roles: [ROLE.ADMIN] };
const QUAN_LY = { roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER] };
const SINH_VIEN = { roles: [ROLE.PARTICIPANT] };

describe('dichSauDangNhap', () => {
  it('khong co trang truoc thi ve trang chu cua vai tro', () => {
    expect(dichSauDangNhap(ADMIN, null)).toBe('/admin');
    expect(dichSauDangNhap(QUAN_LY, null)).toBe('/organizer');
    expect(dichSauDangNhap(SINH_VIEN, null)).toBe('/participant');
  });

  it('bam Dang nhap o danh sach cong khai thi moi vai tro ve trang chu', () => {
    expect(dichSauDangNhap(ADMIN, '/events')).toBe('/admin');
    expect(dichSauDangNhap(QUAN_LY, '/events')).toBe('/organizer');
    expect(dichSauDangNhap(SINH_VIEN, '/events?trang=2')).toBe('/participant');
    expect(dichSauDangNhap(SINH_VIEN, '/')).toBe('/participant');
  });

  it('sinh vien tu chi tiet su kien hay link dang ky thi quay lai de dang ky', () => {
    expect(dichSauDangNhap(SINH_VIEN, '/events/ev-01')).toBe('/events/ev-01');
    expect(dichSauDangNhap(QUAN_LY, '/dk/ev-01')).toBe('/dk/ev-01');
  });

  it('admin tu moi trang cong khai ve khu quan tri', () => {
    expect(dichSauDangNhap(ADMIN, '/events/ev-01')).toBe('/admin');
    expect(dichSauDangNhap(ADMIN, '/dk/ev-01')).toBe('/admin');
  });

  it('trang can dang nhap thi quay lai dung trang, ke ca query', () => {
    expect(dichSauDangNhap(ADMIN, '/admin/accounts?trang=2')).toBe('/admin/accounts?trang=2');
    expect(dichSauDangNhap(SINH_VIEN, '/participant/history')).toBe('/participant/history');
  });

  it('go nham khu cua vai tro khac van giu nguyen de ra trang 403', () => {
    expect(dichSauDangNhap(SINH_VIEN, '/admin')).toBe('/admin');
    expect(dichSauDangNhap(ADMIN, '/participant')).toBe('/participant');
  });
});
