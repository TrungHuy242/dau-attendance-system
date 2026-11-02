import { INTERNAL_EMAIL_DOMAIN } from '@/shared/constants/events';
import type { UserImportRow } from '@/shared/schemas';
import { csvCell, parseCsv } from '@/shared/utils/csv';
import { isStudentCode } from '@/shared/utils/studentCode';
import { IMPORT_LABEL as L } from '../constants/labels';

/** BR-48 — khop `IMPORT_MAX_ROWS` cua may chu (Argon2 ~0,18 s / tai khoan -> 200 dong ~36 s). */
export const IMPORT_MAX_ROWS = 200;

/** Mot dong da doc tu file, kem so dong CSV (dong 1 la tieu de) va loi phat hien truoc khi gui. */
export interface DongNhap {
  dong: number;
  row: UserImportRow;
  loi: string[];
}

export type KetQuaDoc = { ok: true; dong: DongNhap[] } | { ok: false; loi: string };

/** Bo dau + chu thuong de nhan tieu de "Họ và tên", "HO TEN", "Mã sinh viên"... */
const khongDau = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const COT: Record<keyof UserImportRow, string[]> = {
  fullName: ['hoten', 'hovaten', 'ten', 'fullname'],
  email: ['email', 'mail', 'emailtruong'],
  organization: ['donvi', 'lop', 'khoa', 'organization'],
  studentCode: ['mssv', 'masinhvien', 'masosinhvien', 'studentcode'],
};

/** Kiem mot dong — CUNG luat voi `_loi_dong_nhap` o backend; may chu van kiem lai (co ca doi chieu CSDL). */
function loiCuaDong(r: UserImportRow): { mssv: string | null; loi: string[] } {
  const loi: string[] = [];
  if (!r.fullName) loi.push(L.errName);
  if (!r.organization) loi.push(L.errOrg);
  if (!r.email) loi.push(L.errEmailMissing);
  else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email)) loi.push(L.errEmailInvalid);
  else if (!r.email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`)) loi.push(L.errDomain(INTERNAL_EMAIL_DOMAIN));
  // Cot MSSV bat buoc: ten dang nhap va mat khau ban dau cua sinh vien (BR-46, BR-47); khong doan tu email.
  if (!r.studentCode) return { mssv: null, loi: [...loi, L.errMssvMissing] };
  if (!isStudentCode(r.studentCode)) return { mssv: null, loi: [...loi, L.errMssvFormat] };
  return { mssv: r.studentCode, loi };
}

export function docFileNhap(text: string): KetQuaDoc {
  const bang = parseCsv(text);
  if (bang.length < 2) return { ok: false, loi: L.errEmptyFile };
  const tieuDe = bang[0].map(khongDau);
  const viTri = Object.fromEntries(
    (Object.keys(COT) as (keyof UserImportRow)[]).map((k) => [k, tieuDe.findIndex((t) => COT[k].includes(t))]),
  ) as Record<keyof UserImportRow, number>;
  if (viTri.fullName < 0 || viTri.email < 0 || viTri.organization < 0 || viTri.studentCode < 0) {
    return { ok: false, loi: L.errHeader };
  }
  if (bang.length - 1 > IMPORT_MAX_ROWS) return { ok: false, loi: L.errTooMany(bang.length - 1, IMPORT_MAX_ROWS) };

  const emailDaGap = new Map<string, number>();
  const mssvDaGap = new Map<string, number>();
  const dong = bang.slice(1).map((o, i): DongNhap => {
    const lay = (k: keyof UserImportRow) => (viTri[k] >= 0 ? (o[viTri[k]] ?? '').trim() : '');
    const row: UserImportRow = {
      fullName: lay('fullName'),
      email: lay('email').toLowerCase(),
      organization: lay('organization'),
      studentCode: lay('studentCode') || null,
    };
    const soDong = i + 2;
    const { mssv, loi } = loiCuaDong(row);
    const trungEmail = emailDaGap.get(row.email);
    if (row.email && trungEmail) loi.push(L.errDupEmail(trungEmail));
    const trungMssv = mssv ? mssvDaGap.get(mssv) : undefined;
    if (trungMssv) loi.push(L.errDupMssv(trungMssv));
    if (row.email && !trungEmail) emailDaGap.set(row.email, soDong);
    if (mssv && !trungMssv) mssvDaGap.set(mssv, soDong);
    return { dong: soDong, row, loi };
  });
  return { ok: true, dong };
}

/** File mau tai ve: BOM de Excel mo dung tieng Viet. Ten va MSSV GIA (CLAUDE.md muc 9). */
export function fileMau(): Blob {
  const dong = [
    ['Họ tên', 'Email', 'Đơn vị', 'MSSV'],
    ['Lê Văn An', `an.le@${INTERNAL_EMAIL_DOMAIN}`, 'Khoa Kiến trúc', '2251220001'],
    ['Trần Thị Bình', `binh.tran@${INTERNAL_EMAIL_DOMAIN}`, 'Khoa Xây dựng', '2251220002'],
  ];
  return new Blob(['﻿' + dong.map((d) => d.map(csvCell).join(',')).join('\r\n') + '\r\n'], {
    type: 'text/csv;charset=utf-8',
  });
}
