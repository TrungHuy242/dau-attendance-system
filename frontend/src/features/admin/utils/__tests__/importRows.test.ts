import { describe, expect, it } from 'vitest';
import { parseCsv } from '@/shared/utils/csv';
import { IMPORT_MAX_ROWS, docFileNhap, fileMau } from '../importRows';

const csv = (...dong: string[]) => ['Họ tên,Đơn vị,MSSV', ...dong].join('\n');

describe('docFileNhap — kiem truoc theo cung luat may chu (BR-48)', () => {
  it('dong hop le: MSSV lay tu cot MSSV; so dong tinh ca tieu de', () => {
    const kq = docFileNhap(csv('Lê Văn An,Khoa Kiến trúc,2251220001', 'Bình,Khoa Xây dựng,2251220002'));
    expect(kq.ok).toBe(true);
    if (!kq.ok) return;
    expect(kq.dong.map((d) => [d.dong, d.row.fullName, d.row.studentCode, d.loi])).toEqual([
      [2, 'Lê Văn An', '2251220001', []],
      [3, 'Bình', '2251220002', []],
    ]);
  });

  it('bao loi tung dong: thieu o, thieu MSSV, MSSV sai dang, trung trong file', () => {
    const kq = docFileNhap(csv(',K,2251220001', 'C,K,', 'D,K,225122', 'E,K,2251220001', 'F,,2251220005'));
    if (!kq.ok) throw new Error(kq.loi);
    const loi = Object.fromEntries(kq.dong.map((d) => [d.dong, d.loi.join('; ')]));
    expect(loi[2]).toContain('họ tên');
    expect(loi[3]).toBe('Thiếu MSSV');
    expect(loi[4]).toContain('10 chữ số');
    expect(loi[5]).toContain('Trùng MSSV với dòng 2');
    expect(loi[6]).toContain('đơn vị');
  });

  it('tieu de co dau / khong dau / thu tu khac van nhan; file cu co cot Email thi bo qua cot do; thieu cot thi bao loi file', () => {
    const kq = docFileNhap('MSSV,ĐƠN VỊ,email,Họ và tên\n2251220003,Khoa Đô thị,c.pham@dau.edu.vn,Phạm Cường');
    expect(kq.ok && kq.dong[0]!.row).toEqual({ fullName: 'Phạm Cường', organization: 'Khoa Đô thị', studentCode: '2251220003' });
    expect(docFileNhap('Họ tên,Đơn vị\nAn,K').ok).toBe(false);
    expect(docFileNhap('Tên,Lớp\nAn,K22').ok).toBe(false);
    expect(docFileNhap('Họ tên,Đơn vị,MSSV\n').ok).toBe(false);
  });

  it(`qua ${IMPORT_MAX_ROWS} dong -> tu choi ca file, bao chia nho`, () => {
    const nhieu = Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, i) => `SV,K,${2251220000 + i}`);
    expect(docFileNhap(csv(...nhieu)).ok).toBe(false);
  });

  it('file mau tai ve doc lai duoc va hop le het', async () => {
    const text = await fileMau().text();
    expect(parseCsv(text)[0]).toEqual(['Họ tên', 'Đơn vị', 'MSSV']);
    const kq = docFileNhap(text);
    expect(kq.ok && kq.dong.every((d) => d.loi.length === 0)).toBe(true);
  });
});
