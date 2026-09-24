/**
 * Che MSSV cho man hinh CONG KHAI (S-23) — dac ta S-23 muc 2.
 *
 * Ly do (SEC-03): mat khau ban dau cua SV la MSSV (SEC-02). Hien day du MSSV
 * truoc ca lop thi ai chua dang nhap lan dau co the bi nguoi khac dang nhap thay.
 * Hai quyet dinh rieng le hop ly, ghep lai thanh lo hong.
 *
 * Quy tac:
 * - Tu 7 ky tu tro len: giu 4 ky tu dau va 2 ky tu cuoi, giua thay bang `*`.
 *   `2100000081` -> `2100****81`.
 * - 3 den 6 ky tu: chi giu 2 ky tu cuoi. `123456` -> `****56`.
 * - 2 ky tu tro xuong: che TOAN BO. Doc theo chu thi "chi giu 2 ky tu cuoi" se
 *   tra ve nguyen ma, trai dung ly do cua chinh quy tac nay — da bao lai de chot.
 */
export function maskStudentCode(code: string): string {
  const n = code.length;
  if (n === 0) return '';
  if (n <= 2) return '*'.repeat(n);
  if (n < 7) return '*'.repeat(n - 2) + code.slice(-2);
  return code.slice(0, 4) + '*'.repeat(n - 6) + code.slice(-2);
}
