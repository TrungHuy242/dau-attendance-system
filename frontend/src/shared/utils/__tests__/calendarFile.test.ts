import { describe, expect, it } from 'vitest';
import { gapDong, gioLich, taoFileLich, tenFileLich, thoatChu } from '../calendarFile';

/**
 * Phu: dinh dang file .ics (RFC 5545) — gio UTC, thoat ky tu, gap dong theo octet UTF-8, 2 lan nhac, UID co dinh,
 * khong lot thong tin ngoai su kien. KHONG phu: ung dung lich that co nhap dung hay khong (Google Lich bo qua nhac
 * trong file nhap) — kiem bang tay tren dien thoai.
 */
const SU_KIEN = {
  id: 'ev-xyz',
  code: 'SK-2026-024',
  name: 'Hội thảo Kiến trúc xanh, đô thị; bền vững',
  startsAt: '2026-11-15T08:00:00+07:00',
  endsAt: '2026-11-15T11:00:00+07:00',
  venueName: 'Hội trường A',
};
const LINK = 'https://localhost:5173/events/ev-xyz';
const BAY_GIO = Date.parse('2026-11-11T10:00:00+07:00');
/** Bo gap dong de doc lai gia tri goc. */
const moGap = (s: string) => s.replace(/\r\n /g, '');

describe('File lich .ics', () => {
  it('gio doi sang UTC dang 20261115T010000Z', () => {
    expect(gioLich(Date.parse(SU_KIEN.startsAt))).toBe('20261115T010000Z');
    const f = moGap(taoFileLich(SU_KIEN, LINK, BAY_GIO));
    expect(f).toContain('DTSTART:20261115T010000Z');
    expect(f).toContain('DTEND:20261115T040000Z');
    expect(f).toContain('DTSTAMP:20261111T030000Z');
  });

  it('thoat dau phay, cham phay, gach cheo, xuong dong', () => {
    expect(thoatChu('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
    expect(moGap(taoFileLich(SU_KIEN, LINK, BAY_GIO))).toContain('SUMMARY:Hội thảo Kiến trúc xanh\\, đô thị\\; bền vững');
  });

  it('moi dong toi da 75 octet, dong CRLF, gap khong cat giua mot chu', () => {
    const f = taoFileLich({ ...SU_KIEN, name: 'Đường'.repeat(40) }, LINK, BAY_GIO);
    expect(f.endsWith('\r\n')).toBe(true);
    expect(f.replace(/\r\n/g, '').includes('\n')).toBe(false);
    const ma = new TextEncoder();
    for (const dong of f.split('\r\n')) expect(ma.encode(dong).length).toBeLessThanOrEqual(75);
    // Mo gap ra van nguyen ten — khong vo chu tieng Viet.
    expect(moGap(f)).toContain(`SUMMARY:${'Đường'.repeat(40)}`);
    expect(gapDong('ngắn')).toBe('ngắn');
  });

  it('nhac truoc 1 ngay va truoc 1 gio', () => {
    const f = taoFileLich(SU_KIEN, LINK, BAY_GIO);
    expect(f.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(f).toContain('TRIGGER:-P1D');
    expect(f).toContain('TRIGGER:-PT1H');
  });

  it('UID co dinh theo su kien — nhap lai thi cap nhat, khong nhan doi', () => {
    const a = taoFileLich(SU_KIEN, LINK, BAY_GIO);
    const b = taoFileLich(SU_KIEN, LINK, BAY_GIO + 3600_000);
    expect(a).toContain('UID:ev-xyz@dau-diem-danh');
    expect(b).toContain('UID:ev-xyz@dau-diem-danh');
  });

  it('chi co thong tin su kien: ten, gio, dia diem, ma, link — khong co gi khac', () => {
    const f = moGap(taoFileLich(SU_KIEN, LINK, BAY_GIO));
    const truong = f
      .split('\r\n')
      .filter(Boolean)
      .map((d) => d.split(':')[0]);
    expect(new Set(truong)).toEqual(
      new Set(['BEGIN', 'VERSION', 'PRODID', 'CALSCALE', 'METHOD', 'UID', 'DTSTAMP', 'DTSTART', 'DTEND', 'SUMMARY', 'LOCATION', 'DESCRIPTION', 'URL', 'ACTION', 'TRIGGER', 'END']),
    );
    expect(f).toContain('LOCATION:Hội trường A');
    expect(f).toContain(`URL:${LINK}`);
  });

  it('ten file chi chu khong dau, so, gach noi', () => {
    expect(tenFileLich({ code: 'SK-2026-024' })).toBe('lich-SK-2026-024.ics');
    expect(tenFileLich({ code: 'SK 2026/0?24' })).toBe('lich-SK2026024.ics');
  });
});
