/**
 * File lich `.ics` (RFC 5545) cho nut "Them vao lich" — nguoi tham gia mo bang Google Lich, lich iPhone,
 * Outlook de dien thoai TU NHAC truoc su kien. He thong khong gui thu / thong bao day (docs/05 muc 5),
 * nen day la cach nhac duy nhat chay ca khi nguoi dung khong mo web (duyet 11/11/2026).
 *
 * Sinh ngay tren trinh duyet, CHI chua thong tin cong khai cua su kien (ten, gio, dia diem, link) —
 * khong co thong tin ca nhan, khong gui gi len may chu.
 */

export interface SuKienLich {
  id: string;
  code: string;
  name: string;
  startsAt: string;
  endsAt: string;
  venueName: string;
}

/** Nhac truoc 1 ngay va truoc 1 gio. Google Lich bo qua nhac trong file nhap, dung nhac mac dinh cua no. */
export const NHAC_TRUOC = ['-P1D', '-PT1H'] as const;

const CRLF = '\r\n';
/** RFC 5545 muc 3.1: dong dai qua 75 octet thi gap, dong noi bat dau bang mot dau cach. */
const TOI_DA_OCTET = 75;

/** Moc UTC dang `20261115T010000Z`. */
export function gioLich(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Thoat ky tu dac biet trong gia tri TEXT (RFC 5545 muc 3.3.11). */
export function thoatChu(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Gap dong theo OCTET UTF-8 (tieng Viet co dau 2-3 octet moi chu), khong cat giua mot chu. */
export function gapDong(dong: string): string {
  const ma = new TextEncoder();
  const doan: string[] = [];
  let hienTai = '';
  let octet = 0;
  for (const chu of dong) {
    const n = ma.encode(chu).length;
    // Dong noi co dau cach o dau nen chi con 74 octet.
    const tran = doan.length === 0 ? TOI_DA_OCTET : TOI_DA_OCTET - 1;
    if (octet + n > tran) {
      doan.push(hienTai);
      hienTai = '';
      octet = 0;
    }
    hienTai += chu;
    octet += n;
  }
  doan.push(hienTai);
  return doan.join(CRLF + ' ');
}

export function taoFileLich(e: SuKienLich, linkChiTiet: string, nowMs: number): string {
  const nhac = NHAC_TRUOC.flatMap((t) => [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `TRIGGER:${t}`,
    `DESCRIPTION:${thoatChu(e.name)}`,
    'END:VALARM',
  ]);
  const dong = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DAU//Diem danh su kien//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    // Cung UID moi lan tai: nhap lai thi lich cap nhat su kien cu, khong nhan doi.
    `UID:${e.id}@dau-diem-danh`,
    `DTSTAMP:${gioLich(nowMs)}`,
    `DTSTART:${gioLich(Date.parse(e.startsAt))}`,
    `DTEND:${gioLich(Date.parse(e.endsAt))}`,
    `SUMMARY:${thoatChu(e.name)}`,
    `LOCATION:${thoatChu(e.venueName)}`,
    `DESCRIPTION:${thoatChu(`Mã sự kiện ${e.code}. Chi tiết: ${linkChiTiet}`)}`,
    `URL:${linkChiTiet}`,
    ...nhac,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return dong.map(gapDong).join(CRLF) + CRLF;
}

/** Ten file tai ve: chi chu khong dau, so, gach noi — tranh loi ten file tren Windows / dien thoai. */
export function tenFileLich(e: Pick<SuKienLich, 'code'>): string {
  return `lich-${e.code.replace(/[^A-Za-z0-9-]/g, '')}.ics`;
}
