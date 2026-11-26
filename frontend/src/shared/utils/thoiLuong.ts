/**
 * Thoi gian co mat (giay) -> chu tieng Viet ngan cho bang va the so (docs/09 muc 5).
 * Duoi mot phut ghi "< 1 phut" (khong ghi "0 phut" cho nguoi co mat that).
 */
export function dinhDangThoiLuong(giay: number): string {
  if (!Number.isFinite(giay) || giay <= 0) return '0 phút';
  const phut = Math.round(giay / 60);
  if (phut < 1) return '< 1 phút';
  const gio = Math.floor(phut / 60);
  const du = phut % 60;
  if (gio === 0) return `${phut} phút`;
  return du === 0 ? `${gio} giờ` : `${gio} giờ ${du} phút`;
}
