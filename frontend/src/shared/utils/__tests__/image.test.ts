import { describe, expect, it } from 'vitest';
import { UPLOAD_MAX_BYTES } from '@/shared/constants/face';
import { checkUploadFile, dataUrlBytes, hasExif } from '../image';

/**
 * Phu: kiem loai / dung luong tep, nhan ra EXIF trong JPEG va PNG, doc byte tu data URL.
 * KHONG phu: `redrawImage` (can canvas cua trinh duyet, Vitest chay o Node) — e2e nguoi-tham-gia.mjs
 * tai len mot JPEG CO EXIF that va kiem byte gui len khong con EXIF, canh dai <= 640px.
 */

/** JPEG toi gian: SOI, [APP1 Exif], SOS gia, EOI. Du de kiem viec do doan, khong can giai ma duoc. */
function jpeg(coExif: boolean): Uint8Array {
  const app1 = coExif ? [0xff, 0xe1, 0x00, 0x10, ...[...'Exif'].map((c) => c.charCodeAt(0)), 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8] : [];
  const app0 = [0xff, 0xe0, 0x00, 0x10, ...[...'JFIF'].map((c) => c.charCodeAt(0)), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  return new Uint8Array([0xff, 0xd8, ...app0, ...app1, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
}

const png = (coExif: boolean) =>
  new Uint8Array([0x89, ...[...'PNG'].map((c) => c.charCodeAt(0)), 0x0d, 0x0a, 0x1a, 0x0a, ...(coExif ? [0, 0, 0, 4, ...[...'eXIf'].map((c) => c.charCodeAt(0))] : [])]);

describe('anh tai len — kiem tep (BR-24)', () => {
  it('chi nhan JPG / PNG', () => {
    expect(checkUploadFile({ type: 'image/jpeg', size: 1000 })).toBeNull();
    expect(checkUploadFile({ type: 'image/png', size: 1000 })).toBeNull();
    expect(checkUploadFile({ type: 'image/gif', size: 1000 })).toBe('TYPE');
    expect(checkUploadFile({ type: 'image/heic', size: 1000 })).toBe('TYPE');
    expect(checkUploadFile({ type: 'application/pdf', size: 1000 })).toBe('TYPE');
  });

  it('toi da 5 MB — dung 5 MB van nhan, hon mot byte la tu choi', () => {
    expect(UPLOAD_MAX_BYTES).toBe(5 * 1024 * 1024);
    expect(checkUploadFile({ type: 'image/jpeg', size: UPLOAD_MAX_BYTES })).toBeNull();
    expect(checkUploadFile({ type: 'image/jpeg', size: UPLOAD_MAX_BYTES + 1 })).toBe('SIZE');
  });
});

describe('anh tai len — nhan ra thong tin an (EXIF)', () => {
  it('JPEG co doan APP1 Exif -> true; khong co -> false', () => {
    expect(hasExif(jpeg(true))).toBe(true);
    expect(hasExif(jpeg(false))).toBe(false);
  });

  it('PNG co khoi eXIf -> true; khong co -> false', () => {
    expect(hasExif(png(true))).toBe(true);
    expect(hasExif(png(false))).toBe(false);
  });

  it('chu "Exif" nam trong du lieu anh nhung KHONG o doan APP1 -> khong tinh', () => {
    const b = jpeg(false);
    const giua = new Uint8Array([...b.slice(0, -2), ...[...'Exif'].map((c) => c.charCodeAt(0)), 0xff, 0xd9]);
    expect(hasExif(giua)).toBe(false);
  });

  it('dataUrlBytes doc dung byte cua data URL', () => {
    const b = jpeg(true);
    const url = `data:image/jpeg;base64,${btoa(String.fromCharCode(...b))}`;
    expect([...dataUrlBytes(url)]).toEqual([...b]);
    expect(hasExif(dataUrlBytes(url))).toBe(true);
  });
});
