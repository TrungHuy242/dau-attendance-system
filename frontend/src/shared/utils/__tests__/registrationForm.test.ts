import { describe, expect, it } from 'vitest';
import type { RegistrationFormConfig } from '@/shared/schemas/registrationForm';
import { coOThem, idCauHoiMoi, kiemCauTraLoi, loiBieuMau } from '../registrationForm';

/**
 * Phu: luat kiem cau tra loi phia trinh duyet (khop backend test_bieu_mau.py), coOThem, id cau hoi.
 * KHONG phu: cach ve bieu mau — xem anh chup e2e bieu-mau.mjs.
 */
const CFG: RegistrationFormConfig = {
  fields: { studentCode: 'REQUIRED', className: 'OPTIONAL', faculty: 'OPTIONAL', major: 'OFF' },
  questions: [
    { id: 'q1', type: 'SINGLE', label: 'Đã giao lưu quốc tế?', required: true, options: ['Rồi', 'Chưa'], allowOther: false, hidden: false },
    { id: 'q2', type: 'MULTI', label: 'Ngôn ngữ', required: true, options: ['Tiếng Anh', 'Tiếng Hàn'], allowOther: true, hidden: false },
    { id: 'q3', type: 'SHORT', label: 'Ẩn', required: true, options: [], allowOther: false, hidden: true },
  ],
  thankYou: null,
  version: 1,
};

describe('kiemCauTraLoi', () => {
  it('khong co bieu mau -> khong loi', () => {
    expect(kiemCauTraLoi(null, { fields: {}, answers: {} })).toEqual({});
  });

  it('thieu o bat buoc -> loi dung khoa, cau an khong bat buoc', () => {
    expect(Object.keys(kiemCauTraLoi(CFG, { fields: {}, answers: {} })).sort()).toEqual(['field.studentCode', 'question.q1', 'question.q2']);
  });

  it('tra loi dung, mot "Muc khac" o chon nhieu', () => {
    expect(
      kiemCauTraLoi(CFG, { fields: { studentCode: '2100000001', faculty: 'Kinh tế' }, answers: { q1: 'Rồi', q2: ['Tiếng Anh', 'Tiếng Nhật'] } }),
    ).toEqual({});
  });

  it('lua chon ngoai danh sach, khoa bia, hai "Muc khac" -> loi', () => {
    const loi = kiemCauTraLoi(CFG, {
      fields: { studentCode: 'x', faculty: 'Khoa Bịa' },
      answers: { q1: 'Có lẽ', q2: ['Tiếng Nhật', 'Tiếng Pháp'] },
    });
    expect(Object.keys(loi).sort()).toEqual(['field.faculty', 'question.q1', 'question.q2']);
  });

  it('o tat khong bi kiem du gui gi len', () => {
    const loi = kiemCauTraLoi(CFG, { fields: { studentCode: '1', major: 'x'.repeat(999) }, answers: { q1: 'Rồi', q2: ['Tiếng Hàn'] } });
    expect(loi).toEqual({});
  });
});

describe('tien ich', () => {
  it('coOThem: chi khi co o bat hoac cau khong an', () => {
    expect(coOThem(null)).toBe(false);
    expect(coOThem({ ...CFG, fields: {}, questions: [CFG.questions[2]!] })).toBe(false);
    expect(coOThem(CFG)).toBe(true);
  });

  it('loiBieuMau chi giu khoa cua bieu mau them', () => {
    expect(loiBieuMau({ email: 'x', 'field.studentCode': 'y', 'question.q1': 'z' })).toEqual({ 'field.studentCode': 'y', 'question.q1': 'z' });
  });

  it('idCauHoiMoi khong trung', () => {
    expect(idCauHoiMoi([])).toBe('q1');
    expect(idCauHoiMoi(['q1', 'q3'])).toBe('q4');
    expect(idCauHoiMoi(['q3', 'q2'])).toBe('q4');
  });
});
