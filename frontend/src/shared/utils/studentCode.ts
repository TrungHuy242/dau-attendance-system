/**
 * Ma so sinh vien (BR-45, docs/06) — ten dang nhap cua sinh vien (BR-47) va mat khau ban dau (BR-46).
 * Khop backend `app/core/student_code.py`. MSSV chi lay tu o / cot MSSV, KHONG doan tu email.
 */
import { INTERNAL_EMAIL_DOMAIN } from '@/shared/constants/events';

const MSSV = /^\d{10}$/;

export const isStudentCode = (value: string) => MSSV.test(value.trim());

/**
 * Email sinh vien theo quy uoc cua truong (BR-45): ten cuoi bo dau, gach duoi, MSSV. Chi de XEM TRUOC: may chu moi
 * la noi sinh that (`sinh_email_sinh_vien`), giu hai ben khop nhau.
 */
export function emailSinhVien(fullName: string, mssv: string): string {
  const cuoi = fullName.trim().split(/\s+/).at(-1) ?? '';
  const ten = cuoi.replace(/đ/gi, 'd').normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  return `${ten || 'sv'}_${mssv}@${INTERNAL_EMAIL_DOMAIN}`;
}
