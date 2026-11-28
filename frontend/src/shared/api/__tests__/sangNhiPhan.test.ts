import { describe, expect, it } from 'vitest';
import { sangNhiPhan } from '../recognitionClient';

describe('N13 — khung nhan dien gui nhi phan', () => {
  it('data URL JPEG -> dung tung byte (khong con base64, nhe hon ~25 %)', () => {
    const byte = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9];
    const b64 = btoa(String.fromCharCode(...byte));
    const ra = sangNhiPhan(`data:image/jpeg;base64,${b64}`);
    expect(Array.from(ra)).toEqual(byte);
    expect(ra.length).toBeLessThan(b64.length);
  });
});
