/**
 * Bo dau tieng Viet + chu thuong de go "nguyen" van tim ra "Nguyễn".
 * Dung chung cho cac o tim loc tai cho (bang ket qua check-in, danh sach su kien cong khai).
 */
export const boDau = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** `tim` rong (sau khi cat khoang trang) thi khop moi chuoi. */
export const khopTim = (chuoi: string, tim: string) => {
  const q = boDau(tim.trim());
  return !q || boDau(chuoi).includes(q);
};
