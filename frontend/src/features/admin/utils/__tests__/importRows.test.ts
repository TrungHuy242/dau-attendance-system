import { describe, expect, it } from 'vitest';
import { parseCsv } from '@/shared/utils/csv';
import { IMPORT_MAX_ROWS, docFileNhap, fileMau } from '../importRows';

const csv = (...dong: string[]) => ['Họ tên,Email,Đơn vị,MSSV', ...dong].join('\n');

describe('docFileNhap — kiem truoc theo cung luat may chu (BR-48)', () => {
  it('dong hop le: MSSV lay tu cot MSSV; email chu hoa duoc ha; so dong tinh ca tieu de', () => {
    const kq = docFileNhap(csv('Lê Văn An,AN.LE@dau.edu.vn,Khoa Kiến trúc,2251220001', 'Bình,binh.tran@dau.edu.vn,Khoa Xây dựng,2251220002'));
    expect(kq.ok).toBe(true);
    if (!kq.ok) return;
    expect(kq.dong.map((d) => [d.dong, d.row.email, d.row.studentCode, d.loi])).toEqual([
      [2, 'an.le@dau.edu.vn', '2251220001', []],
      [3, 'binh.tran@dau.edu.vn', '2251220002', []],
    ]);
  });

  it('bao loi tung dong: thieu o, ngoai truong, thieu MSSV (KHONG doan tu email), MSSV sai dang, trung trong file', () => {
    const kq = docFileNhap(
      csv(
        ',a@dau.edu.vn,K,2251220001',
        'B,b@gmail.com,K,2251220002',
        'C,c_2251220003@dau.edu.vn,K,',
        'D,d@dau.edu.vn,K,225122',
        'E,a@dau.edu.vn,K,2251220001',
      ),
    );
    if (!kq.ok) throw new Error(kq.loi);
    const loi = Object.fromEntries(kq.dong.map((d) => [d.dong, d.loi.join('; ')]));
    expect(loi[2]).toContain('họ tên');
    expect(loi[3]).toBe('Email phải thuộc @dau.edu.vn');
    expect(loi[4]).toBe('Thiếu MSSV'); // email trong nhu co MSSV van khong duoc doan
    expect(loi[5]).toContain('10 chữ số');
    expect(loi[6]).toContain('Trùng email với dòng 2');
    expect(loi[6]).toContain('Trùng MSSV với dòng 2');
  });

  it('tieu de co dau / khong dau / thu tu khac van nhan; thieu cot (ke ca MSSV) thi bao loi file', () => {
    const kq = docFileNhap('MSSV,ĐƠN VỊ,email,Họ và tên\n2251220003,Khoa Đô thị,c.pham@dau.edu.vn,Phạm Cường');
    expect(kq.ok && kq.dong[0]!.row).toEqual({
      fullName: 'Phạm Cường',
      email: 'c.pham@dau.edu.vn',
      organization: 'Khoa Đô thị',
      studentCode: '2251220003',
    });
    expect(docFileNhap('Họ tên,Email,Đơn vị\nAn,an@dau.edu.vn,K').ok).toBe(false);
    expect(docFileNhap('Tên,Lớp\nAn,K22').ok).toBe(false);
    expect(docFileNhap('Họ tên,Email,Đơn vị,MSSV\n').ok).toBe(false);
  });

  it(`qua ${IMPORT_MAX_ROWS} dong -> tu choi ca file, bao chia nho`, () => {
    const nhieu = Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, i) => `SV,sv${i}@dau.edu.vn,K,${2251220000 + i}`);
    expect(docFileNhap(csv(...nhieu)).ok).toBe(false);
  });

  it('file mau tai ve doc lai duoc va hop le het', async () => {
    const text = await fileMau().text();
    expect(parseCsv(text)[0]).toEqual(['Họ tên', 'Email', 'Đơn vị', 'MSSV']);
    const kq = docFileNhap(text);
    expect(kq.ok && kq.dong.every((d) => d.loi.length === 0)).toBe(true);
  });
});
