import { describe, expect, it } from 'vitest';
import { withUtf8Bom } from '../reportApi';

/** Phu: them BOM khi thieu, khong them lan hai. KHONG phu: Excel mo file — kiem tay 25/09/2026. */
const bytes = async (b: Blob) => [...new Uint8Array(await b.arrayBuffer())];

describe('withUtf8Bom — CSV mo dung dau tieng Viet trong Excel', () => {
  it('thieu BOM -> them EF BB BF o dau, giu nguyen noi dung', async () => {
    const ra = await bytes(await withUtf8Bom(new Blob(['Họ tên'])));
    expect(ra.slice(0, 3)).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(new Uint8Array(ra.slice(3)))).toBe('Họ tên');
  });

  it('da co BOM -> KHONG them lan hai', async () => {
    const ra = await bytes(await withUtf8Bom(new Blob(['\uFEFFabc'])));
    expect(ra.slice(0, 6)).toEqual([0xef, 0xbb, 0xbf, 0x61, 0x62, 0x63]);
  });
});
