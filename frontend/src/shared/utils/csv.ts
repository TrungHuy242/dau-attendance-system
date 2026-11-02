/**
 * Doc CSV ngay tren trinh duyet — khong them thu vien (CLAUDE.md muc 2).
 *
 * Chiu duoc nhung gi Excel tieng Viet hay xuat ra:
 *   - BOM UTF-8 o dau file ("CSV UTF-8" cua Excel);
 *   - dau phan cach `;` thay `,` (Windows dat vung Viet Nam) — tu nhan theo dong tieu de;
 *   - o co dau phay / xuong dong nam trong ngoac kep, `""` la mot dau ngoac kep;
 *   - xuong dong CRLF.
 */
export function parseCsv(text: string): string[][] {
  const noiDung = text.replace(/^﻿/, '');
  const dongDau = noiDung.split(/\r?\n/, 1)[0] ?? '';
  const phanCach = (dongDau.match(/;/g)?.length ?? 0) > (dongDau.match(/,/g)?.length ?? 0) ? ';' : ',';

  const bang: string[][] = [];
  let dong: string[] = [];
  let o = '';
  let trongNgoac = false;
  for (let i = 0; i < noiDung.length; i++) {
    const c = noiDung[i];
    if (trongNgoac) {
      if (c === '"' && noiDung[i + 1] === '"') {
        o += '"';
        i++;
      } else if (c === '"') {
        trongNgoac = false;
      } else {
        o += c;
      }
    } else if (c === '"') {
      trongNgoac = true;
    } else if (c === phanCach) {
      dong.push(o);
      o = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && noiDung[i + 1] === '\n') i++;
      dong.push(o);
      bang.push(dong);
      dong = [];
      o = '';
    } else {
      o += c;
    }
  }
  if (o !== '' || dong.length > 0) {
    dong.push(o);
    bang.push(dong);
  }
  // Bo dong trang hoan toan (Excel hay de dong rong cuoi file).
  return bang.filter((d) => d.some((x) => x.trim() !== ''));
}

/** Mot o CSV an toan khi mo bang Excel: boc ngoac kep neu co dau phan cach / ngoac kep / xuong dong. */
export function csvCell(value: string): string {
  return /[",;\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}
