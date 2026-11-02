/**
 * Ma so sinh vien (BR-45, docs/06) — ten dang nhap cua sinh vien (BR-47) va mat khau ban dau (BR-46).
 * Khop backend `app/core/student_code.py`. MSSV chi lay tu o / cot MSSV, KHONG doan tu email.
 */
const MSSV = /^\d{10}$/;

export const isStudentCode = (value: string) => MSSV.test(value.trim());
