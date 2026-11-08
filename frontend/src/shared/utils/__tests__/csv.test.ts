import { describe, expect, it } from 'vitest';
import { csvCell, parseCsv } from '../csv';
import { isStudentCode } from '../studentCode';

describe('parseCsv — file Excel tieng Viet', () => {
  it('BOM, CRLF, dong trong cuoi file', () => {
    expect(parseCsv('﻿Họ tên,Email\r\nLê Văn An,an_2251220001@dau.edu.vn\r\n\r\n')).toEqual([
      ['Họ tên', 'Email'],
      ['Lê Văn An', 'an_2251220001@dau.edu.vn'],
    ]);
  });

  it('dau ; (Excel dat vung Viet Nam) tu nhan theo dong tieu de', () => {
    expect(parseCsv('Họ tên;Đơn vị\nAn;Khoa Kiến trúc, ĐH Kiến trúc')).toEqual([
      ['Họ tên', 'Đơn vị'],
      ['An', 'Khoa Kiến trúc, ĐH Kiến trúc'],
    ]);
  });

  it('o trong ngoac kep: dau phay, xuong dong, "" la mot ngoac kep', () => {
    expect(parseCsv('a,b\n"Khoa ""Kiến trúc"", ĐH","dòng 1\ndòng 2"')).toEqual([
      ['a', 'b'],
      ['Khoa "Kiến trúc", ĐH', 'dòng 1\ndòng 2'],
    ]);
  });

  it('csvCell boc dung cho -> doc lai ra nhu cu', () => {
    const goc = ['Nguyễn, "Văn" An', 'thường'];
    expect(parseCsv(goc.map(csvCell).join(','))).toEqual([goc]);
  });
});

describe('MSSV (BR-45) — ten dang nhap cua sinh vien, khop backend app/core/student_code.py', () => {
  it('isStudentCode: dung 10 chu so', () => {
    expect(isStudentCode(' 2251229905 ')).toBe(true);
    expect(isStudentCode('225122015')).toBe(false);
    expect(isStudentCode('22512299050')).toBe(false);
    expect(isStudentCode('20T1020001')).toBe(false);
  });
});
